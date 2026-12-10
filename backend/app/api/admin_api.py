from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import func

from ..auth import admin_required, error, hash_password, user_to_dict
from ..extensions import db
from ..ledger import apply_delta
from ..locking import serialized
from ..models import Bet, Match, ScrapeStatus, User
from ..scrapers.official import battle_result
from ..services.closing import freeze_match
from ..services.refill import refill_round
from ..services.settlement import resettle_match, settle_match, void_match
from ..services.sync import sync_official, sync_private
from ..settings_store import get_all_settings, get_setting, update_settings
from ..timeutil import iso_z, utcnow
from .serializers import match_detail

bp = Blueprint("admin_api", __name__, url_prefix="/api/admin")


def _admin_user_dict(u: User) -> dict:
    return {**user_to_dict(u), "is_active": u.is_active, "in_ranking": u.in_ranking}


@bp.get("/users")
@admin_required
def list_users():
    users = User.query.order_by(User.id).all()
    return jsonify({"users": [_admin_user_dict(u) for u in users]})


@bp.post("/users")
@admin_required
def create_user():
    data = request.get_json(silent=True) or {}
    username = str(data.get("username", "")).strip()
    nickname = str(data.get("nickname", "")).strip()
    password = str(data.get("password", ""))
    if not username or not nickname or not password:
        return error("missing_fields", 400)
    if User.query.filter_by(username=username).first():
        return error("username_taken", 409)
    user = User(username=username, nickname=nickname, password_hash=hash_password(password),
                must_change_password=True, balance=0)
    db.session.add(user)
    db.session.flush()
    apply_delta(user.id, int(get_setting("starting_points")), "initial", None)
    db.session.commit()
    db.session.refresh(user)
    return jsonify({"user": _admin_user_dict(user)}), 201


@bp.patch("/users/<int:user_id>")
@admin_required
def patch_user(user_id: int):
    user = db.session.get(User, user_id)
    if user is None:
        return error("not_found", 404)
    data = request.get_json(silent=True) or {}
    if "nickname" in data:
        user.nickname = str(data["nickname"]).strip() or user.nickname
    if "is_active" in data:
        user.is_active = bool(data["is_active"])
    if "in_ranking" in data:
        user.in_ranking = bool(data["in_ranking"])
    if data.get("reset_password"):
        user.password_hash = hash_password(str(data["reset_password"]))
        user.must_change_password = True
        user.token_version += 1  # log out every existing session of this user
    db.session.commit()
    return jsonify({"user": _admin_user_dict(user)})


MAX_ADMIN_POINTS = 10_000_000


@bp.post("/users/<int:user_id>/points")
@admin_required
@serialized
def adjust_points(user_id: int):
    """Grant (positive) or revoke (negative) points by hand. Counts toward the ranking like any balance."""
    user = db.session.get(User, user_id)
    if user is None:
        return error("not_found", 404)
    data = request.get_json(silent=True) or {}
    amount = data.get("amount") if isinstance(data, dict) else None
    if not isinstance(amount, int) or isinstance(amount, bool) or amount == 0 or abs(amount) > MAX_ADMIN_POINTS:
        return error("invalid_amount", 400)
    memo = str(data.get("memo") or "").strip()[:50] or None
    if not apply_delta(user.id, amount, "admin", memo, require_funds=amount < 0):
        db.session.rollback()
        return error("would_go_negative", 400)
    db.session.commit()
    db.session.refresh(user)
    return jsonify({"user": _admin_user_dict(user)})


# --- settings -------------------------------------------------------------

@bp.get("/settings")
@admin_required
def get_settings():
    return jsonify({"settings": get_all_settings()})


@bp.put("/settings")
@admin_required
def put_settings():
    try:
        settings = update_settings(request.get_json(silent=True) or {})
    except KeyError:
        return error("unknown_setting", 400)
    except ValueError:
        return error("invalid_value", 400)
    from ..jobs import reschedule_jobs
    reschedule_jobs(current_app._get_current_object())
    return jsonify({"settings": settings})


# --- scraping -------------------------------------------------------------

@bp.get("/scrape-status")
@admin_required
def scrape_status():
    rows = ScrapeStatus.query.order_by(ScrapeStatus.source).all()
    return jsonify({"statuses": [{
        "source": r.source, "last_run_at": iso_z(r.last_run_at),
        "last_success_at": iso_z(r.last_success_at), "last_error": r.last_error,
    } for r in rows]})


@bp.post("/scrape/<source>")
@admin_required
def scrape_now(source: str):
    runners = {"official": sync_official, "private": sync_private}
    if source not in runners:
        return error("not_found", 404)
    return jsonify({"result": runners[source](utcnow())})


# --- matches --------------------------------------------------------------

@bp.get("/matches")
@admin_required
def admin_matches():
    query = Match.query
    if request.args.get("game"):
        query = query.filter_by(game_type=request.args["game"])
    counts = dict(db.session.query(Bet.match_id, func.count(Bet.id))
                  .filter(Bet.status != "cancelled").group_by(Bet.match_id).all())
    return jsonify({"matches": [
        {**match_detail(m), "ext_fetched_at": iso_z(m.ext_fetched_at), "bet_count": counts.get(m.id, 0)}
        for m in query.order_by(Match.starts_at, Match.id).all()
    ]})


def _get_match(match_id: int) -> Match | None:
    return db.session.get(Match, match_id)


def _is_points(value) -> bool:
    return value is None or (isinstance(value, int) and not isinstance(value, bool))


def _validate_match_patch(data, match: Match) -> str | None:
    """Return an error code, or None if the body is well-formed (review I3)."""
    if not isinstance(data, dict):
        return "invalid_request"
    for key in ("team_points_a", "team_points_b"):
        if key in data and not _is_points(data[key]):
            return "invalid_value"
    if "result" in data and data["result"] not in (None, "a", "draw", "b"):
        return "invalid_value"
    battles = data.get("battles", [])
    if not isinstance(battles, list):
        return "invalid_value"
    by_order = {b.order: b for b in match.battles}
    for item in battles:
        if not isinstance(item, dict) or item.get("order") not in by_order:
            return "invalid_battle"
        if not all(_is_points(item[k]) for k in ("points_a", "points_b") if k in item):
            return "invalid_value"
        if "played" in item and not isinstance(item["played"], bool):
            return "invalid_value"
        battle = by_order[item["order"]]
        played = item.get("played", battle.played)
        points_a = item.get("points_a", battle.points_a)
        points_b = item.get("points_b", battle.points_b)
        if played and battle_result(points_a, points_b) is None:
            return "invalid_value"
    return None


@bp.patch("/matches/<int:match_id>")
@admin_required
@serialized
def patch_match(match_id: int):
    match = _get_match(match_id)
    if match is None:
        return error("not_found", 404)
    db.session.refresh(match)
    data = request.get_json(silent=True)
    if data is None:
        data = {}
    problem = _validate_match_patch(data, match)
    if problem:
        return error(problem, 400)

    status = data.get("status")
    if status == "open":
        if match.status != "scheduled":
            return error("invalid_transition", 400)
        match.status = "open"
        match.n_battles = match.n_battles or len(match.battles)
        db.session.flush()
        refill_round(f"{match.phase}:{match.number}", utcnow())
    elif status == "closed":
        if match.status != "open":
            return error("invalid_transition", 400)
        freeze_match(match)
    elif status is not None:
        return error("invalid_transition", 400)

    by_order = {b.order: b for b in match.battles}
    for item in data.get("battles") or []:
        battle = by_order[item["order"]]
        if "points_a" in item:
            battle.points_a = item["points_a"]
        if "points_b" in item:
            battle.points_b = item["points_b"]
        if "played" in item:
            battle.played = bool(item["played"])
        battle.result = battle_result(battle.points_a, battle.points_b) if battle.played else None

    if "team_points_a" in data:
        match.team_points_a = data["team_points_a"]
    if "team_points_b" in data:
        match.team_points_b = data["team_points_b"]
    if "team_points_a" in data or "team_points_b" in data:
        match.result = battle_result(match.team_points_a, match.team_points_b)
    if data.get("result") in ("a", "draw", "b"):
        match.result = data["result"]

    db.session.commit()
    return jsonify({"match": match_detail(match)})


@bp.post("/matches/<int:match_id>/settle")
@admin_required
def settle(match_id: int):
    if _get_match(match_id) is None:
        return error("not_found", 404)
    return jsonify({"settled": settle_match(match_id)})


@bp.post("/matches/<int:match_id>/resettle")
@admin_required
def resettle(match_id: int):
    if _get_match(match_id) is None:
        return error("not_found", 404)
    return jsonify({"settled": resettle_match(match_id)})


@bp.post("/matches/<int:match_id>/void")
@admin_required
def void(match_id: int):
    if _get_match(match_id) is None:
        return error("not_found", 404)
    void_match(match_id)
    return jsonify({"match": match_detail(_get_match(match_id))})
