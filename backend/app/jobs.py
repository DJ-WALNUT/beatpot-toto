"""In-process scheduler. gunicorn runs a single worker so these jobs never run twice."""
import logging

from apscheduler.schedulers.background import BackgroundScheduler
from flask import Flask

from .services.closing import tick
from .services.sync import sync_official, sync_private
from .settings_store import get_setting
from .timeutil import utcnow

log = logging.getLogger(__name__)


def _runner(app: Flask, fn):
    def run():
        with app.app_context():
            try:
                fn(utcnow())
            except Exception:
                log.exception("scheduled job %s failed", getattr(fn, "__name__", fn))
    return run


def _intervals(app: Flask) -> dict[str, int]:
    with app.app_context():
        return {
            "official": int(get_setting("official_interval_minutes")),
            "private": int(get_setting("private_interval_minutes")),
            "tick": 1,
        }


def start_scheduler(app: Flask) -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone="UTC")
    funcs = {"official": sync_official, "private": sync_private, "tick": tick}
    now = utcnow()
    for job_id, minutes in _intervals(app).items():
        scheduler.add_job(
            _runner(app, funcs[job_id]), "interval", minutes=minutes, id=job_id,
            max_instances=1, coalesce=True,
            next_run_time=None if job_id == "tick" else now,
        )
    scheduler.start()
    app.extensions["scheduler"] = scheduler
    return scheduler


def reschedule_jobs(app: Flask) -> None:
    scheduler = app.extensions.get("scheduler")
    if scheduler is None:
        return
    for job_id, minutes in _intervals(app).items():
        if job_id != "tick":
            scheduler.reschedule_job(job_id, trigger="interval", minutes=minutes)
