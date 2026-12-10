from flask import Blueprint, g, jsonify, request

from ..auth import error, login_required
from ..extensions import db
from ..models import Bet, Match, PrivateCache, ScheduleCache, Standing
from ..services.betting import current_odds_for_match
from ..settings_store import get_setting
from ..timeutil import iso_z
from .serializers import bet_dict, match_detail, match_summary

bp = Blueprint("matches_api", __name__, url_prefix="/api")


@bp.get("/matches")
@login_required
def list_matches():
    query = Match.query
    if request.args.get("game"):
        query = query.filter_by(game_type=request.args["game"])
    return jsonify({"matches": [match_summary(m) for m in query.order_by(Match.starts_at, Match.id).all()]})


@bp.get("/matches/<int:match_id>")
@login_required
def get_match(match_id: int):
    match = db.session.get(Match, match_id)
    if match is None:
        return error("not_found", 404)
    my_bets = Bet.query.filter_by(match_id=match.id, user_id=g.user.id).order_by(Bet.id.desc()).all()
    return jsonify({
        "match": match_detail(match),
        "odds": current_odds_for_match(match),
        "odds_final": bool(match.final_odds),
        "ext_fetched_at": iso_z(match.ext_fetched_at),
        "my_bets": [bet_dict(b) for b in my_bets],
        "external": _external(match),
    })


def _cache(key: str):
    row = db.session.get(PrivateCache, key)
    return (row.data, row.fetched_at) if row else (None, None)


def _external(match: Match) -> dict:
    """bpl-predict crowd data for this match, display only."""
    ranking, _ = _cache("exacta_ranking")
    entry = (ranking or {}).get(match.game_type) or {}
    exacta = entry.get("ranking") if (
        match.status == "open" and entry.get("phase") == match.phase and entry.get("number") == match.number
    ) else None
    history, _ = _cache("history")
    stats = (history or {}).get(f"{match.game_type}:{match.phase}:{match.number}")
    return {"exacta_ranking": exacta or None, "stats": stats}


def _with_shares(market: dict | None, limit: int | None = None) -> dict | None:
    if not market:
        return None
    options = sorted(market["current"]["options"], key=lambda o: o["odds"])
    total = sum(o.get("pool", 0) for o in options) or 0
    options = [{**o, "share": round(o.get("pool", 0) / total, 4) if total else 0} for o in options]
    return {**market, "current": {**market["current"], "options": options[:limit] if limit else options}}


@bp.get("/predictions")
@login_required
def predictions():
    outright, fetched_at = _cache("outright")
    game = (outright or {}).get(request.args.get("game", "")) or {}
    return jsonify({
        "first": _with_shares(game.get("first")),
        "top4": _with_shares(game.get("top4"), limit=10),
        "fetched_at": iso_z(fetched_at),
    })


@bp.get("/config")
@login_required
def public_config():
    return jsonify({
        "min_stake": int(get_setting("min_stake")),
        "max_stake": int(get_setting("max_stake")),
        "stake_step": int(get_setting("stake_step")),
        "close_offset_minutes": int(get_setting("close_offset_minutes")),
    })


@bp.get("/schedule")
@login_required
def schedule():
    cache = db.session.get(ScheduleCache, 1)
    return jsonify({"rows": cache.rows if cache else [], "fetched_at": iso_z(cache.fetched_at) if cache else None})


@bp.get("/standings")
@login_required
def standings():
    row = db.session.get(Standing, request.args.get("game", ""))
    return jsonify({"rows": row.rows if row else [], "fetched_at": iso_z(row.fetched_at) if row else None})
