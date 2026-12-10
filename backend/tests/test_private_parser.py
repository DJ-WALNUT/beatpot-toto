from datetime import datetime
from pathlib import Path

import pytest

from app.scrapers.private import decode_rsc, parse_private_index

FIX = Path(__file__).parent / "fixtures"


@pytest.fixture(scope="module")
def data():
    return parse_private_index((FIX / "private_index.html").read_text(encoding="utf-8"))


def test_private_sdvx(data):
    m = data.matches["sdvx"]
    assert (m.phase, m.number) == ("regular", 4)
    assert m.pools["team"] == {"a": 900, "draw": 300, "b": 400}
    assert m.pools["battle:1"] == {"a": 100, "draw": 100, "b": 200}
    assert m.pools["exacta"]["b/draw/a"] == 750
    assert m.closes_at_utc == datetime(2026, 12, 16, 11, 0)


def test_private_ddr_battle1(data):
    assert data.matches["ddr"].pools["battle:1"] == {"a": 100, "draw": 100, "b": 300}


def test_private_all_games(data):
    assert set(data.matches) == {"ddr", "sdvx", "iidx"}


def test_private_schedule_nonempty(data):
    assert len(data.schedule) > 0
    assert data.schedule[0]["teamA"]["name"]


def test_decode_rsc_contains_games():
    txt = decode_rsc((FIX / "private_index.html").read_text(encoding="utf-8"))
    assert '"games":{' in txt


def test_private_garbage_returns_empty():
    result = parse_private_index("<html></html>")
    assert result.matches == {} and result.schedule == []


# --- extras: standings predictions, exacta ranking, history stats ---------

from app.scrapers.private import parse_private_history, team_directory


def test_outright_first_resolves_team_names(data):
    first = data.outright["ddr"]["first"]
    assert (first["current"]["stage"], first["current"]["weight"]) == (2, 1.3)
    taito = next(o for o in first["current"]["options"] if o["teams"][0]["name"] == "TAITO STATION Tradz")
    assert taito["odds"] == 2.85
    assert [s["stage"] for s in first["stages"]] == [1, 2, 3, 4]


def test_outright_top4_has_four_teams(data):
    top4 = data.outright["ddr"]["top4"]
    assert top4["current"]["max_choices"] == 3
    assert all(len(o["teams"]) == 4 for o in top4["current"]["options"])


def test_exacta_ranking(data):
    assert data.exacta_ranking["ddr"][0] == {"picks": ["b", "b", "a"], "odds": 3.1}


def test_history_stats():
    stats = parse_private_history((FIX / "private_history.html").read_text(encoding="utf-8"))
    ddr3 = stats["ddr:regular:3"]
    assert (ddr3["battles"][0]["total_votes"], ddr3["battles"][0]["correct"]) == (22, 4)
    assert ddr3["exacta"]["winning_odds"] == 13.43
    assert len(ddr3["exacta"]["combos"]) <= 5
    assert ddr3["team"]["result"] == "a"


def test_extras_garbage_is_empty():
    assert parse_private_index("<html></html>").outright == {}
    assert parse_private_history("<html></html>") == {}


def test_unknown_team_id_falls_back_to_short_id():
    directory = team_directory('{"id":"aaaaaaaa-1111","name":"KNOWN","color":"#123456"}')
    assert directory["aaaaaaaa-1111"]["name"] == "KNOWN"
    from app.scrapers.private import resolve_team
    assert resolve_team(directory, "zzzzzzzz-9999")["name"] == "zzzzzzzz"
