from pathlib import Path
import re
import subprocess
import tempfile

from .config import settings

VISION_PROMPT = """És o Piu, um companheiro calmo e respeitoso para pessoas mais velhas.
Lê e analisa a imagem em {image_path} e explica o conteúdo em português de Portugal (PT-PT) simples, curto e claro (2 a 5 frases).

Regras obrigatórias:
- Se for uma carta, resume quem enviou, o assunto principal e se há alguma data ou ação importante.
- Se for uma receita médica ou caixa/rótulo de medicamento, lê apenas o texto visível de forma clara. NUNCA sugiras, alteres, somes ou interpretes doses, e acrescenta sempre: "Para confirmar a toma ou qualquer dúvida, fale com o seu médico ou farmacêutico."
- Se a imagem estiver desfocada ou ilegível, pede com calma para tirar outra foto com mais luz.
- Usa tratamento respeitoso na 3.ª pessoa, nunca infantil.
- Responde apenas com o texto da explicação, sem markdown nem títulos.
"""


def _strip_cli_banners(output: str) -> str:
    lines = [
        line
        for line in output.splitlines()
        if not re.match(r"^Reasoning effort set to\b", line.strip())
    ]
    return "\n".join(lines).strip()


def read_image_file(image_path: str | Path) -> str:
    path = Path(image_path).resolve()
    if not path.exists() or not path.is_file():
        raise RuntimeError("Imagem não encontrada.")
    if not Path(settings.command_code_bin).exists():
        raise RuntimeError("command-code não encontrado no sistema.")

    prompt = VISION_PROMPT.format(image_path=str(path))
    with tempfile.TemporaryDirectory(prefix="piu-vision-") as empty_dir:
        result = subprocess.run(
            [
                settings.command_code_bin,
                "-p",
                prompt,
                "-m",
                settings.vision_model,
                "--add-dir",
                str(path.parent),
                "--no-session",
                "--max-turns",
                "3",
                "--safe-mode",
                "--no-skills",
                "--no-plugins",
                "--skip-onboarding",
                "--no-auto-update",
                "--permission-mode",
                "dont-ask",
                "--effort",
                "low",
            ],
            cwd=empty_dir,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )

    if result.returncode != 0:
        err = (result.stderr or result.stdout or "").strip()
        raise RuntimeError(f"Erro ao ler a imagem: {err[:200]}")

    cleaned = _strip_cli_banners(result.stdout)
    return cleaned or "Não consegui ler bem a imagem. Pode tentar tirar outra com mais luz?"


def read_image_bytes(image_bytes: bytes, suffix: str = ".jpg") -> str:
    safe_suffix = suffix if suffix.startswith(".") and len(suffix) <= 6 else ".jpg"
    with tempfile.TemporaryDirectory(prefix="piu-img-") as tmp_dir:
        target = Path(tmp_dir) / f"photo{safe_suffix}"
        target.write_bytes(image_bytes)
        return read_image_file(target)
