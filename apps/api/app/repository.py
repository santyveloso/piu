from datetime import date, datetime, timedelta, timezone
import json
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session, joinedload

from .models import (
    Alert,
    AppSetting,
    Contact,
    Event,
    Message,
    Profile,
    Reminder,
    ReminderLog,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


# --- Settings ---

def get_setting(db: Session, key: str, default: str = "") -> str:
    row = db.get(AppSetting, key)
    return row.value if row else default


def set_setting(db: Session, key: str, value: str) -> None:
    row = db.get(AppSetting, key)
    if row:
        row.value = value
    else:
        db.add(AppSetting(key=key, value=value))
    db.commit()


# --- Profile (primeiro dia) ---

def get_profile(db: Session) -> Profile:
    """Devolve o perfil guardado, ou um vazio (ainda por guardar)."""
    return db.get(Profile, 1) or Profile(id=1)


def update_profile(db: Session, changes: dict[str, Any]) -> Profile:
    profile = get_profile(db)
    for key, value in changes.items():
        setattr(profile, key, value)
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def delete_profile(db: Session) -> None:
    profile = db.get(Profile, 1)
    if profile:
        db.delete(profile)
        db.commit()


# --- Reminders ---

def list_reminders(db: Session, active_only: bool = False) -> list[Reminder]:
    stmt = select(Reminder).order_by(Reminder.time_hhmm.asc(), Reminder.id.asc())
    if active_only:
        stmt = stmt.where(Reminder.is_active.is_(True))
    return list(db.scalars(stmt).all())


def create_reminder(
    db: Session,
    title: str,
    time_hhmm: str,
    notes: str = "",
    grace_minutes: int = 30,
    is_active: bool = True,
) -> Reminder:
    reminder = Reminder(
        title=title.strip(),
        time_hhmm=time_hhmm.strip(),
        notes=notes.strip(),
        grace_minutes=max(1, grace_minutes),
        is_active=is_active,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


def update_reminder(
    db: Session, reminder_id: int, **fields: Any
) -> Reminder | None:
    reminder = db.get(Reminder, reminder_id)
    if not reminder:
        return None
    for key, value in fields.items():
        if value is not None and hasattr(reminder, key):
            setattr(reminder, key, value)
    db.commit()
    db.refresh(reminder)
    return reminder


def delete_reminder(db: Session, reminder_id: int) -> bool:
    reminder = db.get(Reminder, reminder_id)
    if not reminder:
        return False
    db.delete(reminder)
    db.commit()
    return True


def trigger_reminder_now(db: Session, reminder_id: int) -> ReminderLog | None:
    reminder = db.get(Reminder, reminder_id)
    if not reminder:
        return None
    now = utc_now()
    log = ReminderLog(
        reminder_id=reminder.id,
        scheduled_for=now,
        status="pending",
        alert_sent=False,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    # Also post a reminder card into the chat feed so the elder sees it immediately.
    body = f"Está na hora de: {reminder.title}."
    name = get_profile(db).preferred_name
    if name:
        body = f"{name}, está na hora de: {reminder.title}."
    if reminder.notes:
        body += f" {reminder.notes}"
    body += " Já tomou?"
    options = [
        {"id": f"confirm-log-{log.id}", "label": "Já tomei"},
        {"id": f"snooze-log-{log.id}", "label": "Lembrar daqui a 15 minutos"},
    ]
    add_message(
        db,
        sender="canary",
        title=f"Lembrete · {reminder.time_hhmm}",
        body=body,
        options=options,
        reminder_log_id=log.id,
    )
    return log


def confirm_reminder_log(db: Session, log_id: int) -> ReminderLog | None:
    log = db.get(ReminderLog, log_id)
    if not log:
        return None
    log.status = "confirmed"
    log.responded_at = utc_now()
    log.snoozed_until = None
    db.commit()
    db.refresh(log)
    return log


def confirm_latest_pending_reminder(db: Session) -> ReminderLog | None:
    stmt = (
        select(ReminderLog)
        .where(ReminderLog.status.in_(["pending", "snoozed", "missed"]))
        .order_by(desc(ReminderLog.scheduled_for))
        .limit(1)
    )
    log = db.scalar(stmt)
    if not log:
        return None
    return confirm_reminder_log(db, log.id)


def snooze_reminder_log(
    db: Session, log_id: int, minutes: int = 15
) -> ReminderLog | None:
    log = db.get(ReminderLog, log_id)
    if not log:
        return None
    log.status = "snoozed"
    log.snoozed_until = utc_now() + timedelta(minutes=max(1, minutes))
    db.commit()
    db.refresh(log)
    return log


def get_due_reminder_log(db: Session) -> ReminderLog | None:
    now = utc_now()
    stmt = (
        select(ReminderLog)
        .options(joinedload(ReminderLog.reminder))
        .where(ReminderLog.status.in_(["pending", "snoozed"]))
        .order_by(desc(ReminderLog.scheduled_for))
    )
    for log in db.scalars(stmt).all():
        if log.status == "pending":
            return log
        snoozed_until = _as_utc(log.snoozed_until)
        if log.status == "snoozed" and snoozed_until and snoozed_until <= now:
            return log
    return None


def list_reminder_logs(db: Session, limit: int = 50) -> list[ReminderLog]:
    stmt = (
        select(ReminderLog)
        .options(joinedload(ReminderLog.reminder))
        .order_by(desc(ReminderLog.scheduled_for))
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


# --- Contacts ---

def list_contacts(db: Session) -> list[Contact]:
    stmt = select(Contact).order_by(desc(Contact.is_emergency), Contact.name.asc())
    return list(db.scalars(stmt).all())


def find_contact(db: Session, query: str) -> Contact | None:
    q = query.strip().lower()
    if not q:
        return None
    contacts = list_contacts(db)
    for c in contacts:
        if q in c.name.lower() or (c.relationship_label and q in c.relationship_label.lower()):
            return c
    # Also allow matching individual words (e.g. "a minha filha Ana").
    words = [w for w in q.replace(",", " ").split() if len(w) >= 3]
    for word in words:
        for c in contacts:
            if word in c.name.lower() or (
                c.relationship_label and word in c.relationship_label.lower()
            ):
                return c
    return None


def get_emergency_contact(db: Session) -> Contact | None:
    """Quem chamar numa aflição: a escolha da pessoa vale mais do que a da família."""
    chosen_id = get_profile(db).help_contact_id
    chosen = db.get(Contact, chosen_id) if chosen_id else None
    if chosen:
        return chosen
    stmt = select(Contact).where(Contact.is_emergency.is_(True)).limit(1)
    return db.scalar(stmt)


def create_contact(
    db: Session,
    name: str,
    phone: str,
    relationship_label: str = "",
    is_emergency: bool = False,
) -> Contact:
    contact = Contact(
        name=name.strip(),
        phone=phone.strip(),
        relationship_label=relationship_label.strip(),
        is_emergency=is_emergency,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


def update_contact(db: Session, contact_id: int, **fields: Any) -> Contact | None:
    contact = db.get(Contact, contact_id)
    if not contact:
        return None
    for key, value in fields.items():
        if value is not None and hasattr(contact, key):
            setattr(contact, key, value)
    db.commit()
    db.refresh(contact)
    return contact


def delete_contact(db: Session, contact_id: int) -> bool:
    contact = db.get(Contact, contact_id)
    if not contact:
        return False
    db.delete(contact)
    db.commit()
    return True


# --- Events ---

def list_events(
    db: Session,
    from_date: str | None = None,
    to_date: str | None = None,
) -> list[Event]:
    stmt = select(Event).order_by(Event.event_date.asc(), Event.event_time.asc())
    if from_date:
        stmt = stmt.where(Event.event_date >= from_date)
    if to_date:
        stmt = stmt.where(Event.event_date <= to_date)
    return list(db.scalars(stmt).all())


def create_event(
    db: Session,
    title: str,
    event_date: str | None = None,
    event_time: str | None = None,
    notes: str = "",
) -> Event:
    event = Event(
        title=title.strip(),
        event_date=(event_date or date.today().isoformat()).strip(),
        event_time=event_time.strip() if event_time else None,
        notes=notes.strip(),
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def delete_event(db: Session, event_id: int) -> bool:
    event = db.get(Event, event_id)
    if not event:
        return False
    db.delete(event)
    db.commit()
    return True


# --- Alerts ---

def list_alerts(db: Session, unresolved_only: bool = False) -> list[Alert]:
    stmt = select(Alert).order_by(desc(Alert.created_at))
    if unresolved_only:
        stmt = stmt.where(Alert.is_resolved.is_(False))
    return list(db.scalars(stmt).all())


def create_alert(db: Session, kind: str, message: str) -> Alert:
    alert = Alert(kind=kind, message=message.strip())
    db.add(alert)
    db.commit()
    db.refresh(alert)
    return alert


def resolve_alert(db: Session, alert_id: int) -> Alert | None:
    alert = db.get(Alert, alert_id)
    if not alert:
        return None
    alert.is_resolved = True
    alert.resolved_at = utc_now()
    db.commit()
    db.refresh(alert)
    return alert


# --- Messages ---

def serialize_message(msg: Message) -> dict[str, Any]:
    options = None
    if msg.options_json:
        try:
            options = json.loads(msg.options_json)
        except json.JSONDecodeError:
            options = None
    created = _as_utc(msg.created_at) or utc_now()
    local_time = created.astimezone().strftime("%H:%M")
    return {
        "id": str(msg.id),
        "sender": msg.sender,
        "title": msg.title,
        "body": msg.body,
        "timestamp": local_time,
        "options": options or [],
        "selectedOptionId": msg.selected_option_id,
        "audioUrl": msg.audio_url,
        "isEmergency": msg.is_emergency,
        "callAction": (
            {"name": msg.call_name, "phone": msg.call_phone}
            if msg.call_phone
            else None
        ),
        "reminderLogId": msg.reminder_log_id,
    }


def list_messages(db: Session, limit: int = 50) -> list[Message]:
    stmt = select(Message).order_by(desc(Message.id)).limit(limit)
    rows = list(db.scalars(stmt).all())
    rows.reverse()
    return rows


def add_message(
    db: Session,
    sender: str,
    body: str,
    title: str | None = None,
    options: list[dict[str, str]] | None = None,
    audio_url: str | None = None,
    is_emergency: bool = False,
    call_name: str | None = None,
    call_phone: str | None = None,
    reminder_log_id: int | None = None,
) -> Message:
    msg = Message(
        sender=sender,
        title=title,
        body=body,
        options_json=json.dumps(options, ensure_ascii=False) if options else None,
        audio_url=audio_url,
        is_emergency=is_emergency,
        call_name=call_name,
        call_phone=call_phone,
        reminder_log_id=reminder_log_id,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


def mark_message_option_selected(
    db: Session, message_id: int, option_id: str
) -> None:
    msg = db.get(Message, message_id)
    if not msg:
        return
    msg.selected_option_id = option_id
    db.commit()
