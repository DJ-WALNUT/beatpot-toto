from flask import Blueprint, g, jsonify, request

from ..auth import error, login_required
from ..extensions import db
from ..models import Bet
from ..services.betting import BetError, cancel_bet, change_stake, place_bet
from .serializers import bet_dict, match_detail

bp = Blueprint("bets_api", __name__, url_prefix="/api")


@bp.post("/bets")
@login_required
def create_bet():
    data = request.get_json(silent=True) or {}
    try:
        bet = place_bet(g.user, int(data.get("match_id", 0)), str(data.get("market", "")),
                        str(data.get("selection", "")), data.get("stake"))
    except (TypeError, ValueError):
        return error("invalid_request", 400)
    except BetError as exc:
        return error(exc.code, 400)
    db.session.refresh(g.user)
    return jsonify({"bet": bet_dict(bet), "balance": g.user.balance}), 201


@bp.patch("/bets/<int:bet_id>")
@login_required
def edit_bet(bet_id: int):
    data = request.get_json(silent=True)
    stake = data.get("stake") if isinstance(data, dict) else None
    try:
        bet = change_stake(g.user, bet_id, stake)
    except BetError as exc:
        return error(exc.code, 400)
    db.session.refresh(g.user)
    return jsonify({"bet": bet_dict(bet), "balance": g.user.balance})


@bp.delete("/bets/<int:bet_id>")
@login_required
def delete_bet(bet_id: int):
    try:
        bet = cancel_bet(g.user, bet_id)
    except BetError as exc:
        return error(exc.code, 400)
    db.session.refresh(g.user)
    return jsonify({"bet": bet_dict(bet), "balance": g.user.balance})


@bp.get("/bets/me")
@login_required
def my_bets():
    bets = Bet.query.filter_by(user_id=g.user.id).order_by(Bet.id.desc()).all()
    return jsonify({"bets": [{**bet_dict(b), "match": match_detail(b.match)} for b in bets]})
