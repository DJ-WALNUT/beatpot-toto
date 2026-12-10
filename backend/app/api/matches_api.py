from flask import Blueprint, g, jsonify, request

from ..auth import error, login_required
from ..extensions import db
from ..models import Bet, Match, ScheduleCache, Standing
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
    })


@bp.get("/config")
@login_required
def public_config():
    return jsonify({
        "min_stake": int(get_setting("min_stake")),
        "max_stake": int(get_setting("max_stake")),
        "stake_step": int(get_setting("stake_step")),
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
