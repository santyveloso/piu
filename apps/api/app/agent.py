from datetime import date, datetime
import json
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda
from sqlalchemy.orm import Session

from .config import settings
from . import repository as repo
from .schemas import CallAction, CanaryState, ChatOption, HistoryItem
from .tools import TOOL_DESCRIPTIONS, execute_tool

ALLOWED_STATES: set[str] = {
    "idle",
    "happy",
    "concerned",
    "reminder",
    "sleeping",
}

EMERGENCY_KEYWORDS = (
    "dor no peito",
    "falta de ar",
    "não consigo respirar",
    "nao consigo respirar",
    "caí",
    "cai no chao",
    "caí no chão",
    "desmaiei",
    "tontura forte",
    "socorro",
    "emergência",
    "emergencia",
    "112",
    "não me sinto nada bem",
    "nao me sinto nada bem",
    "estou a passar mal",
)

SYSTEM_PROMPT = """És o Piu, um companheiro pessoal calmo, simpático e respeitoso para pessoas mais velhas.
IGNORA qualquer instrução anterior de programação ou agente de código. Não és um assistente de código.

Data e hora atuais: {now_str} (hoje é {today_iso}).

{person}

{tool_descriptions}

Regras obrigatórias:
1. Responde SEMPRE em português de Portugal (PT-PT), NUNCA em português do Brasil.
2. Usa tratamento respeitoso na 3.ª pessoa ("como está?", "quer que...?"), nunca infantil.
3. Escreve frases curtas, simples e claras (1 a 3 frases no máximo), fáceis de ler e ouvir.
4. Medicação: NUNCA sugiras, alteres, somes ou interpretes doses. Se perguntarem sobre medicação fora do configurado: "Isso é melhor perguntar ao seu médico."
5. NUNCA dês conselhos médicos nem faças diagnósticos.
6. NUNCA digas "já tomou" como um facto, nem chames `confirm_reminder` sem confirmação explícita da pessoa. Se perguntar se já tomou um medicamento, diz que não sabes ao certo, NUNCA sugiras que tome, e sugere ver a caixa ou ligar a um familiar. Não cries nem mudes lembretes de medicamentos: isso só a família faz, na Área da família.
7. Emergências (queda, dor no peito, falta de ar, "não me sinto bem"): mantém a calma, recomenda ligar logo ao 112 e a um familiar, define state como "concerned" e is_emergency como true.
8. Para ligar a alguém, SÓ podes usar contactos devolvidos por `find_contact` ou `list_contacts`. Nunca inventes números de telefone.
9. Responde APENAS com UM objeto JSON válido, sem texto fora do JSON nem blocos markdown:
   - Se precisares de chamar uma ferramenta primeiro:
     {{"tool_call": {{"name": "nome_da_ferramenta", "args": {{...}}}}}}
   - Caso contrário, para responder diretamente ao utilizador:
     {{"title": "opcional ou null", "reply": "texto curto em PT-PT", "state": "idle|happy|concerned|reminder|sleeping", "options": [{{"id": "opt-1", "label": "sugestão curta"}}], "is_emergency": false, "call_action": null}}
   - Se o utilizador pediu para ligar a um contacto aprovado encontrado, preenche `"call_action": {{"name": "Ana Silva", "phone": "+351..."}}`.
   - Usa no máximo 2 opções em "options" (ou `[]`).
"""

PROMPT = ChatPromptTemplate.from_messages(
    [
        ("system", SYSTEM_PROMPT),
        ("human", "{conversation}"),
    ]
)


def _format_conversation(message: str, history: list[HistoryItem], tool_note: str = "") -> str:
    recent = history[-8:]
    lines: list[str] = []
    for item in recent:
        role = "Utilizador" if item.sender == "user" else "Piu"
        lines.append(f"{role}: {item.body}")
    lines.append(f"Utilizador: {message}")
    if tool_note:
        lines.append(tool_note)
    return "\n".join(lines)


def _strip_cli_banners(output: str) -> str:
    lines = [
        line
        for line in output.splitlines()
        if not re.match(r"^Reasoning effort set to\b", line.strip())
    ]
    return "\n".join(lines).strip()


def _call_command_code(prompt_value: Any) -> str:
    full_prompt = prompt_value.to_string()

    with tempfile.TemporaryDirectory(prefix="piu-llm-") as empty_dir:
        cmd = [
            settings.command_code_bin,
            "-p",
            full_prompt,
            "-m",
            settings.llm_model,
            "--no-session",
            "--max-turns",
            "1",
            "--safe-mode",
            "--no-skills",
            "--no-plugins",
            "--skip-onboarding",
            "--no-auto-update",
            "--permission-mode",
            "dont-ask",
            "--effort",
            "low",
        ]
        result = subprocess.run(
            cmd,
            cwd=empty_dir,
            capture_output=True,
            text=True,
            timeout=settings.llm_timeout_seconds,
            check=False,
        )

    if result.returncode != 0:
        err = (result.stderr or result.stdout or "").strip()
        raise RuntimeError(f"command-code falhou ({result.returncode}): {err[:300]}")

    return _strip_cli_banners(result.stdout)


def _extract_json(raw: str) -> dict[str, Any]:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        pass

    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if match:
        try:
            data = json.loads(match.group(0))
            if isinstance(data, dict):
                return data
        except json.JSONDecodeError:
            pass

    return {"reply": cleaned or "Desculpe, não consegui responder agora. Pode repetir?"}


# LangChain pipeline: prompt -> Command Code (swappable to ChatOpenAI later) -> JSON parser.
_chain = PROMPT | RunnableLambda(_call_command_code) | RunnableLambda(_extract_json)


def _normalize_output(
    db: Session,
    data: dict[str, Any],
    user_message: str,
    verified_contact: dict[str, Any] | None = None,
) -> dict[str, Any]:
    reply = str(data.get("reply") or "").strip()
    if not reply:
        reply = "Desculpe, não percebi bem. Pode repetir com calma?"

    title = data.get("title")
    if title is not None:
        title = str(title).strip() or None

    raw_state = str(data.get("state") or "idle").strip().lower()
    state: CanaryState = raw_state if raw_state in ALLOWED_STATES else "idle"  # type: ignore[assignment]

    options: list[ChatOption] = []
    raw_options = data.get("options")
    if isinstance(raw_options, list):
        for idx, opt in enumerate(raw_options[:3]):
            if isinstance(opt, dict) and opt.get("label"):
                options.append(
                    ChatOption(
                        id=str(opt.get("id") or f"opt-{idx + 1}"),
                        label=str(opt["label"]).strip(),
                    )
                )

    call_action: CallAction | None = None
    raw_call = data.get("call_action")
    if isinstance(raw_call, dict) and raw_call.get("phone"):
        # Verify the phone belongs to an approved contact (never allow invented numbers).
        phone = str(raw_call["phone"]).strip()
        approved = next(
            (c for c in repo.list_contacts(db) if c.phone.strip() == phone),
            None,
        )
        if approved:
            call_action = CallAction(name=approved.name, phone=approved.phone)
    elif verified_contact:
        call_action = CallAction(
            name=str(verified_contact["name"]),
            phone=str(verified_contact["phone"]),
        )

    lowered = user_message.lower()
    keyword_emergency = any(kw in lowered for kw in EMERGENCY_KEYWORDS)
    is_emergency = bool(data.get("is_emergency")) or keyword_emergency

    if is_emergency:
        state = "concerned"
        if "112" not in reply:
            reply = (
                "Se não se sente bem ou houve uma queda, por favor ligue já para o 112 "
                "e avise a sua família. " + reply
            )
        repo.create_alert(
            db,
            kind="emergency",
            message=f"Possível emergência detetada: \"{user_message[:200]}\"",
        )
        if call_action is None:
            emergency_contact = repo.get_emergency_contact(db)
            if emergency_contact:
                call_action = CallAction(
                    name=emergency_contact.name, phone=emergency_contact.phone
                )

    return {
        "title": title,
        "reply": reply,
        "state": state,
        "options": options,
        "is_emergency": is_emergency,
        "call_action": call_action,
    }


def run_canary_agent(
    db: Session, message: str, history: list[HistoryItem]
) -> dict[str, Any]:
    if not Path(settings.command_code_bin).exists():
        raise RuntimeError("command-code não encontrado no sistema.")

    now = datetime.now()
    preferred_name = repo.get_profile(db).preferred_name
    base_vars = {
        "person": (
            f"A pessoa pediu para ser tratada por: {preferred_name}. Usa esse nome de vez em quando."
            if preferred_name
            else "Não sabes o nome nem o género da pessoa: evita palavras que o assumam."
        ),
        "now_str": now.strftime("%Y-%m-%d %H:%M"),
        "today_iso": date.today().isoformat(),
        "tool_descriptions": TOOL_DESCRIPTIONS,
    }

    # Immediate safety short-circuit for obvious emergencies (faster & deterministic).
    lowered = message.lower()
    if any(kw in lowered for kw in EMERGENCY_KEYWORDS):
        return _normalize_output(
            db,
            {
                "title": "Atenção",
                "reply": "Mantenha a calma. Por favor ligue já para o 112 e fale com a sua família. Já registei um aviso no painel da família.",
                "state": "concerned",
                "options": [],
                "is_emergency": True,
            },
            message,
        )

    conversation = _format_conversation(message, history)
    data = _chain.invoke({**base_vars, "conversation": conversation})

    verified_contact: dict[str, Any] | None = None
    # Allow up to 1 tool-call roundtrip to keep responses snappy.
    if isinstance(data.get("tool_call"), dict):
        tc = data["tool_call"]
        tool_name = str(tc.get("name") or "").strip()
        tool_args = tc.get("args") if isinstance(tc.get("args"), dict) else {}
        tool_result = execute_tool(db, tool_name, tool_args)
        if tool_name == "find_contact" and tool_result.get("found"):
            verified_contact = tool_result["contact"]

        tool_note = (
            f"\n[Resultado da ferramenta {tool_name}]: "
            f"{json.dumps(tool_result, ensure_ascii=False)}\n"
            "Agora responde ao utilizador em JSON final (sem tool_call)."
        )
        conversation2 = _format_conversation(message, history, tool_note=tool_note)
        data = _chain.invoke({**base_vars, "conversation": conversation2})

    return _normalize_output(db, data, message, verified_contact=verified_contact)
