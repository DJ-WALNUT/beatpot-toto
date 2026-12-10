"""Regressions for the BPL Predict extras review."""
from datetime import datetime
from pathlib import Path

import pytest

from app.extensions import db
from app.models import PrivateCache
from app.scrapers.private import parse_private_index
from app.services import sync
from tests.conftest import auth_header, make_user
from tests.helpers import make_fake_fetch, make_open_match

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 10, 0, 0)


def _index_html():
    return (FIX / "private_index.html").read_text(encoding="utf-8")


def esc(fragment: str) -> str:
    """The RSC payload sits inside a JS string literal, so its quotes are backslash-escaped."""
    return fragment.replace('"', '\\"')


def _replace(html: str, old: str, new: str) -> str:
    assert esc(old) in html, old
    return html.replace(esc(old), esc(new), 1)


def test_broken_outright_shape_keeps_core_match_data():
    # a shape change in display-only data (here: voting turning into a string) must not blank the pools feed
    html = _replace(_index_html(), '"voting":{"matchupId"', '"voting":"changed","votingOld":{"matchupId"')
    data = parse_private_index(html)
    assert set(data.matches) == {"ddr", "sdvx", "iidx"}
    assert data.matches["sdvx"].pools["team"] == {"a": 900, "draw": 300, "b": 400}


def test_market_with_list_odds_is_skipped_not_fatal():
    from app.scrapers.private import _market
    assert _market({"current": {"odds": [1, 2], "pool": [3]}, "stages": []}, {})["current"]["options"] == []


def test_tick_private_sync_skips_history(app, monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch(calls=calls))
    sync.sync_official(NOW)
    calls.clear()
    sync.sync_private(NOW, with_history=False)
    assert not any(u.endswith("/history") for u in calls)
    assert db.session.get(PrivateCache, "history") is None


def test_tick_uses_private_sync_without_history(app, monkeypatch):
    from app.services import closing
    seen = {}
    monkeypatch.setattr(closing, "sync_private", lambda now, **kw: seen.update(kw) or {})
    m = make_open_match(datetime(2026, 12, 10, 12))
    closing.tick(m.closes_at)
    assert seen == {"with_history": False}


def test_partial_outright_merges_per_game(app, monkeypatch):
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch())
    sync.sync_official(NOW)
    sync.sync_private(NOW)
    # next sync: the ddr markets vanish for a moment
    broken = _replace(_index_html(), '"regular_first":{"type":"regular_first","gameType":"ddr"', '"regular_firstX":{"type":"x","gameType":"ddr"')
    broken = _replace(broken, '"regular_top4":{"type":"regular_top4","gameType":"ddr"', '"regular_top4X":{"type":"x","gameType":"ddr"')
    monkeypatch.setattr(sync, "fetch_html", make_fake_fetch({"bpl-predict.vercel.app/": broken}))
    sync.sync_private(datetime(2026, 12, 10, 1))
    outright = db.session.get(PrivateCache, "outright").data
    assert outright["ddr"]["first"] is not None  # kept from the earlier good parse
    assert outright["sdvx"]["first"] is not None


def test_exacta_ranking_hidden_when_match_not_open(client):
    u = make_user("alice")
    m = make_open_match(NOW, status="closed")
    db.session.add(PrivateCache(key="exacta_ranking", data={"sdvx": {"phase": "regular", "number": 4, "ranking": [{"picks": ["a"], "odds": 1.5}]}}, fetched_at=NOW))
    db.session.commit()
    ext = client.get(f"/api/matches/{m.id}", headers=auth_header(u)).get_json()["external"]
    assert ext["exacta_ranking"] is None


def test_public_config_includes_close_offset(client):
    u = make_user("alice")
    assert client.get("/api/config", headers=auth_header(u)).get_json()["close_offset_minutes"] == 0
