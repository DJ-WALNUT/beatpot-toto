import threading
from datetime import datetime

import pytest

from app import create_app
from app.extensions import db
from app.models import Bet, LedgerEntry, User
from app.services.betting import BetError, cancel_bet, place_bet
from tests.conftest import make_user
from tests.helpers import make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


def _err(fn, *args):
    with pytest.raises(BetError) as exc:
        fn(*args)
    return exc.value.code


def test_place_bet_debits(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    db.session.refresh(u)
    assert u.balance == 9000
    assert bet.status == "pending"
    assert [(e.delta, e.reason, e.ref) for e in LedgerEntry.query.all()] == [(-1000, "bet", f"bet:{bet.id}")]


def test_bet_after_deadline_rejected(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "team", "a", 1000, m.closes_at) == "betting_closed"


def test_bet_on_closed_match_rejected(app):
    u = make_user("alice")
    m = make_open_match(NOW, status="closed")
    assert _err(place_bet, u, m.id, "team", "a", 1000, NOW) == "betting_closed"


def test_insufficient_funds(app):
    u = make_user("alice", balance=500)
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "team", "a", 1000, NOW) == "insufficient_funds"
    db.session.refresh(u)
    assert u.balance == 500 and Bet.query.count() == 0


def test_stake_out_of_range(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "team", "a", 50, NOW) == "stake_out_of_range"
    assert _err(place_bet, u, m.id, "team", "a", 6000, NOW) == "stake_out_of_range"


def test_invalid_exacta_selection(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "exacta", "a/b", 100, NOW) == "invalid_selection"
    assert place_bet(u, m.id, "exacta", "a/b/draw", 100, NOW).selection == "a/b/draw"


def test_invalid_battle_market(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "battle:4", "a", 100, NOW) == "invalid_market"
    assert _err(place_bet, u, m.id, "team", "x", 100, NOW) == "invalid_selection"


def test_match_not_found(app):
    u = make_user("alice")
    assert _err(place_bet, u, 999, "team", "a", 100, NOW) == "match_not_found"


def test_password_change_required_blocks(app):
    u = make_user("alice", must_change=True)
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "team", "a", 100, NOW) == "password_change_required"


def test_cancel_refunds(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    cancelled = cancel_bet(u, bet.id, NOW)
    db.session.refresh(u)
    assert cancelled.status == "cancelled" and u.balance == 10000


def test_cancel_after_close_rejected(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    assert _err(cancel_bet, u, bet.id, m.closes_at) == "not_cancellable"


def test_cancel_other_users_bet_rejected(app):
    u = make_user("alice")
    other = make_user("bob")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    assert _err(cancel_bet, other, bet.id, NOW) == "not_cancellable"


def test_concurrent_bets_no_overdraw(tmp_path):
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///" + str(tmp_path / "race.db"),
        "SCHEDULER_ENABLED": False,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes",
        "ADMIN_USERNAME": None,
    })
    with app.app_context():
        user_id = make_user("alice", balance=1500).id
        match_id = make_open_match(NOW).id

    barrier = threading.Barrier(2)
    outcomes = []

    def worker():
        with app.app_context():
            user = db.session.get(User, user_id)
            barrier.wait()
            try:
                place_bet(user, match_id, "team", "a", 1000, NOW)
                outcomes.append("ok")
            except BetError as exc:
                outcomes.append(exc.code)
            finally:
                db.session.remove()

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert sorted(outcomes) == ["insufficient_funds", "ok"]
    with app.app_context():
        assert db.session.get(User, user_id).balance == 500
        assert Bet.query.count() == 1
        db.engine.dispose()


def test_stake_must_follow_step(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    assert _err(place_bet, u, m.id, "team", "a", 150, NOW) == "stake_not_on_step"
    assert place_bet(u, m.id, "team", "a", 200, NOW).stake == 200


# --- changing the stake of a pending bet -----------------------------------

from app.services.betting import change_stake


def test_raise_stake_debits_difference(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    change_stake(u, bet.id, 1500, NOW)
    db.session.refresh(u)
    db.session.refresh(bet)
    assert (bet.stake, u.balance) == (1500, 8500)
    assert [(e.delta, e.reason) for e in LedgerEntry.query.order_by(LedgerEntry.id)] == [(-1000, "bet"), (-500, "bet")]


def test_lower_stake_refunds_difference(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    change_stake(u, bet.id, 300, NOW)
    db.session.refresh(u)
    assert (bet.stake, u.balance) == (300, 9700)


def test_change_stake_rules(app):
    u = make_user("alice", balance=1200)
    other = make_user("bob")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    assert _err(change_stake, u, bet.id, 1500, NOW) == "insufficient_funds"   # needs 500, has 200
    assert _err(change_stake, u, bet.id, 250, NOW) == "stake_not_on_step"
    assert _err(change_stake, u, bet.id, 50, NOW) == "stake_out_of_range"
    assert _err(change_stake, other, bet.id, 500, NOW) == "not_editable"
    assert _err(change_stake, u, bet.id, 500, m.closes_at) == "not_editable"
    db.session.refresh(u)
    assert u.balance == 200


def test_change_stake_api(client, monkeypatch):
    from app.services import betting as svc
    monkeypatch.setattr(svc, "utcnow", lambda: NOW)
    from tests.conftest import auth_header
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    res = client.patch(f"/api/bets/{bet.id}", headers=auth_header(u), json={"stake": 2000})
    assert res.status_code == 200
    assert res.get_json()["bet"]["stake"] == 2000 and res.get_json()["balance"] == 8000
    bad = client.patch(f"/api/bets/{bet.id}", headers=auth_header(u), json={"stake": "x"})
    assert bad.status_code == 400
