"""Standalone MCP server for Piu (reminders, agenda, contacts, read_image).

Runs over stdio by default (compatible with Claude Desktop):
    python server.py

Or over streamable HTTP for Docker/network:
    MCP_TRANSPORT=streamable-http python server.py
"""

from datetime import date, datetime, timedelta, timezone
import getpass
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Any

from mcp.server.mcpserver import MCPServer
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    desc,
    select,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker


def _default_db_url() -> str:
    return f"postgresql+psycopg://{getpass.getuser()}@localhost:5432/piu"


DATABASE_URL = os.getenv("DATABASE_URL", _default_db_url())
COMMAND_CODE_BIN = os.getenv(
    "COMMAND_CODE_BIN",
    shutil.which("command-code") or str(Path.home() / ".local" / "bin" / "command-code"),
)
VISION_MODEL = os.getenv("VISION_MODEL", "deepseek/deepseek-v4.1-flash")

engine = (
    create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
    if DATABASE_URL.startswith("sqlite")
    else create_engine(DATABASE_URL, pool_pre_ping=True)
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


# Lembretes de medicação só se configuram na Área da família (docs/SEGURANCA.md).
MEDICATION_WORDS = re.compile(
    r"comprimid|medica|rem[ée]dio|p[íi]lula|c[áa]psula|xarope|insulina|antibi[óo]tic|gotas|inje[cç]|dose|\b\d+\s?mg\b",
    re.IGNORECASE,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Reminder(Base):
    __tablename__ = "reminders"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    time_hhmm: Mapped[str] = mapped_column(String(5), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    grace_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class ReminderLog(Base):
    __tablename__ = "reminder_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reminder_id: Mapped[int] = mapped_column(Integer, ForeignKey("reminders.id", ondelete="CASCADE"))
    scheduled_for: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    snoozed_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    alert_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Contact(Base):
    __tablename__ = "contacts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    relationship_label: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    is_emergency: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Event(Base):
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    event_date: Mapped[str] = mapped_column(String(10), nullable=False)
    event_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


Base.metadata.create_all(bind=engine)

mcp = MCPServer("piu")


@mcp.tool()
def list_reminders() -> dict[str, Any]:
    """Lista os lembretes ativos do Piu."""
    with SessionLocal() as db:
        rows = db.scalars(
            select(Reminder).where(Reminder.is_active.is_(True)).order_by(Reminder.time_hhmm)
        ).all()
        return {
            "reminders": [
                {"id": r.id, "title": r.title, "time_hhmm": r.time_hhmm, "notes": r.notes}
                for r in rows
            ]
        }


@mcp.tool()
def create_reminder(title: str, time_hhmm: str, notes: str = "") -> dict[str, Any]:
    """Cria um novo lembrete diário (hora no formato HH:MM). Nunca de medicamentos."""
    if MEDICATION_WORDS.search(f"{title} {notes}"):
        return {"error": "Lembretes de medicação só podem ser criados na Área da família."}
    with SessionLocal() as db:
        r = Reminder(title=title.strip(), time_hhmm=time_hhmm.strip(), notes=notes.strip())
        db.add(r)
        db.commit()
        db.refresh(r)
        return {"id": r.id, "title": r.title, "time_hhmm": r.time_hhmm}


@mcp.tool()
def confirm_reminder(log_id: int | None = None) -> dict[str, Any]:
    """Regista que a pessoa disse que já tomou (só se ela o disser explicitamente)."""
    with SessionLocal() as db:
        log = _get_pending_log(db, log_id)
        if not log:
            return {"ok": False, "message": "Não há lembrete pendente."}
        log.status = "confirmed"
        log.responded_at = utc_now()
        log.snoozed_until = None
        db.commit()
        return {"ok": True, "log_id": log.id, "status": "confirmed"}


@mcp.tool()
def snooze_reminder(log_id: int | None = None, minutes: int = 15) -> dict[str, Any]:
    """Adia o lembrete pendente por alguns minutos (padrão 15)."""
    with SessionLocal() as db:
        log = _get_pending_log(db, log_id)
        if not log:
            return {"ok": False, "message": "Não há lembrete pendente."}
        log.status = "snoozed"
        log.snoozed_until = utc_now() + timedelta(minutes=max(1, minutes))
        db.commit()
        return {"ok": True, "log_id": log.id, "minutes": minutes}


def _get_pending_log(db: Session, log_id: int | None) -> ReminderLog | None:
    if log_id is not None:
        return db.get(ReminderLog, log_id)
    return db.scalar(
        select(ReminderLog)
        .where(ReminderLog.status.in_(["pending", "snoozed"]))
        .order_by(desc(ReminderLog.scheduled_for))
        .limit(1)
    )


@mcp.tool()
def list_events(when: str = "today") -> dict[str, Any]:
    """Lista eventos da agenda. when: today, tomorrow, week ou all."""
    today = date.today()
    stmt = select(Event).order_by(Event.event_date, Event.event_time)
    if when == "today":
        stmt = stmt.where(Event.event_date == today.isoformat())
    elif when == "tomorrow":
        stmt = stmt.where(Event.event_date == (today + timedelta(days=1)).isoformat())
    elif when == "week":
        stmt = stmt.where(
            Event.event_date >= today.isoformat(),
            Event.event_date <= (today + timedelta(days=7)).isoformat(),
        )
    with SessionLocal() as db:
        rows = db.scalars(stmt).all()
        return {
            "events": [
                {
                    "id": e.id,
                    "title": e.title,
                    "event_date": e.event_date,
                    "event_time": e.event_time,
                    "notes": e.notes,
                }
                for e in rows
            ]
        }


@mcp.tool()
def create_event(
    title: str, event_date: str, event_time: str | None = None, notes: str = ""
) -> dict[str, Any]:
    """Cria um evento na agenda (data YYYY-MM-DD, hora opcional HH:MM)."""
    with SessionLocal() as db:
        e = Event(
            title=title.strip(),
            event_date=event_date.strip(),
            event_time=event_time.strip() if event_time else None,
            notes=notes.strip(),
        )
        db.add(e)
        db.commit()
        db.refresh(e)
        return {"id": e.id, "title": e.title, "event_date": e.event_date}


@mcp.tool()
def list_contacts() -> dict[str, Any]:
    """Lista todos os contactos aprovados pela família."""
    with SessionLocal() as db:
        rows = db.scalars(select(Contact).order_by(desc(Contact.is_emergency), Contact.name)).all()
        return {
            "contacts": [
                {
                    "id": c.id,
                    "name": c.name,
                    "relationship": c.relationship_label,
                    "phone": c.phone,
                    "is_emergency": c.is_emergency,
                }
                for c in rows
            ]
        }


@mcp.tool()
def find_contact(query: str) -> dict[str, Any]:
    """Procura um contacto aprovado pela família por nome ou parentesco."""
    q = query.strip().lower()
    with SessionLocal() as db:
        rows = db.scalars(select(Contact)).all()
        for c in rows:
            if q in c.name.lower() or (c.relationship_label and q in c.relationship_label.lower()):
                return {
                    "found": True,
                    "name": c.name,
                    "relationship": c.relationship_label,
                    "phone": c.phone,
                }
    return {"found": False}


@mcp.tool()
def read_image(image_path: str) -> dict[str, Any]:
    """Lê uma foto (carta, receita ou rótulo) e explica em PT-PT simples, sem conselhos médicos."""
    path = Path(image_path).resolve()
    if not path.exists() or not path.is_file():
        return {"error": "Imagem não encontrada."}
    prompt = (
        f"Lê a imagem em {path} e explica em português de Portugal simples (2 a 4 frases). "
        "Se for receita ou medicamento, lê apenas o texto visível, nunca interpretes doses, "
        "e recomenda falar com o médico ou farmacêutico."
    )
    with tempfile.TemporaryDirectory(prefix="piu-mcp-img-") as empty_dir:
        res = subprocess.run(
            [
                COMMAND_CODE_BIN,
                "-p",
                prompt,
                "-m",
                VISION_MODEL,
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
    if res.returncode != 0:
        return {"error": "Não foi possível ler a imagem."}
    lines = [
        line for line in res.stdout.splitlines() if not re.match(r"^Reasoning effort set to\b", line.strip())
    ]
    return {"explanation": "\n".join(lines).strip()}


if __name__ == "__main__":
    transport = os.getenv("MCP_TRANSPORT", "stdio")
    if transport == "streamable-http":
        mcp.run(transport="streamable-http", host="0.0.0.0", port=int(os.getenv("MCP_PORT", "8001")))
    else:
        mcp.run(transport="stdio")
