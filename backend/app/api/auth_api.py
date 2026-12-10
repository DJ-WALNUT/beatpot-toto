from flask import Blueprint, g, jsonify, request

from ..auth import check_password, error, hash_password, issue_token, login_required, user_to_dict
from ..extensions import db
from ..models import User

bp = Blueprint("auth_api", __name__, url_prefix="/api")

MIN_PASSWORD_LEN = 4


@bp.post("/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    user = User.query.filter_by(username=str(data.get("username", ""))).first()
    if user is None or not user.is_active or not check_password(user.password_hash, str(data.get("password", ""))):
        return error("invalid_credentials", 401)
    return jsonify({"token": issue_token(user), "user": user_to_dict(user)})


@bp.post("/auth/change-password")
@login_required
def change_password():
    data = request.get_json(silent=True) or {}
    if not check_password(g.user.password_hash, str(data.get("current_password", ""))):
        return error("invalid_password", 400)
    new_pw = str(data.get("new_password", ""))
    if len(new_pw) < MIN_PASSWORD_LEN:
        return error("password_too_short", 400)
    g.user.password_hash = hash_password(new_pw)
    g.user.must_change_password = False
    g.user.token_version += 1  # other sessions (and the old token) stop working
    db.session.commit()
    return jsonify({"token": issue_token(g.user), "user": user_to_dict(g.user)})


@bp.get("/me")
@login_required
def me():
    return jsonify({"user": user_to_dict(g.user)})
