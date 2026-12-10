from datetime import datetime
from pathlib import Path

import pytest

from app.scrapers.official import (
    battle_result,
    parse_match_page,
    parse_roster,
    parse_schedule,
    parse_standings,
)

FIX = Path(__file__).parent / "fixtures"


def _read(name):
    return (FIX / name).read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def roster():
    return parse_roster(_read("official_index.html"))


def test_roster(roster):
    assert roster.players[("ddr", "silkhat", 3)] == "A.N.C.B."
    assert roster.players[("sdvx", "game_panic", 4)] == "RAY"
    assert roster.players[("iidx", "apina_vrames", 1)] == "UCCHIE"
    assert roster.teams["apina_vrames"].name == "APINA VRAMeS"
    assert roster.teams["silkhat"].css_class == "team-sh"


def test_schedule():
    entries = parse_schedule(_read("official_index.html"))
    keys = {(e.phase, e.number, e.path) for e in entries}
    assert ("regular", 4, "/game/bpl/season6/game/regular/1216.html") in keys
    assert {e.number for e in entries if e.phase == "regular"} == {1, 2, 3, 4}
    assert len(entries) == len(keys)


def test_match_result_ddr(roster):
    matches = parse_match_page(_read("official_1209_result.html"), roster, 2026)
    assert {m.game_type for m in matches} == {"ddr", "sdvx", "iidx"}
    ddr = next(m for m in matches if m.game_type == "ddr")
    assert (ddr.phase, ddr.number) == ("regular", 3)
    assert ddr.starts_at_utc == datetime(2026, 12, 9, 11, 0)
    assert (ddr.team_a_slug, ddr.team_b_slug) == ("silkhat", "apina_vrames")
    assert (ddr.team_points_a, ddr.team_points_b) == (12, 9)
    assert len(ddr.battles) == 3
    b1 = ddr.battles[0]
    assert b1.players_a == ["A.N.C.B."] and b1.players_b == ["YO4-YEAH"]
    assert (b1.points_a, b1.points_b) == (0, 4)
    assert battle_result(b1.points_a, b1.points_b) == "b"
    b3 = ddr.battles[2]
    assert b3.kind == "tag"
    assert b3.players_a == ["TRICAL-Y", "GINXYASU"]
    assert battle_result(b3.points_a, b3.points_b) == "a"


def test_match_before_sdvx(roster):
    matches = parse_match_page(_read("official_1216_before.html"), roster, 2026)
    sdvx = next(m for m in matches if m.game_type == "sdvx")
    assert sdvx.number == 4
    assert (sdvx.team_a_slug, sdvx.team_b_slug) == ("game_panic", "round1")
    assert sdvx.team_points_a is None and sdvx.team_points_b is None
    b1, b2 = sdvx.battles[0], sdvx.battles[1]
    assert b1.kind == "megamix"
    assert b1.players_a == ["RAY"] and b1.players_b == ["XD*POTE."]
    assert b1.points_a is None
    assert b2.kind == "tag"
    assert b2.players_a == ["#. ZEBI", "INF."] and b2.players_b == ["BOLL", "REIK"]


def test_battle_result_values():
    assert battle_result(3, 3) == "draw"
    assert battle_result(None, 2) is None


def test_standings_iidx():
    standings = parse_standings(_read("official_ranking.html"))
    rows = standings["iidx"]
    assert len(rows) == 7
    assert (rows[0].rank, rows[0].team_slug, rows[0].pt) == (1, "silkhat", 17)
    assert set(standings) == {"ddr", "sdvx", "iidx"}
