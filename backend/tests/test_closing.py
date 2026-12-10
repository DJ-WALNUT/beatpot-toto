from datetime import datetime, timedelta

import pytest

from app.extensions import db
from app.services import closing
from app.services.betting import BetError, current_odds_for_match, place_bet
from app.services.closing import close_due_matches, tick
from tests.conftest import make_user
from tests.helpers import make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


def test_close_freezes_odds(app):
    u = make_user("alice")
    m = make_open_match(NOW, ext_pools={"team": {"a": 20, "draw": 20, "b": 60}})
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    shown = current_odds_for_match(m)["team"]["a"]
    assert close_due_matches(m.closes_at) == 1
    db.session.refresh(m)
    db.session.refresh(bet)
    assert m.status == "closed"
    assert bet.odds == shown
    assert m.final_odds["team"]["a"] == shown
    with pytest.raises(BetError):
        place_bet(u, m.id, "team", "a", 1000, NOW)


def test_close_ignores_future_matches(app):
    m = make_open_match(NOW)
    assert close_due_matches(NOW) == 0
    db.session.refresh(m)
    assert m.status == "open"


def test_tick_refreshes_private_before_close(app, monkeypatch):
    calls = []
    monkeypatch.setattr(closing, "sync_private", lambda now, **kw: calls.append(now) or {})
    m = make_open_match(NOW)
    tick(m.closes_at - timedelta(minutes=1))
    assert len(calls) == 1
    db.session.refresh(m)
    assert m.status == "open"


def test_tick_skips_private_when_fresh(app, monkeypatch):
    calls = []
    monkeypatch.setattr(closing, "sync_private", lambda now, **kw: calls.append(now) or {})
    m = make_open_match(NOW)
    m.ext_fetched_at = m.closes_at - timedelta(seconds=90)
    db.session.commit()
    tick(m.closes_at - timedelta(seconds=60))
    assert calls == []
