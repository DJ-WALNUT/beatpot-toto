from app import create_app, jobs
from app.extensions import db


def test_scheduler_registers_jobs(monkeypatch, tmp_path):
    monkeypatch.setattr(jobs, "sync_official", lambda now: {})
    monkeypatch.setattr(jobs, "sync_private", lambda now: {})
    monkeypatch.setattr(jobs, "tick", lambda now: None)
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///" + str(tmp_path / "jobs.db"),
        "SCHEDULER_ENABLED": True,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes",
        "ADMIN_USERNAME": None,
    })
    scheduler = app.extensions["scheduler"]
    try:
        assert {j.id for j in scheduler.get_jobs()} == {"official", "private", "tick"}
        # private pools can only attach to matches the official sync has created, so it starts later
        from datetime import datetime, timezone
        delay = scheduler.get_job("private").next_run_time - datetime.now(timezone.utc)
        assert 30 <= delay.total_seconds() <= 120
        # tick must be scheduled, not added paused (APScheduler treats next_run_time=None as paused)
        assert scheduler.get_job("tick").next_run_time is not None
        with app.app_context():
            from app.settings_store import update_settings
            update_settings({"private_interval_minutes": 5})
            jobs.reschedule_jobs(app)
        assert scheduler.get_job("private").trigger.interval.total_seconds() == 300
    finally:
        scheduler.shutdown(wait=False)
        with app.app_context():
            db.engine.dispose()
