from flask import Blueprint, jsonify, request

from ..auth import admin_required, error, hash_password, user_to_dict
from ..extensions import db
from ..ledger import apply_delta
from ..models import User
from ..settings_store import get_setting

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
    db.session.commit()
    return jsonify({"user": _admin_user_dict(user)})
