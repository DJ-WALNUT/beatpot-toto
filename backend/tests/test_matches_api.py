from datetime import datetime

from app.services import betting
from tests.conftest import auth_header, make_user
from tests.helpers import make_open_match

NOW = datetime(2026, 12, 10, 12, 0)


def test_matches_list_filter_by_game(client):
    u = make_user("alice")
    make_open_match(NOW, game_type="sdvx")
    make_open_match(NOW, game_type="ddr")
    res = client.get("/api/matches?game=sdvx", headers=auth_header(u))
    assert res.status_code == 200
    matches = res.get_json()["matches"]
    assert [m["game_type"] for m in matches] == ["sdvx"]
    assert matches[0]["team_a"] == {"slug": "gp", "name": "GAME PANIC"}
    assert matches[0]["closes_at"].endswith("Z")


def test_match_detail_odds_shape(client):
    u = make_user("alice")
    m = make_open_match(NOW, ext_pools={"team": {"a": 1, "draw": 1, "b": 2}})
    res = client.get(f"/api/matches/{m.id}", headers=auth_header(u))
    body = res.get_json()
    assert set(body["odds"]) == {"team", "battle:1", "battle:2", "battle:3", "exacta"}
    assert len(body["odds"]["exacta"]) == 27
    assert body["odds"]["team"] == {"a": 4.0, "draw": 4.0, "b": 2.0}
    assert len(body["match"]["battles"]) == 3
    assert body["my_bets"] == []


def test_post_and_delete_bet_api(client, monkeypatch):
    monkeypatch.setattr(betting, "utcnow", lambda: NOW)
    u = make_user("alice")
    m = make_open_match(NOW)
    res = client.post("/api/bets", headers=auth_header(u),
                      json={"match_id": m.id, "market": "battle:2", "selection": "b", "stake": 500})
    assert res.status_code == 201
    body = res.get_json()
    assert body["balance"] == 9500 and body["bet"]["market"] == "battle:2"
    bad = client.post("/api/bets", headers=auth_header(u),
                      json={"match_id": m.id, "market": "team", "selection": "a", "stake": 1})
    assert bad.status_code == 400 and bad.get_json() == {"error": "stake_out_of_range"}
    mine = client.get("/api/bets/me", headers=auth_header(u)).get_json()["bets"]
    assert len(mine) == 1 and mine[0]["match"]["id"] == m.id
    deleted = client.delete(f"/api/bets/{body['bet']['id']}", headers=auth_header(u))
    assert deleted.get_json()["balance"] == 10000


def test_schedule_and_standings_empty(client):
    u = make_user("alice")
    assert client.get("/api/schedule", headers=auth_header(u)).get_json() == {"rows": [], "fetched_at": None}
    assert client.get("/api/standings?game=sdvx", headers=auth_header(u)).get_json() == {"rows": [], "fetched_at": None}


def test_public_config(client):
    from app.settings_store import update_settings
    u = make_user("alice")
    assert client.get("/api/config").status_code == 401
    assert client.get("/api/config", headers=auth_header(u)).get_json() == {"min_stake": 100, "max_stake": 5000, "stake_step": 100}
    update_settings({"min_stake": 200})
    assert client.get("/api/config", headers=auth_header(u)).get_json()["min_stake"] == 200


def test_my_bets_include_battles(client, monkeypatch):
    from app.services import betting as betting_service
    monkeypatch.setattr(betting_service, "utcnow", lambda: NOW)
    u = make_user("alice")
    m = make_open_match(NOW)
    client.post("/api/bets", headers=auth_header(u), json={"match_id": m.id, "market": "battle:1", "selection": "a", "stake": 500})
    mine = client.get("/api/bets/me", headers=auth_header(u)).get_json()["bets"]
    assert mine[0]["match"]["battles"][0]["players_a"] == ["A1"]


def test_public_config_includes_step(client):
    u = make_user("alice")
    assert client.get("/api/config", headers=auth_header(u)).get_json()["stake_step"] == 100
