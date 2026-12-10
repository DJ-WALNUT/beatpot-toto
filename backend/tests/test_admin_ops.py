from datetime import datetime

from app.extensions import db
from app.models import Bet, Match
from app.services import betting
from app.services.betting import place_bet
from tests.conftest import auth_header, make_user
from tests.helpers import make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


def test_update_settings_api(client):
    admin = make_user("admin", admin=True)
    res = client.put("/api/admin/settings", headers=auth_header(admin), json={"blend_cap": 0.3, "min_stake": "200"})
    assert res.status_code == 200
    body = res.get_json()["settings"]
    assert body["blend_cap"] == 0.3 and body["min_stake"] == 200
    assert client.get("/api/admin/settings", headers=auth_header(admin)).get_json()["settings"]["min_stake"] == 200


def test_unknown_setting_400(client):
    admin = make_user("admin", admin=True)
    res = client.put("/api/admin/settings", headers=auth_header(admin), json={"nope": 1})
    assert res.status_code == 400 and res.get_json() == {"error": "unknown_setting"}
    bad = client.put("/api/admin/settings", headers=auth_header(admin), json={"min_stake": "abc"})
    assert bad.status_code == 400 and bad.get_json() == {"error": "invalid_value"}


def test_manual_close_freezes_odds(client):
    admin = make_user("admin", admin=True)
    u = make_user("alice")
    m = make_open_match(NOW)
    bet = place_bet(u, m.id, "team", "a", 1000, NOW)
    res = client.patch(f"/api/admin/matches/{m.id}", headers=auth_header(admin), json={"status": "closed"})
    assert res.status_code == 200
    db.session.refresh(bet)
    assert db.session.get(Match, m.id).status == "closed"
    # no ext pool -> uniform 1/3; ours a=1000, w = 1000/(1000+3000) = 0.25 -> 0.75/3 + 0.25 = 0.5 -> x2.0
    assert bet.odds == 2.0


def test_manual_open_only_from_scheduled(client):
    admin = make_user("admin", admin=True)
    m = make_open_match(NOW, status="scheduled")
    assert client.patch(f"/api/admin/matches/{m.id}", headers=auth_header(admin),
                        json={"status": "open"}).status_code == 200
    assert db.session.get(Match, m.id).status == "open"
    closed = make_open_match(NOW, number=5, status="closed")
    res = client.patch(f"/api/admin/matches/{closed.id}", headers=auth_header(admin), json={"status": "open"})
    assert res.status_code == 400 and res.get_json() == {"error": "invalid_transition"}


def test_manual_result_then_settle(client):
    admin = make_user("admin", admin=True)
    u = make_user("alice")
    m = make_open_match(NOW)
    place_bet(u, m.id, "battle:2", "b", 1000, NOW)
    h = auth_header(admin)
    client.patch(f"/api/admin/matches/{m.id}", headers=h, json={"status": "closed"})
    res = client.patch(f"/api/admin/matches/{m.id}", headers=h, json={
        "team_points_a": 5, "team_points_b": 8,
        "battles": [{"order": 1, "points_a": 2, "points_b": 0, "played": True},
                    {"order": 2, "points_a": 0, "points_b": 4, "played": True},
                    {"order": 3, "points_a": 3, "points_b": 4, "played": True}],
    })
    assert res.status_code == 200
    match = db.session.get(Match, m.id)
    assert match.result == "b" and [b.result for b in match.battles] == ["a", "b", "b"]
    settled = client.post(f"/api/admin/matches/{m.id}/settle", headers=h)
    assert settled.status_code == 200
    assert Bet.query.one().status == "won"
    assert client.post(f"/api/admin/matches/{m.id}/resettle", headers=h).status_code == 200
    assert Bet.query.one().status == "won"


def test_void_api(client):
    admin = make_user("admin", admin=True)
    u = make_user("alice")
    m = make_open_match(NOW)
    place_bet(u, m.id, "team", "a", 1000, NOW)
    assert client.post(f"/api/admin/matches/{m.id}/void", headers=auth_header(admin)).status_code == 200
    assert db.session.get(Match, m.id).status == "void"
    db.session.refresh(u)
    assert u.balance == 10000


def test_admin_matches_list(client):
    admin = make_user("admin", admin=True)
    u = make_user("alice")
    m = make_open_match(NOW)
    place_bet(u, m.id, "team", "a", 1000, NOW)
    rows = client.get("/api/admin/matches?game=sdvx", headers=auth_header(admin)).get_json()["matches"]
    assert rows[0]["bet_count"] == 1 and "ext_fetched_at" in rows[0]


def test_scrape_trigger_calls_sync(client, monkeypatch):
    from app.api import admin_api
    calls = []
    monkeypatch.setattr(admin_api, "sync_official", lambda now: calls.append(("official", now)) or {"matches": 0})
    monkeypatch.setattr(admin_api, "sync_private", lambda now: calls.append(("private", now)) or {"updated": 0})
    admin = make_user("admin", admin=True)
    assert client.post("/api/admin/scrape/official", headers=auth_header(admin)).get_json() == {"result": {"matches": 0}}
    assert client.post("/api/admin/scrape/private", headers=auth_header(admin)).status_code == 200
    assert client.post("/api/admin/scrape/nope", headers=auth_header(admin)).status_code == 404
    assert [c[0] for c in calls] == ["official", "private"]
    status = client.get("/api/admin/scrape-status", headers=auth_header(admin)).get_json()
    assert "statuses" in status
