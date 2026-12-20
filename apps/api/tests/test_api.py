import os
from datetime import date, datetime, timedelta, timezone

# Use an isolated SQLite DB and disable TTS warmup/scheduler during unit tests.
os.environ["DATABASE_URL"] = "sqlite:////tmp/piu_pytest.db"
os.environ["ENABLE_SCHEDULER"] = "false"
os.environ["ENABLE_TTS_WARMUP"] = "false"
os.environ["TTS_PROVIDER"] = "none"
os.environ["FAMILY_PIN"] = "1234"

from pathlib import Path
from fastapi.testclient import TestClient

Path("/tmp/piu_pytest.db").unlink(missing_ok=True)

from app.main import app  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import ReminderLog  # noqa: E402
from app.scheduler import check_reminders_tick  # noqa: E402
from app.tools import execute_tool  # noqa: E402

HEADERS = {"X-Family-Pin": "1234"}


def test_health_and_seeded_messages():
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"

        msgs = client.get("/api/messages").json()["messages"]
        assert len(msgs) >= 1
        assert msgs[0]["sender"] == "canary"


def test_family_pin_auth_and_crud():
    with TestClient(app) as client:
        assert client.get("/api/family/dashboard").status_code == 401
        assert (
            client.post("/api/family/auth", json={"pin": "9999"}).status_code == 401
        )
        assert client.post("/api/family/auth", json={"pin": "1234"}).status_code == 200

        # Create reminder
        r = client.post(
            "/api/family/reminders",
            headers=HEADERS,
            json={
                "title": "Vitamina D (teste)",
                "time_hhmm": "13:00",
                "notes": "Com o almoço",
                "grace_minutes": 10,
            },
        )
        assert r.status_code == 200
        rid = r.json()["id"]

        # Trigger and confirm
        trig = client.post(f"/api/family/reminders/{rid}/trigger", headers=HEADERS)
        assert trig.status_code == 200
        log_id = trig.json()["log_id"]

        status = client.get("/api/status").json()
        assert status["due_reminder"]["log_id"] == log_id

        conf = client.post(f"/api/reminder-logs/{log_id}/confirm")
        assert conf.status_code == 200
        assert conf.json()["state"] == "happy"

        # Confirm log is recorded in dashboard
        dash = client.get("/api/family/dashboard", headers=HEADERS).json()
        matching = [l for l in dash["logs"] if l["id"] == log_id]
        assert matching and matching[0]["status"] == "confirmed"

        # Clean up reminder
        assert client.delete(f"/api/family/reminders/{rid}", headers=HEADERS).status_code == 200


def test_missed_reminder_creates_family_alert():
    with TestClient(app) as client:
        r = client.post(
            "/api/family/reminders",
            headers=HEADERS,
            json={"title": "Comprimido atrasado", "time_hhmm": "08:00", "grace_minutes": 5},
        ).json()
        rid = r["id"]
        log_id = client.post(
            f"/api/family/reminders/{rid}/trigger", headers=HEADERS
        ).json()["log_id"]

        # Backdate the log past grace_minutes
        with SessionLocal() as db:
            log = db.get(ReminderLog, log_id)
            assert log is not None
            log.scheduled_for = datetime.now(timezone.utc) - timedelta(minutes=20)
            db.commit()

        check_reminders_tick()

        dash = client.get("/api/family/dashboard", headers=HEADERS).json()
        missed_alerts = [a for a in dash["alerts"] if a["kind"] == "missed_reminder"]
        assert len(missed_alerts) >= 1

        alert_id = missed_alerts[0]["id"]
        assert (
            client.post(f"/api/family/alerts/{alert_id}/resolve", headers=HEADERS).status_code
            == 200
        )


def test_emergency_short_circuit_creates_alert_and_call_action():
    with TestClient(app) as client:
        res = client.post(
            "/api/chat",
            json={"message": "Socorro, caí no chão e tenho dor no peito", "history": []},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["is_emergency"] is True
        assert body["state"] == "concerned"
        assert "112" in body["reply"]
        assert body["call_action"]["phone"] == "+351 910 000 001"


def test_mcp_tools_directly():
    with SessionLocal() as db:
        res = execute_tool(db, "find_contact", {"query": "filha"})
        assert res["found"] is True
        assert "Ana" in res["contact"]["name"]

        ev = execute_tool(
            db,
            "create_event",
            {"title": "Almoço de família", "event_date": date.today().isoformat(), "event_time": "13:00"},
        )
        assert "created" in ev

        today_events = execute_tool(db, "list_events", {"when": "today"})["events"]
        assert any(e["title"] == "Almoço de família" for e in today_events)


def test_profile_needs_consent_and_can_be_changed_and_deleted():
    with TestClient(app) as client:
        client.delete("/api/profile")
        assert client.get("/api/profile").json() == {
            "has_consent": False,
            "onboarded": False,
            "preferred_name": None,
            "voice_style": None,
            "text_size": None,
            "input_mode": None,
            "help_contact_id": None,
            "wants_invite": None,
        }

        # Sem autorização não se guarda nada, mas dá para saltar tudo.
        assert client.patch("/api/profile", json={"text_size": "large"}).status_code == 409
        assert client.patch("/api/profile", json={"onboarded": True}).json()["onboarded"] is True
        assert client.get("/api/profile").json()["text_size"] is None

        client.patch("/api/profile", json={"consent": True})
        saved = client.patch(
            "/api/profile", json={"preferred_name": "  Dona   Maria ", "text_size": "large"}
        ).json()
        assert saved["preferred_name"] == "Dona Maria"

        # Corrigir uma resposta e apagar outra não mexe no resto.
        client.patch("/api/profile", json={"text_size": "xlarge"})
        changed = client.patch("/api/profile", json={"preferred_name": None}).json()
        assert changed["text_size"] == "xlarge" and changed["preferred_name"] is None

        assert client.patch("/api/profile", json={"text_size": "gigante"}).status_code == 422

        gone = client.delete("/api/profile").json()
        assert gone["has_consent"] is False and gone["text_size"] is None


def test_help_contact_chosen_by_the_person_is_used_in_an_emergency():
    with TestClient(app) as client:
        client.delete("/api/profile")
        new = {"name": "Rosa", "phone": "+351 910 000 009"}
        assert client.post("/api/profile/help-contact", json=new).status_code == 409
        client.patch("/api/profile", json={"consent": True})
        assert client.patch("/api/profile", json={"help_contact_id": 9999}).status_code == 404
        contact_id = client.post("/api/profile/help-contact", json=new).json()["help_contact_id"]

        help_me = {"message": "Socorro, caí", "history": []}
        assert client.post("/api/chat", json=help_me).json()["call_action"]["name"] == "Rosa"

        # Se a família apagar esse contacto, volta ao contacto de emergência dela.
        client.delete(f"/api/family/contacts/{contact_id}", headers=HEADERS)
        assert client.post("/api/chat", json=help_me).json()["call_action"]["name"] == "Ana Silva"
        client.delete("/api/profile")


def test_voice_style_and_name_reach_speech_and_reminders(monkeypatch):
    styles: list[str | None] = []
    monkeypatch.setattr(
        "app.main.synthesize_speech", lambda text, style=None: styles.append(style)
    )
    with TestClient(app) as client:
        client.delete("/api/profile")
        client.patch(
            "/api/profile",
            json={"consent": True, "voice_style": "slow_loud", "preferred_name": "Maria"},
        )
        log_id = client.post("/api/family/reminders/1/trigger", headers=HEADERS).json()["log_id"]
        assert client.get("/api/messages").json()["messages"][-1]["body"].startswith("Maria, está")

        reply = client.post(f"/api/reminder-logs/{log_id}/confirm").json()["reply"]
        assert "me disse às" in reply

        client.post("/api/speak", json={"text": "Olá", "voice_style": "normal"})
        assert styles == ["slow_loud", "normal"]
        client.delete("/api/profile")


def test_agent_cannot_create_medication_reminders():
    with SessionLocal() as db:
        blocked = execute_tool(
            db, "create_reminder", {"title": "Tomar o comprimido", "time_hhmm": "10:00"}
        )
        assert "error" in blocked
        allowed = execute_tool(db, "create_reminder", {"title": "Regar as plantas", "time_hhmm": "10:00"})
        assert "created" in allowed
