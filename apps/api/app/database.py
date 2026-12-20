from collections.abc import Generator
from datetime import date, timedelta
import json

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from .config import settings
from .models import AppSetting, Base, Contact, Event, Message, Reminder


def _build_engine(url: str):
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False})
    return create_engine(url, pool_pre_ping=True)


engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_demo_data(db)


def seed_demo_data(db: Session) -> None:
    """Populate invented demo records once (never real health data)."""
    if db.get(AppSetting, "family_pin") is None:
        db.add(AppSetting(key="family_pin", value=settings.family_pin))
    if db.get(AppSetting, "user_name") is None:
        db.add(AppSetting(key="user_name", value="Sr. António"))

    has_reminders = db.scalar(select(Reminder.id).limit(1)) is not None
    if not has_reminders:
        db.add_all(
            [
                Reminder(
                    title="Comprimido da manhã (demo)",
                    time_hhmm="09:00",
                    notes="Tomar após o pequeno-almoço.",
                    grace_minutes=30,
                    is_active=True,
                ),
                Reminder(
                    title="Comprimido da noite (demo)",
                    time_hhmm="21:00",
                    notes="Tomar com um copo de água.",
                    grace_minutes=30,
                    is_active=True,
                ),
            ]
        )

    has_contacts = db.scalar(select(Contact.id).limit(1)) is not None
    if not has_contacts:
        db.add_all(
            [
                Contact(
                    name="Ana Silva",
                    relationship_label="Filha",
                    phone="+351 910 000 001",
                    is_emergency=True,
                ),
                Contact(
                    name="João Silva",
                    relationship_label="Filho",
                    phone="+351 910 000 002",
                    is_emergency=False,
                ),
            ]
        )

    has_events = db.scalar(select(Event.id).limit(1)) is not None
    if not has_events:
        today = date.today()
        tomorrow = today + timedelta(days=1)
        db.add_all(
            [
                Event(
                    title="Chamada com a Ana",
                    event_date=today.isoformat(),
                    event_time="19:00",
                    notes="Conversa de fim de tarde.",
                ),
                Event(
                    title="Consulta no centro de saúde (demo)",
                    event_date=tomorrow.isoformat(),
                    event_time="10:30",
                    notes="A Ana passa para levar de carro às 10:00.",
                ),
            ]
        )

    has_messages = db.scalar(select(Message.id).limit(1)) is not None
    if not has_messages:
        welcome_options = [
            {"id": "opt-agenda", "label": "O que tenho marcado hoje?"},
            {"id": "opt-reminders", "label": "Quais são os meus lembretes?"},
            {"id": "opt-call-ana", "label": "Ligar à minha filha Ana"},
        ]
        db.add(
            Message(
                sender="canary",
                title="Olá",
                body=(
                    "Estou por aqui se precisar de alguma coisa. "
                    "Pode carregar no microfone para falar, escrever uma mensagem ou mostrar-me uma carta com a câmara."
                ),
                options_json=json.dumps(welcome_options, ensure_ascii=False),
            )
        )

    db.commit()
