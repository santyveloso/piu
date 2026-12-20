from contextlib import asynccontextmanager
from datetime import datetime
import json
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .agent import run_canary_agent
from .config import settings
from .database import get_db, init_db
from . import repository as repo
from .models import Contact, Profile, utc_now
from .scheduler import start_scheduler, stop_scheduler
from .schemas import (
    CallAction,
    ChatRequest,
    ChatResponse,
    ContactCreate,
    ContactUpdate,
    EventCreate,
    HelpContactCreate,
    HistoryItem,
    OptionSelectRequest,
    PinCheckRequest,
    ProfileResponse,
    ProfileUpdate,
    ReminderCreate,
    ReminderUpdate,
    SpeakRequest,
    VoiceResponse,
)
from .speech import (
    active_tts_engine,
    get_audio_path,
    is_stt_available,
    is_tts_available,
    synthesize_speech,
    transcribe_audio,
    warmup_tts,
)
from .vision import read_image_bytes


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    if settings.enable_tts_warmup:
        warmup_tts()
    if settings.enable_scheduler:
        start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()


app = FastAPI(title="Piu API", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_family_pin(
    x_family_pin: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> None:
    expected = repo.get_setting(db, "family_pin", settings.family_pin)
    if not x_family_pin or x_family_pin.strip() != expected:
        raise HTTPException(status_code=401, detail="PIN incorreto.")


# --- Health & Status ---

@app.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "llm_provider": "command-code",
        "llm_model": settings.llm_model,
        "stt_available": is_stt_available(),
        "tts_available": is_tts_available(),
        "tts_engine": active_tts_engine(),
    }


@app.get("/api/messages")
def get_messages(db: Session = Depends(get_db)) -> dict[str, object]:
    rows = repo.list_messages(db, limit=60)
    return {"messages": [repo.serialize_message(m) for m in rows]}


@app.post("/api/messages/{message_id}/select")
def select_message_option(
    message_id: int,
    payload: OptionSelectRequest,
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    repo.mark_message_option_selected(db, message_id, payload.option_id)
    return {"ok": True}


@app.get("/api/status")
def elder_status(db: Session = Depends(get_db)) -> dict[str, object]:
    due = repo.get_due_reminder_log(db)
    unresolved_alerts = repo.list_alerts(db, unresolved_only=True)
    return {
        "due_reminder": (
            {
                "log_id": due.id,
                "reminder_id": due.reminder_id,
                "title": due.reminder.title,
                "time_hhmm": due.reminder.time_hhmm,
                "notes": due.reminder.notes,
            }
            if due
            else None
        ),
        "has_missed_alert": any(a.kind == "missed_reminder" for a in unresolved_alerts),
        "open_alerts_count": len(unresolved_alerts),
    }


@app.get("/api/elder/overview")
def elder_overview(db: Session = Depends(get_db)) -> dict[str, object]:
    reminders = repo.list_reminders(db, active_only=True)
    due = repo.get_due_reminder_log(db)
    contacts = repo.list_contacts(db)
    events = repo.list_events(db)
    return {
        "reminders": [
            {
                "id": r.id,
                "title": r.title,
                "time_hhmm": r.time_hhmm,
                "notes": r.notes,
                "grace_minutes": r.grace_minutes,
                "is_active": r.is_active,
            }
            for r in reminders
        ],
        "due_reminder": (
            {
                "log_id": due.id,
                "reminder_id": due.reminder_id,
                "title": due.reminder.title,
                "time_hhmm": due.reminder.time_hhmm,
                "notes": due.reminder.notes,
            }
            if due
            else None
        ),
        "contacts": [
            {
                "id": c.id,
                "name": c.name,
                "relationship_label": c.relationship_label,
                "phone": c.phone,
                "is_emergency": c.is_emergency,
            }
            for c in contacts
        ],
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "event_date": e.event_date,
                "event_time": e.event_time,
                "notes": e.notes,
            }
            for e in events
        ],
    }


# --- Profile (primeiro dia e preferências) ---

def _profile_response(profile: Profile) -> ProfileResponse:
    return ProfileResponse(
        has_consent=profile.consent_at is not None,
        onboarded=profile.onboarded_at is not None,
        preferred_name=profile.preferred_name,
        voice_style=profile.voice_style,  # type: ignore[arg-type]
        text_size=profile.text_size,  # type: ignore[arg-type]
        input_mode=profile.input_mode,  # type: ignore[arg-type]
        help_contact_id=profile.help_contact_id,
        wants_invite=profile.wants_invite,
    )


@app.get("/api/profile")
def get_profile(db: Session = Depends(get_db)) -> ProfileResponse:
    return _profile_response(repo.get_profile(db))


@app.patch("/api/profile")
def update_profile(
    payload: ProfileUpdate, db: Session = Depends(get_db)
) -> ProfileResponse:
    changes = payload.model_dump(exclude_unset=True)
    consent = changes.pop("consent", None)
    onboarded = changes.pop("onboarded", None)

    has_consent = consent or repo.get_profile(db).consent_at is not None
    if changes and not has_consent:
        raise HTTPException(status_code=409, detail="A pessoa ainda não autorizou guardar.")

    name = changes.get("preferred_name")
    if name is not None:
        changes["preferred_name"] = " ".join(name.split()) or None
    contact_id = changes.get("help_contact_id")
    if contact_id is not None and not db.get(Contact, contact_id):
        raise HTTPException(status_code=404, detail="Contacto não encontrado.")

    if consent:
        changes["consent_at"] = utc_now()
    if onboarded:
        changes["onboarded_at"] = utc_now()
    return _profile_response(repo.update_profile(db, changes))


@app.delete("/api/profile")
def delete_profile(db: Session = Depends(get_db)) -> ProfileResponse:
    """Apaga todas as respostas. A app volta a perguntar como no primeiro dia."""
    repo.delete_profile(db)
    return _profile_response(repo.get_profile(db))


@app.post("/api/profile/help-contact")
def add_help_contact(
    payload: HelpContactCreate, db: Session = Depends(get_db)
) -> ProfileResponse:
    """A pessoa escreve o nome e o número de quem quer que o Piu chame."""
    if repo.get_profile(db).consent_at is None:
        raise HTTPException(status_code=409, detail="A pessoa ainda não autorizou guardar.")
    contact = repo.create_contact(db, name=payload.name, phone=payload.phone)
    return _profile_response(repo.update_profile(db, {"help_contact_id": contact.id}))


@app.post("/api/speak")
def speak_text(payload: SpeakRequest, db: Session = Depends(get_db)) -> dict[str, str | None]:
    """Lê em voz alta um texto da app (perguntas do primeiro dia, exemplos de voz)."""
    return {"audio_url": speak(db, payload.text, payload.voice_style)}


# --- Elder Interaction ---

def speak(db: Session, text: str, voice_style: str | None = None) -> str | None:
    """Diz o texto como a pessoa prefere ouvir e devolve o endereço do áudio."""
    style = voice_style or repo.get_profile(db).voice_style
    audio_id = synthesize_speech(text, style)
    return f"/api/audio/{audio_id}" if audio_id else None


def _persist_and_build_chat_response(
    db: Session,
    user_text: str | None,
    result: dict[str, object],
    audio_url: str | None,
) -> ChatResponse:
    user_msg_id: str | None = None
    if user_text:
        user_msg = repo.add_message(db, sender="user", body=user_text)
        user_msg_id = str(user_msg.id)

    options_raw = [
        opt.model_dump() if hasattr(opt, "model_dump") else opt
        for opt in (result.get("options") or [])  # type: ignore[union-attr]
    ]
    call_action = result.get("call_action")
    call_name = call_action.name if isinstance(call_action, CallAction) else None
    call_phone = call_action.phone if isinstance(call_action, CallAction) else None

    canary_msg = repo.add_message(
        db,
        sender="canary",
        title=result.get("title"),  # type: ignore[arg-type]
        body=str(result["reply"]),
        options=options_raw or None,
        audio_url=audio_url,
        is_emergency=bool(result.get("is_emergency")),
        call_name=call_name,
        call_phone=call_phone,
    )

    return ChatResponse(
        reply=str(result["reply"]),
        title=result.get("title"),  # type: ignore[arg-type]
        state=result.get("state", "idle"),  # type: ignore[arg-type]
        options=result.get("options", []),  # type: ignore[arg-type]
        audio_url=audio_url,
        is_emergency=bool(result.get("is_emergency")),
        call_action=call_action if isinstance(call_action, CallAction) else None,
        user_message_id=user_msg_id,
        canary_message_id=str(canary_msg.id),
    )


@app.post("/api/transcribe")
async def transcribe(audio: UploadFile = File(...)) -> dict[str, str]:
    audio_bytes = await audio.read()
    if not audio_bytes:
        return {"transcript": ""}
    suffix = Path(audio.filename or "recording.webm").suffix or ".webm"
    try:
        transcript = transcribe_audio(audio_bytes, suffix=suffix)
    except Exception:
        return {"transcript": ""}
    return {"transcript": transcript}


@app.post("/api/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, db: Session = Depends(get_db)) -> ChatResponse:
    try:
        result = run_canary_agent(db, payload.message, payload.history)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    audio_url = speak(db, result["reply"])
    return _persist_and_build_chat_response(db, payload.message, result, audio_url)


@app.post("/api/voice", response_model=VoiceResponse)
async def voice(
    audio: UploadFile = File(...),
    history: str = Form("[]"),
    db: Session = Depends(get_db),
) -> VoiceResponse:
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Áudio vazio.")

    try:
        parsed_history = [HistoryItem(**item) for item in json.loads(history)]
    except Exception:
        parsed_history = []

    suffix = Path(audio.filename or "recording.webm").suffix or ".webm"

    try:
        transcript = transcribe_audio(audio_bytes, suffix=suffix)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    if not transcript:
        fallback = "Não consegui ouvir bem. Pode carregar no microfone e tentar outra vez?"
        return VoiceResponse(
            transcript="",
            reply=fallback,
            state="idle",
            audio_url=speak(db, fallback),
        )

    try:
        result = run_canary_agent(db, transcript, parsed_history)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    audio_url = speak(db, result["reply"])
    chat_resp = _persist_and_build_chat_response(db, transcript, result, audio_url)
    return VoiceResponse(transcript=transcript, **chat_resp.model_dump())


@app.post("/api/image", response_model=ChatResponse)
async def read_photo(
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> ChatResponse:
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Imagem vazia.")

    suffix = Path(image.filename or "photo.jpg").suffix or ".jpg"
    try:
        explanation = read_image_bytes(image_bytes, suffix=suffix)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    audio_url = speak(db, explanation)
    result = {
        "title": "Leitura da foto",
        "reply": explanation,
        "state": "idle",
        "options": [],
        "is_emergency": False,
        "call_action": None,
    }
    return _persist_and_build_chat_response(
        db, f"Foto enviada ({image.filename or 'imagem'})", result, audio_url
    )


@app.post("/api/reminder-logs/{log_id}/confirm")
def confirm_reminder(log_id: int, db: Session = Depends(get_db)) -> ChatResponse:
    log = repo.confirm_reminder_log(db, log_id)
    if not log:
        raise HTTPException(status_code=404, detail="Lembrete não encontrado.")
    # Relata o que a pessoa disse e quando; não afirma que tomou (docs/SEGURANCA.md).
    reply = f"Obrigado. Fica registado que me disse às {datetime.now():%H:%M} que já tomou."
    audio_url = speak(db, reply)
    return _persist_and_build_chat_response(
        db,
        "Já tomei",
        {"title": "Registado", "reply": reply, "state": "happy", "options": []},
        audio_url,
    )


@app.post("/api/reminder-logs/{log_id}/snooze")
def snooze_reminder(
    log_id: int, minutes: int = 15, db: Session = Depends(get_db)
) -> ChatResponse:
    log = repo.snooze_reminder_log(db, log_id, minutes=minutes)
    if not log:
        raise HTTPException(status_code=404, detail="Lembrete não encontrado.")
    reply = f"Combinado. Volto a lembrar com calma daqui a {minutes} minutos."
    audio_url = speak(db, reply)
    return _persist_and_build_chat_response(
        db,
        f"Lembrar daqui a {minutes} minutos",
        {"title": None, "reply": reply, "state": "idle", "options": []},
        audio_url,
    )


@app.get("/api/audio/{audio_id}")
def serve_audio(audio_id: str) -> FileResponse:
    path = get_audio_path(audio_id)
    if not path:
        raise HTTPException(status_code=404, detail="Áudio não encontrado.")
    return FileResponse(path, media_type="audio/mpeg", filename=f"{audio_id}.mp3")


# --- Family Panel (PIN-protected) ---

@app.post("/api/family/auth")
def family_auth(
    payload: PinCheckRequest, db: Session = Depends(get_db)
) -> dict[str, bool]:
    expected = repo.get_setting(db, "family_pin", settings.family_pin)
    if payload.pin.strip() != expected:
        raise HTTPException(status_code=401, detail="PIN incorreto.")
    return {"ok": True}


@app.get("/api/family/dashboard", dependencies=[Depends(require_family_pin)])
def family_dashboard(db: Session = Depends(get_db)) -> dict[str, object]:
    reminders = repo.list_reminders(db)
    contacts = repo.list_contacts(db)
    events = repo.list_events(db)
    logs = repo.list_reminder_logs(db, limit=30)
    alerts = repo.list_alerts(db)
    return {
        "user_name": repo.get_setting(db, "user_name", ""),
        "reminders": [
            {
                "id": r.id,
                "title": r.title,
                "time_hhmm": r.time_hhmm,
                "notes": r.notes,
                "grace_minutes": r.grace_minutes,
                "is_active": r.is_active,
            }
            for r in reminders
        ],
        "contacts": [
            {
                "id": c.id,
                "name": c.name,
                "relationship_label": c.relationship_label,
                "phone": c.phone,
                "is_emergency": c.is_emergency,
            }
            for c in contacts
        ],
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "event_date": e.event_date,
                "event_time": e.event_time,
                "notes": e.notes,
            }
            for e in events
        ],
        "logs": [
            {
                "id": l.id,
                "reminder_id": l.reminder_id,
                "reminder_title": l.reminder.title if l.reminder else "",
                "status": l.status,
                "scheduled_for": l.scheduled_for.isoformat(),
                "responded_at": l.responded_at.isoformat() if l.responded_at else None,
            }
            for l in logs
        ],
        "alerts": [
            {
                "id": a.id,
                "kind": a.kind,
                "message": a.message,
                "is_resolved": a.is_resolved,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
    }


@app.post("/api/family/reminders", dependencies=[Depends(require_family_pin)])
def family_create_reminder(
    payload: ReminderCreate, db: Session = Depends(get_db)
) -> dict[str, object]:
    r = repo.create_reminder(db, **payload.model_dump())
    return {"id": r.id, "title": r.title, "time_hhmm": r.time_hhmm}


@app.patch(
    "/api/family/reminders/{reminder_id}", dependencies=[Depends(require_family_pin)]
)
def family_update_reminder(
    reminder_id: int, payload: ReminderUpdate, db: Session = Depends(get_db)
) -> dict[str, object]:
    r = repo.update_reminder(db, reminder_id, **payload.model_dump(exclude_unset=True))
    if not r:
        raise HTTPException(status_code=404, detail="Lembrete não encontrado.")
    return {"id": r.id, "is_active": r.is_active}


@app.delete(
    "/api/family/reminders/{reminder_id}", dependencies=[Depends(require_family_pin)]
)
def family_delete_reminder(
    reminder_id: int, db: Session = Depends(get_db)
) -> dict[str, bool]:
    if not repo.delete_reminder(db, reminder_id):
        raise HTTPException(status_code=404, detail="Lembrete não encontrado.")
    return {"ok": True}


@app.post(
    "/api/family/reminders/{reminder_id}/trigger",
    dependencies=[Depends(require_family_pin)],
)
def family_trigger_reminder(
    reminder_id: int, db: Session = Depends(get_db)
) -> dict[str, object]:
    log = repo.trigger_reminder_now(db, reminder_id)
    if not log:
        raise HTTPException(status_code=404, detail="Lembrete não encontrado.")
    return {"ok": True, "log_id": log.id}


@app.post("/api/family/contacts", dependencies=[Depends(require_family_pin)])
def family_create_contact(
    payload: ContactCreate, db: Session = Depends(get_db)
) -> dict[str, object]:
    c = repo.create_contact(db, **payload.model_dump())
    return {"id": c.id, "name": c.name}


@app.patch(
    "/api/family/contacts/{contact_id}", dependencies=[Depends(require_family_pin)]
)
def family_update_contact(
    contact_id: int, payload: ContactUpdate, db: Session = Depends(get_db)
) -> dict[str, object]:
    c = repo.update_contact(db, contact_id, **payload.model_dump(exclude_unset=True))
    if not c:
        raise HTTPException(status_code=404, detail="Contacto não encontrado.")
    return {"id": c.id}


@app.delete(
    "/api/family/contacts/{contact_id}", dependencies=[Depends(require_family_pin)]
)
def family_delete_contact(
    contact_id: int, db: Session = Depends(get_db)
) -> dict[str, bool]:
    if not repo.delete_contact(db, contact_id):
        raise HTTPException(status_code=404, detail="Contacto não encontrado.")
    return {"ok": True}


@app.post("/api/family/events", dependencies=[Depends(require_family_pin)])
def family_create_event(
    payload: EventCreate, db: Session = Depends(get_db)
) -> dict[str, object]:
    e = repo.create_event(db, **payload.model_dump())
    return {"id": e.id, "title": e.title}


@app.delete("/api/family/events/{event_id}", dependencies=[Depends(require_family_pin)])
def family_delete_event(
    event_id: int, db: Session = Depends(get_db)
) -> dict[str, bool]:
    if not repo.delete_event(db, event_id):
        raise HTTPException(status_code=404, detail="Evento não encontrado.")
    return {"ok": True}


@app.post(
    "/api/family/alerts/{alert_id}/resolve", dependencies=[Depends(require_family_pin)]
)
def family_resolve_alert(
    alert_id: int, db: Session = Depends(get_db)
) -> dict[str, bool]:
    if not repo.resolve_alert(db, alert_id):
        raise HTTPException(status_code=404, detail="Alerta não encontrado.")
    return {"ok": True}
