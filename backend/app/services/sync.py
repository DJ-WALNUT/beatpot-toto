"""Scrape both sources into the DB. Both entry points never raise; failures land in ScrapeStatus."""
import logging
from dataclasses import asdict
from datetime import datetime, timedelta
from urllib.parse import urljoin

from ..extensions import db
from ..locking import money_lock
from ..models import Battle, Match, Player, PrivateCache, ScheduleCache, ScrapeStatus, Standing, Team
from ..scrapers.fetch import fetch_html
from ..scrapers.official import (
    OfficialMatch,
    Roster,
    battle_result,
    parse_match_page,
    parse_roster,
    parse_schedule,
    parse_standings,
)
from ..scrapers.private import parse_private_history, parse_private_index
from ..settings_store import get_setting
from .refill import refill_round

log = logging.getLogger(__name__)

TAB_INDEX = {"ddr": 1, "sdvx": 2, "iidx": 3}
LABELS = {1: "1st", 2: "2nd", 3: "3rd"}
FINAL_STATUSES = {"settled", "void"}


def _status(source: str) -> ScrapeStatus:
    row = db.session.get(ScrapeStatus, source)
    if row is None:
        row = ScrapeStatus(source=source)
        db.session.add(row)
    return row


def _label(order: int) -> str:
    return LABELS.get(order, f"{order}th")


def _upsert_roster(roster: Roster) -> dict[str, Team]:
    teams = {t.slug: t for t in Team.query.all()}
    for info in roster.teams.values():
        team = teams.get(info.slug)
        if team is None:
            team = Team(slug=info.slug, name=info.name, css_class=info.css_class)
            db.session.add(team)
            teams[info.slug] = team
        else:
            team.name, team.css_class = info.name, info.css_class
    db.session.flush()
    existing = {(p.game_type, p.team_id, p.number): p for p in Player.query.all()}
    for (game_type, slug, number), name in roster.players.items():
        team = teams.get(slug)
        if team is None:
            continue
        player = existing.get((game_type, team.id, number))
        if player is None:
            db.session.add(Player(game_type=game_type, team_id=team.id, number=number, name=name))
        else:
            player.name = name
    db.session.flush()
    return teams


def _entry_is_final(phase: str, number: int) -> bool:
    """A page needs no refetch once all its matches are settled/void, or have results without ever opening."""
    matches = Match.query.filter_by(phase=phase, number=number).all()
    if len(matches) < 3:
        return False
    return all(m.status in FINAL_STATUSES or (m.status == "scheduled" and m.result is not None) for m in matches)


def _apply_official_match(om: OfficialMatch, teams: dict[str, Team], url: str, now: datetime) -> Match | None:
    team_a, team_b = teams.get(om.team_a_slug), teams.get(om.team_b_slug)
    if team_a is None or team_b is None:
        return None
    offset = timedelta(minutes=int(get_setting("close_offset_minutes")))
    match = Match.query.filter_by(game_type=om.game_type, phase=om.phase, number=om.number).first()
    if match is None:
        match = Match(game_type=om.game_type, phase=om.phase, number=om.number,
                      team_a_id=team_a.id, team_b_id=team_b.id, status="scheduled", ext_pools={})
        db.session.add(match)
    if match.status in ("scheduled", "open"):
        match.starts_at = om.starts_at_utc
        match.closes_at = om.starts_at_utc - offset
        match.team_a_id, match.team_b_id = team_a.id, team_b.id
    match.official_url = f"{url}#tab{TAB_INDEX[om.game_type]}"

    by_order = {b.order: b for b in match.battles}
    lineup_editable = match.status in ("scheduled", "open")
    for ob in om.battles:
        battle = by_order.get(ob.order)
        if battle is None:
            if not lineup_editable:
                continue
            battle = Battle(order=ob.order, label=_label(ob.order))
            match.battles.append(battle)
        if lineup_editable:
            battle.kind, battle.genre = ob.kind, ob.genre
            battle.players_a, battle.players_b = ob.players_a, ob.players_b
        result = battle_result(ob.points_a, ob.points_b)
        if result is not None and match.status not in FINAL_STATUSES:
            battle.points_a, battle.points_b, battle.result, battle.played = ob.points_a, ob.points_b, result, True

    team_result = battle_result(om.team_points_a, om.team_points_b)
    if team_result is not None and match.status not in FINAL_STATUSES:
        match.team_points_a, match.team_points_b, match.result = om.team_points_a, om.team_points_b, team_result

    db.session.flush()
    has_lineup = bool(om.battles) and all(b.players_a and b.players_b for b in om.battles)
    if match.status == "scheduled" and has_lineup and match.result is None and now < match.closes_at:
        match.status = "open"
        match.n_battles = len(om.battles)
        db.session.flush()
        refill_round(f"{match.phase}:{match.number}", now)
    return match


def _settle_if_ready(match: Match, now: datetime) -> None:
    """Auto-settle only with complete results; partial results stay 'closed' for the admin (review I4)."""
    from .closing import close_due_matches  # lazy: closing imports this module
    from .settlement import results_complete, settle_match

    if match.result is None:
        return
    if match.status == "open" and now >= match.closes_at:
        close_due_matches(now)
    if match.status == "closed" and results_complete(match):
        settle_match(match.id)


def _fetch(url: str) -> str:
    """Network fetch with no write transaction open, so bets and other syncs are never blocked."""
    db.session.commit()
    return fetch_html(url)


def _record(source: str, now: datetime, *, success: bool, error: str | None) -> None:
    with money_lock:
        status = _status(source)
        status.last_run_at = now
        if success:
            status.last_success_at = now
        status.last_error = error
        db.session.commit()


def sync_official(now: datetime) -> dict:
    base = str(get_setting("season_base_url"))
    season_year = int(get_setting("season_start_year"))
    try:
        index_html = _fetch(urljoin(base, "index.html"))
        roster = parse_roster(index_html)
        with money_lock:
            teams = _upsert_roster(roster)
            db.session.commit()

        try:
            rows_by_game = parse_standings(_fetch(urljoin(base, "ranking/index.html")))
            with money_lock:
                for game_type, rows in rows_by_game.items():
                    standing = db.session.get(Standing, game_type) or Standing(game_type=game_type)
                    standing.rows, standing.fetched_at = [asdict(r) for r in rows], now
                    db.session.add(standing)
                db.session.commit()
        except Exception as exc:  # standings are display-only; keep syncing matches
            db.session.rollback()
            log.warning("standings fetch failed: %s", exc)

        page_errors, synced = [], 0
        for entry in parse_schedule(index_html):
            if _entry_is_final(entry.phase, entry.number):
                continue
            url = urljoin(base, entry.path)
            try:
                official_matches = parse_match_page(_fetch(url), roster, season_year)
            except Exception as exc:
                log.warning("match page failed %s: %s", entry.path, exc)
                page_errors.append(entry.path)
                continue
            with money_lock:
                for om in official_matches:
                    match = _apply_official_match(om, teams, url, now)
                    if match is not None:
                        synced += 1
                        _settle_if_ready(match, now)
                db.session.commit()
    except Exception as exc:
        db.session.rollback()
        log.exception("official sync failed")
        error = f"{type(exc).__name__}: {exc}"
        _record("official", now, success=False, error=error)
        return {"error": error}

    _record("official", now, success=True, error=f"pages: {', '.join(page_errors)}" if page_errors else None)
    return {"matches": synced, "page_errors": page_errors}


def sync_private(now: datetime, with_history: bool = True) -> dict:
    url = str(get_setting("private_base_url"))
    try:
        data = parse_private_index(_fetch(url))
    except Exception as exc:
        db.session.rollback()
        error = f"{type(exc).__name__}: {exc}"
        _record("private", now, success=False, error=error)
        return {"error": error}
    if not data.matches:
        _record("private", now, success=False, error="empty_parse")
        return {"error": "empty_parse"}

    updated = 0
    with money_lock:
        for game_type, pm in data.matches.items():
            match = Match.query.filter_by(game_type=game_type, phase=pm.phase, number=pm.number).first()
            if match is None:
                continue
            db.session.refresh(match)
            if match.status != "open":
                continue
            match.ext_pools = pm.pools
            match.ext_fetched_at = now
            updated += 1
        cache = db.session.get(ScheduleCache, 1) or ScheduleCache(id=1)
        cache.rows, cache.fetched_at = data.schedule, now
        db.session.add(cache)
        outright = {g: m for g, m in data.outright.items() if m.get("first") or m.get("top4")}
        if outright:
            _merge_cache("outright", outright, now)
        ranking = {
            game: {"phase": data.matches[game].phase, "number": data.matches[game].number, "ranking": rows}
            for game, rows in data.exacta_ranking.items() if rows and game in data.matches
        }
        if ranking:
            _merge_cache("exacta_ranking", ranking, now)
        db.session.commit()

    if not with_history:  # the pre-close tick only needs fresh pools; skip the slower history page
        _record("private", now, success=True, error=None)
        return {"updated": updated}

    # crowd stats of finished matches: display only, so a failure here never fails the sync
    try:
        history = parse_private_history(_fetch(url.rstrip("/") + "/history"))
    except Exception as exc:
        db.session.rollback()
        log.warning("bpl-predict history fetch failed: %s", exc)
        history = {}
    if history:
        with money_lock:
            _store_cache("history", history, now)
            db.session.commit()

    _record("private", now, success=True, error=None)
    return {"updated": updated}


def _merge_cache(key: str, per_game: dict, now: datetime) -> None:
    """Update only the games this parse produced; a game missing for one sync keeps its last good entry."""
    row = db.session.get(PrivateCache, key)
    merged = {**(row.data if row else {}), **per_game}
    _store_cache(key, merged, now)


def _store_cache(key: str, data, now: datetime) -> None:
    row = db.session.get(PrivateCache, key) or PrivateCache(key=key)
    row.data, row.fetched_at = data, now
    db.session.add(row)
