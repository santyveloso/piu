from datetime import datetime, timedelta, timezone

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from .database import SessionLocal
from .models import Reminder, ReminderLog
from . import repository as repo

_scheduler: BackgroundScheduler | None = None


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def check_reminders_tick() -> None:
    """Trigger due daily reminders and raise alerts for unconfirmed overdue doses."""
    now_local = datetime.now()
    now_utc = datetime.now(timezone.utc)
    current_hhmm = now_local.strftime("%H:%M")
    start_of_today_utc = now_local.replace(
        hour=0, minute=0, second=0, microsecond=0
    ).astimezone(timezone.utc)

    with SessionLocal() as db:
        # 1. Trigger active reminders scheduled for the current HH:MM if not logged today.
        active = repo.list_reminders(db, active_only=True)
        for reminder in active:
            if reminder.time_hhmm != current_hhmm:
                continue
            already_logged = db.scalar(
                select(ReminderLog.id)
                .where(
                    ReminderLog.reminder_id == reminder.id,
                    ReminderLog.scheduled_for >= start_of_today_utc,
                )
                .limit(1)
            )
            if already_logged is None:
                repo.trigger_reminder_now(db, reminder.id)

        # 2. Check snoozed or pending logs that are past their grace period.
        open_logs = list(
            db.scalars(
                select(ReminderLog)
                .options(joinedload(ReminderLog.reminder))
                .where(ReminderLog.status.in_(["pending", "snoozed"]))
            ).all()
        )
        for log in open_logs:
            reminder: Reminder = log.reminder
            scheduled = _as_utc(log.scheduled_for) or now_utc
            snoozed_until = _as_utc(log.snoozed_until)

            # Re-activate snoozed reminder when its snooze time arrives.
            if log.status == "snoozed" and snoozed_until and snoozed_until <= now_utc:
                log.status = "pending"
                db.commit()

            deadline = (snoozed_until or scheduled) + timedelta(
                minutes=reminder.grace_minutes
            )
            if now_utc > deadline and not log.alert_sent:
                log.status = "missed"
                log.alert_sent = True
                db.commit()
                repo.create_alert(
                    db,
                    kind="missed_reminder",
                    message=(
                        f"Toma não confirmada: {reminder.title} ({reminder.time_hhmm}) "
                        f"após {reminder.grace_minutes} minutos."
                    ),
                )


def start_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        return
    scheduler = BackgroundScheduler()
    scheduler.add_job(check_reminders_tick, "interval", seconds=30, id="check_reminders")
    scheduler.start()
    _scheduler = scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
