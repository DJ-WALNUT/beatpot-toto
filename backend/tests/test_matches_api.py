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
    assert client.get("/api/config", headers=auth_header(u)).get_json() == {"min_stake": 100, "max_stake": 5000, "stake_step": 100, "close_offset_minutes": 0}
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


def _store(key, data):
    from app.extensions import db
    from app.models import PrivateCache
    db.session.add(PrivateCache(key=key, data=data, fetched_at=NOW))
    db.session.commit()


def _market(options):
    return {"stages": [{"stage": 1, "weight": 1.5, "match_number": 1, "state": "past", "closes_at": None},
                       {"stage": 2, "weight": 1.3, "match_number": 5, "state": "open", "closes_at": "2026-12-23T11:00:00+00:00"}],
            "current": {"stage": 2, "weight": 1.3, "closes_at": "2026-12-23T11:00:00+00:00", "max_choices": 1,
                        "max_stake": 300, "options": options}}


def test_predictions_shape_and_sorting(client):
    u = make_user("alice")
    t = lambda name: {"id": name, "name": name, "color": "#123456"}
    _store("outright", {"sdvx": {
        "first": _market([{"key": "x", "teams": [t("X")], "odds": 9.0, "pool": 100},
                          {"key": "y", "teams": [t("Y")], "odds": 2.0, "pool": 300}]),
        "top4": _market([{"key": f"k{i}", "teams": [t("A"), t("B"), t("C"), t("D")], "odds": 10.0 + i, "pool": 1} for i in range(14)]),
    }})
    body = client.get("/api/predictions?game=sdvx", headers=auth_header(u)).get_json()
    opts = body["first"]["current"]["options"]
    assert [o["key"] for o in opts] == ["y", "x"]
    assert opts[0]["share"] == 0.75
    assert len(body["top4"]["current"]["options"]) == 10
    assert body["fetched_at"].endswith("Z")


def test_predictions_empty(client):
    u = make_user("alice")
    assert client.get("/api/predictions?game=sdvx", headers=auth_header(u)).get_json() == {"first": None, "top4": None, "fetched_at": None}


def test_match_detail_external(client):
    u = make_user("alice")
    m = make_open_match(NOW)
    _store("exacta_ranking", {"sdvx": {"phase": "regular", "number": 4, "ranking": [{"picks": ["a", "b", "a"], "odds": 5.4}]}})
    _store("history", {"sdvx:regular:4": {"team": {"odds": 2.0, "result": "a", "total_votes": 10, "correct": 4},
                                          "battles": [], "exacta": {"winning_odds": None, "total_votes": 0, "correct": 0, "combos": []}}})
    ext = client.get(f"/api/matches/{m.id}", headers=auth_header(u)).get_json()["external"]
    assert ext["exacta_ranking"][0]["odds"] == 5.4
    assert ext["stats"]["team"]["correct"] == 4


def test_match_detail_external_absent(client):
    u = make_user("alice")
    m = make_open_match(NOW, number=7)
    _store("exacta_ranking", {"sdvx": {"phase": "regular", "number": 4, "ranking": [{"picks": ["a"], "odds": 1.5}]}})
    ext = client.get(f"/api/matches/{m.id}", headers=auth_header(u)).get_json()["external"]
    assert ext == {"exacta_ranking": None, "stats": None}
