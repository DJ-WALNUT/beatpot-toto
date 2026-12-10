"""Regression tests for the final whole-branch review findings."""
import sqlite3
import threading
from datetime import datetime, timedelta

import pytest

from app import create_app
from app.extensions import db
from app.models import Bet, LedgerEntry, Match, User
from app.services import betting, sync
from app.services.betting import BetError, cancel_bet, place_bet
from app.services.closing import close_due_matches
from app.services.settlement import settle_match
from tests.conftest import auth_header, make_user, run_concurrently
from tests.helpers import make_fake_fetch, make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


# --- C1: concurrent cancels must refund once --------------------------------

def test_concurrent_cancel_refunds_once(file_app):
    with file_app.app_context():
        uid = make_user("alice").id
        mid = make_open_match(NOW).id
        bet_id = place_bet(db.session.get(User, uid), mid, "team", "a", 5000, NOW).id

    def cancel():
        return cancel_bet(db.session.get(User, uid), bet_id, NOW)

    for _ in range(5):  # retry the race a few times on a fresh bet each round
        results = run_concurrently(file_app, cancel)
        assert sum(isinstance(r, Bet) for r in results) == 1
        assert sum(isinstance(r, BetError) for r in results) == 1
        with file_app.app_context():
            assert db.session.get(User, uid).balance == 10000
            bet_id = place_bet(db.session.get(User, uid), mid, "team", "a", 5000, NOW).id


# --- C2: concurrent settlements must pay once --------------------------------

def test_concurrent_settle_pays_once(file_app):
    with file_app.app_context():
        u = make_user("alice")
        m = make_open_match(NOW)
        place_bet(u, m.id, "team", "a", 1000, NOW)
        close_due_matches(m.closes_at)
        m = db.session.get(Match, m.id)
        for b in m.battles:
            b.played, b.result = True, "a"
        m.result = "a"
        db.session.commit()
        uid, mid = u.id, m.id

    run_concurrently(file_app, lambda: settle_match(mid))
    with file_app.app_context():
        payouts = LedgerEntry.query.filter_by(user_id=uid, reason="payout").count()
        assert payouts == 1


# --- I1: a bet racing the close job must never end up without odds ------------

def test_bet_racing_close_gets_odds_or_is_rejected(file_app, monkeypatch):
    with file_app.app_context():
        uid = make_user("alice").id
        mid = make_open_match(NOW).id
        closes_at = db.session.get(Match, mid).closes_at

    real_settings = betting.get_all_settings
    closer = {}

    def close_in_other_thread():
        with file_app.app_context():
            close_due_matches(closes_at)
            db.session.remove()

    def settings_hook():
        if "thread" not in closer:  # the bet has passed its open/deadline check: run the close now
            closer["thread"] = threading.Thread(target=close_in_other_thread)
            closer["thread"].start()
            closer["thread"].join(timeout=1.0)
        return real_settings()

    monkeypatch.setattr(betting, "get_all_settings", settings_hook)
    with file_app.app_context():
        try:
            place_bet(db.session.get(User, uid), mid, "team", "a", 1000, closes_at - timedelta(milliseconds=5))
        except BetError as exc:
            assert exc.code == "betting_closed"
        closer["thread"].join()
        db.session.remove()
        for bet in Bet.query.all():
            assert bet.odds is not None


def test_settlement_falls_back_to_final_odds(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    close_due_matches(m.closes_at)
    db.session.add(Bet(user_id=u.id, match_id=m.id, market="team", selection="a", stake=1000,
                       status="pending", odds=None))
    m.final_odds = {**m.final_odds, "team": {"a": 2.0, "draw": 4.0, "b": 4.0}}
    for b in m.battles:
        b.played, b.result = True, "a"
    m.result = "a"
    db.session.commit()
    settle_match(m.id)
    assert Bet.query.one().payout == 2000


# --- I2: no write lock held during ANY network fetch ---------------------------

def _probe(db_path, url, blocked):
    conn = sqlite3.connect(db_path, timeout=0.05)
    try:
        conn.execute("BEGIN IMMEDIATE")
        conn.rollback()
    except sqlite3.OperationalError:
        blocked.append(url)
    finally:
        conn.close()


def test_no_write_lock_during_index_or_private_fetch(tmp_path, monkeypatch):
    db_path = tmp_path / "lock2.db"
    app = create_app({
        "TESTING": True, "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}", "SCHEDULER_ENABLED": False,
        "SECRET_KEY": "test-secret-key-that-is-at-least-32-bytes", "ADMIN_USERNAME": None,
    })
    blocked = []
    inner = make_fake_fetch()

    def probing_fetch(url):
        _probe(db_path, url, blocked)
        return inner(url)

    monkeypatch.setattr(sync, "fetch_html", probing_fetch)
    with app.app_context():
        sync.sync_official(NOW)
        sync.sync_private(NOW)
        sync.sync_official(NOW)
        sync.sync_private(NOW)
        db.engine.dispose()
    assert blocked == []


# --- I3: admin PATCH input validation -----------------------------------------

def test_admin_patch_rejects_string_points(client):
    admin = make_user("admin", admin=True)
    m = make_open_match(NOW, status="closed")
    res = client.patch(f"/api/admin/matches/{m.id}", headers=auth_header(admin),
                       json={"battles": [{"order": 1, "points_a": "10", "points_b": 9, "played": True}]})
    assert res.status_code == 400 and res.get_json() == {"error": "invalid_value"}


def test_admin_patch_rejects_played_without_points(client):
    admin = make_user("admin", admin=True)
    m = make_open_match(NOW, status="closed")
    res = client.patch(f"/api/admin/matches/{m.id}", headers=auth_header(admin),
                       json={"battles": [{"order": 1, "played": True}]})
    assert res.status_code == 400 and res.get_json() == {"error": "invalid_value"}


def test_admin_patch_rejects_non_dict_items(client):
    admin = make_user("admin", admin=True)
    m = make_open_match(NOW, status="closed")
    h = auth_header(admin)
    assert client.patch(f"/api/admin/matches/{m.id}", headers=h, json={"battles": [1]}).status_code == 400
    assert client.patch(f"/api/admin/matches/{m.id}", headers=h, json=[1, 2]).status_code == 400
    assert client.patch(f"/api/admin/matches/{m.id}", headers=h, json={"team_points_a": "5"}).status_code == 400


def test_settlement_treats_played_without_result_as_unplayed(app):
    u = make_user("alice")
    m = make_open_match(NOW)
    place_bet(u, m.id, "exacta", "a/a/a", 1000, NOW)
    close_due_matches(m.closes_at)
    for b in m.battles:
        b.played, b.result = True, "a"
    m.battles[2].result = None  # corrupt row: played but no result
    m.result = "a"
    db.session.commit()
    settle_match(m.id)  # must not raise
    assert Bet.query.one().status == "refunded"


# --- I4: auto-settle only with complete battle results --------------------------

def test_sync_does_not_auto_settle_partial_results(app, monkeypatch):
    from app.models import Battle, Team
    from tests.helpers import FIX

    partial = (FIX / "official_1209_result.html").read_text(encoding="utf-8")
    # blank the second song score of DDR battle 1 for both sides ("not parsed yet")
    partial = partial.replace("<li>1650</li><li>0</li>", "<li>1650</li><li>-</li>", 1)
    partial = partial.replace("<li>1662</li><li>2</li>", "<li>1662</li><li>-</li>", 1)
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch({"regular/1209.html": partial}))
    sh = Team(slug="silkhat", name="SILK HAT", css_class="team-sh")
    av = Team(slug="apina_vrames", name="APINA VRAMeS", css_class="team-av")
    db.session.add_all([sh, av])
    db.session.flush()
    m = Match(game_type="ddr", phase="regular", number=3, starts_at=datetime(2026, 12, 9, 11),
              closes_at=datetime(2026, 12, 9, 11), team_a_id=sh.id, team_b_id=av.id, status="closed",
              n_battles=3, ext_pools={}, final_odds={"battle:1": {"a": 2.0, "draw": 5.0, "b": 2.0}})
    for order in (1, 2, 3):
        m.battles.append(Battle(order=order, label=str(order)))
    db.session.add(m)
    u = make_user("alice", balance=9000)
    db.session.add(Bet(user_id=u.id, match=m, market="battle:1", selection="b", stake=1000,
                       status="pending", odds=2.0))
    db.session.commit()

    sync.sync_official(datetime(2026, 12, 10))
    assert db.session.get(Match, m.id).status == "closed"
    assert Bet.query.one().status == "pending"


# --- I5: refuse to boot with a weak/missing SECRET_KEY ----------------------------

def test_weak_secret_key_refused_outside_testing():
    with pytest.raises(RuntimeError):
        create_app({"TESTING": False, "SECRET_KEY": "short", "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
                    "SCHEDULER_ENABLED": False})


# --- promoted minor: password reset revokes existing tokens ------------------------

def test_password_reset_revokes_old_tokens(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob")
    old = auth_header(bob)
    client.patch(f"/api/admin/users/{bob.id}", headers=auth_header(admin), json={"reset_password": "temp9"})
    assert client.get("/api/me", headers=old).status_code == 401


def test_password_change_revokes_old_tokens(client):
    bob = make_user("bob")
    old = auth_header(bob)
    res = client.post("/api/auth/change-password", headers=old,
                      json={"current_password": "pw1234", "new_password": "newpw"})
    assert res.status_code == 200
    assert client.get("/api/me", headers=old).status_code == 401
    assert client.get("/api/me", headers={"Authorization": f"Bearer {res.get_json()['token']}"}).status_code == 200


# --- promoted minor: exacta settlement limited to the frozen n_battles ---------------

def test_exacta_ignores_battles_beyond_n(app):
    from app.models import Battle

    u = make_user("alice")
    m = make_open_match(NOW)
    place_bet(u, m.id, "exacta", "a/a/a", 1000, NOW)
    close_due_matches(m.closes_at)
    for b in m.battles:
        b.played, b.result = True, "a"
    m.battles.append(Battle(order=4, label="4th"))  # added after n_battles was frozen, never played
    m.result = "a"
    db.session.commit()
    settle_match(m.id)
    assert Bet.query.one().status == "won"
