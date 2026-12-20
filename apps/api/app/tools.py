from datetime import date, timedelta
import re
from typing import Any

from sqlalchemy.orm import Session

from . import repository as repo

# Lembretes de medicação só se configuram na Área da família (docs/SEGURANCA.md).
MEDICATION_WORDS = re.compile(
    r"comprimid|medica|rem[ée]dio|p[íi]lula|c[áa]psula|xarope|insulina|antibi[óo]tic|gotas|inje[cç]|dose|\b\d+\s?mg\b",
    re.IGNORECASE,
)

TOOL_DESCRIPTIONS = """Ferramentas disponíveis (mesmas do servidor MCP Piu):
1. list_reminders {} -> lista lembretes ativos e pendentes.
2. create_reminder {"title": "str", "time_hhmm": "HH:MM", "notes": "str opcional"} -> cria um novo lembrete diário (nunca de medicamentos).
3. confirm_reminder {"log_id": int opcional} -> confirma que o utilizador já tomou o lembrete pendente (SÓ usar quando o utilizador confirmar explicitamente!).
4. snooze_reminder {"log_id": int opcional, "minutes": 15} -> adia o lembrete pendente.
5. list_events {"when": "today|tomorrow|week|all"} -> lista eventos da agenda.
6. create_event {"title": "str", "event_date": "YYYY-MM-DD", "event_time": "HH:MM opcional", "notes": "str opcional"} -> adiciona evento à agenda.
7. list_contacts {} -> lista todos os contactos aprovados pela família.
8. find_contact {"query": "nome ou parentesco"} -> procura um contacto aprovado pela família para ligar.
"""


def execute_tool(db: Session, name: str, args: dict[str, Any]) -> dict[str, Any]:
    if name == "list_reminders":
        reminders = repo.list_reminders(db, active_only=True)
        due = repo.get_due_reminder_log(db)
        return {
            "reminders": [
                {
                    "id": r.id,
                    "title": r.title,
                    "time": r.time_hhmm,
                    "notes": r.notes,
                }
                for r in reminders
            ],
            "due_now": (
                {
                    "log_id": due.id,
                    "title": due.reminder.title,
                    "time": due.reminder.time_hhmm,
                }
                if due
                else None
            ),
        }

    if name == "create_reminder":
        title = str(args.get("title") or "").strip()
        time_hhmm = str(args.get("time_hhmm") or "").strip()
        notes = str(args.get("notes") or "").strip()
        if not title or len(time_hhmm) != 5 or ":" not in time_hhmm:
            return {"error": "Falta o título ou a hora no formato HH:MM."}
        if MEDICATION_WORDS.search(f"{title} {notes}"):
            return {"error": "Lembretes de medicação só podem ser criados na Área da família."}
        created = repo.create_reminder(db, title=title, time_hhmm=time_hhmm, notes=notes)
        return {
            "created": {
                "id": created.id,
                "title": created.title,
                "time": created.time_hhmm,
            }
        }

    if name == "confirm_reminder":
        log_id = args.get("log_id")
        if log_id is not None:
            log = repo.confirm_reminder_log(db, int(log_id))
        else:
            log = repo.confirm_latest_pending_reminder(db)
        if not log:
            return {"ok": False, "message": "Não há nenhum lembrete pendente para confirmar."}
        return {"ok": True, "log_id": log.id, "status": log.status}

    if name == "snooze_reminder":
        log_id = args.get("log_id")
        minutes = int(args.get("minutes") or 15)
        if log_id is None:
            due = repo.get_due_reminder_log(db)
            log_id = due.id if due else None
        if log_id is None:
            return {"ok": False, "message": "Não há nenhum lembrete pendente para adiar."}
        log = repo.snooze_reminder_log(db, int(log_id), minutes=minutes)
        return {"ok": bool(log), "minutes": minutes}

    if name == "list_events":
        when = str(args.get("when") or "today").lower()
        today = date.today()
        if when == "today":
            events = repo.list_events(db, today.isoformat(), today.isoformat())
        elif when == "tomorrow":
            tmr = (today + timedelta(days=1)).isoformat()
            events = repo.list_events(db, tmr, tmr)
        elif when == "week":
            end = (today + timedelta(days=7)).isoformat()
            events = repo.list_events(db, today.isoformat(), end)
        else:
            events = repo.list_events(db)
        return {
            "when": when,
            "events": [
                {
                    "id": e.id,
                    "title": e.title,
                    "date": e.event_date,
                    "time": e.event_time,
                    "notes": e.notes,
                }
                for e in events
            ],
        }

    if name == "create_event":
        title = str(args.get("title") or "").strip()
        event_date = str(args.get("event_date") or date.today().isoformat()).strip()
        event_time = args.get("event_time")
        notes = str(args.get("notes") or "").strip()
        if not title:
            return {"error": "Falta o título do evento."}
        created = repo.create_event(
            db,
            title=title,
            event_date=event_date,
            event_time=str(event_time).strip() if event_time else None,
            notes=notes,
        )
        return {
            "created": {
                "id": created.id,
                "title": created.title,
                "date": created.event_date,
                "time": created.event_time,
            }
        }

    if name == "list_contacts":
        contacts = repo.list_contacts(db)
        return {
            "contacts": [
                {
                    "id": c.id,
                    "name": c.name,
                    "relationship": c.relationship_label,
                    "phone": c.phone,
                    "is_emergency": c.is_emergency,
                }
                for c in contacts
            ]
        }

    if name == "find_contact":
        query = str(args.get("query") or "").strip()
        contact = repo.find_contact(db, query)
        if not contact:
            return {"found": False}
        return {
            "found": True,
            "contact": {
                "id": contact.id,
                "name": contact.name,
                "relationship": contact.relationship_label,
                "phone": contact.phone,
                "is_emergency": contact.is_emergency,
            },
        }

    return {"error": f"Ferramenta desconhecida: {name}"}
