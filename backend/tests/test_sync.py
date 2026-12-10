from datetime import datetime

import pytest
import requests

from app.extensions import db
from app.models import Match, ScheduleCache, ScrapeStatus, Standing
from app.services import sync
from tests.helpers import make_fake_fetch

NOW = datetime(2026, 12, 10, 0, 0)


@pytest.fixture
def fake_fetch(monkeypatch):
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch())


def _sdvx4():
    return Match.query.filter_by(game_type="sdvx", phase="regular", number=4).one()


def test_sync_creates_matches(app, fake_fetch):
    summary = sync.sync_official(NOW)
    assert "error" not in summary
    m = _sdvx4()
    assert m.status == "open"
    assert m.n_battles == 3
    assert m.closes_at == datetime(2026, 12, 16, 11, 0)
    assert m.battles[1].players_a == ["#. ZEBI", "INF."]
    assert m.team_a.name == "GAME PANIC"
    assert m.official_url.endswith("/game/regular/1216.html#tab2")
    assert Standing.query.count() == 3


def test_sync_records_results_on_past_match(app, fake_fetch):
    sync.sync_official(NOW)
    ddr3 = Match.query.filter_by(game_type="ddr", phase="regular", number=3).one()
    assert ddr3.status == "scheduled"  # never opened in this DB
    assert (ddr3.team_points_a, ddr3.team_points_b, ddr3.result) == (12, 9, "a")
    assert [b.result for b in ddr3.battles] == ["b", "a", "a"]
    assert all(b.played for b in ddr3.battles)


def test_sync_page_errors_are_recorded_not_fatal(app, fake_fetch):
    summary = sync.sync_official(NOW)
    status = db.session.get(ScrapeStatus, "official")
    assert status.last_success_at == NOW
    assert "1125.html" in status.last_error
    assert len(summary["page_errors"]) == 2


def test_sync_does_not_open_past_deadline(app, fake_fetch):
    sync.sync_official(datetime(2026, 12, 17))
    assert _sdvx4().status == "scheduled"


def test_sync_twice_idempotent(app, fake_fetch):
    sync.sync_official(NOW)
    count = Match.query.count()
    sync.sync_official(NOW)
    assert Match.query.count() == count
    assert _sdvx4().status == "open"


def test_sync_never_reopens_closed(app, fake_fetch):
    sync.sync_official(NOW)
    m = _sdvx4()
    m.status = "closed"
    db.session.commit()
    sync.sync_official(NOW)
    assert _sdvx4().status == "closed"


def test_sync_private_sets_pools(app, fake_fetch):
    sync.sync_official(NOW)
    sync.sync_private(NOW)
    m = _sdvx4()
    assert m.ext_pools["team"] == {"a": 900, "draw": 300, "b": 400}
    assert m.ext_fetched_at == NOW
    assert db.session.get(ScheduleCache, 1).rows


def test_sync_private_empty_keeps_pools(app, monkeypatch):
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch())
    sync.sync_official(NOW)
    sync.sync_private(NOW)
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch({"bpl-predict.vercel.app/": "<html></html>"}))
    sync.sync_private(datetime(2026, 12, 10, 1))
    m = _sdvx4()
    assert m.ext_pools["team"] == {"a": 900, "draw": 300, "b": 400}
    assert m.ext_fetched_at == NOW
    assert db.session.get(ScrapeStatus, "private").last_error == "empty_parse"


def test_sync_official_error_recorded(app, monkeypatch):
    monkeypatch.setattr(sync, "fetch_html",
                        make_fake_fetch({"season6/index.html": requests.ConnectionError("down")}))
    summary = sync.sync_official(NOW)
    assert "error" in summary
    status = db.session.get(ScrapeStatus, "official")
    assert "down" in status.last_error and status.last_success_at is None
    assert Match.query.count() == 0


def test_sync_does_not_hold_write_lock_during_fetch(tmp_path, monkeypatch):
    """Bets and the private sync must be able to write while official pages download (seen live: 'database is locked')."""
    import sqlite3

    from app import create_app

    db_path = tmp_path / "lock.db"
    app = create_app({
        "TESTING": True, "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}", "SCHEDULER_ENABLED": False,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes", "ADMIN_USERNAME": None,
    })
    blocked = []
    inner = make_fake_fetch()

    def probing_fetch(url):
        if "/game/regular/" in url or url.endswith("ranking/index.html"):
            conn = sqlite3.connect(db_path, timeout=0.05)
            try:
                conn.execute("BEGIN IMMEDIATE")
                conn.rollback()
            except sqlite3.OperationalError:
                blocked.append(url)
            finally:
                conn.close()
        return inner(url)

    monkeypatch.setattr(sync, "fetch_html", probing_fetch)
    with app.app_context():
        sync.sync_official(NOW)
        assert Match.query.count() > 0
        db.engine.dispose()
    assert blocked == []


def test_sync_private_stores_extras(app, fake_fetch):
    from app.models import PrivateCache
    sync.sync_official(NOW)
    sync.sync_private(NOW)
    outright = db.session.get(PrivateCache, "outright").data
    assert outright["ddr"]["first"]["current"]["stage"] == 2
    ranking = db.session.get(PrivateCache, "exacta_ranking").data
    assert ranking["ddr"]["number"] == 4 and ranking["ddr"]["ranking"][0]["odds"] == 3.1
    history = db.session.get(PrivateCache, "history").data
    assert history["ddr:regular:3"]["exacta"]["winning_odds"] == 13.43


def test_sync_private_empty_keeps_extras(app, monkeypatch):
    from app.models import PrivateCache
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch())
    sync.sync_official(NOW)
    sync.sync_private(NOW)
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch({
        "bpl-predict.vercel.app/": "<html></html>",
        "bpl-predict.vercel.app/history": requests.ConnectionError("down"),
    }))
    sync.sync_private(datetime(2026, 12, 10, 1))
    assert db.session.get(PrivateCache, "outright").data["ddr"]["first"] is not None
    assert "ddr:regular:3" in db.session.get(PrivateCache, "history").data


def test_history_failure_does_not_fail_private_sync(app, monkeypatch):
    from app.models import PrivateCache
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch({"bpl-predict.vercel.app/history": requests.ConnectionError("down")}))
    sync.sync_official(NOW)
    summary = sync.sync_private(NOW)
    assert "error" not in summary
    assert db.session.get(PrivateCache, "history") is None
    assert db.session.get(PrivateCache, "outright") is not None
