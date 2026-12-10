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
