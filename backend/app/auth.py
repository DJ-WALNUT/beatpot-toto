from datetime import timedelta
from functools import wraps

import jwt
from flask import current_app, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db
from .models import User
from .timeutil import utcnow

TOKEN_TTL = timedelta(days=30)


def hash_password(pw: str) -> str:
    return generate_password_hash(pw)


def check_password(pw_hash: str, pw: str) -> bool:
    return check_password_hash(pw_hash, pw)


def issue_token(user: User) -> str:
    payload = {"sub": str(user.id), "ver": user.token_version, "exp": utcnow() + TOKEN_TTL}
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def error(code: str, status: int):
    return jsonify({"error": code}), status


def _current_user() -> User | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    try:
        payload = jwt.decode(header[7:], current_app.config["SECRET_KEY"], algorithms=["HS256"])
        user = db.session.get(User, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    if user is None or not user.is_active or payload.get("ver") != user.token_version:
        return None
    return user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if user is None:
            return error("unauthorized", 401)
        g.user = user
        return fn(*args, **kwargs)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*args, **kwargs):
        if not g.user.is_admin:
            return error("forbidden", 403)
        return fn(*args, **kwargs)
    return wrapper


def user_to_dict(u: User) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "nickname": u.nickname,
        "is_admin": u.is_admin,
        "must_change_password": u.must_change_password,
        "balance": u.balance,
        "refill_total": u.refill_total,
    }


def bootstrap_admin() -> None:
    username = current_app.config.get("ADMIN_USERNAME")
    password = current_app.config.get("ADMIN_PASSWORD")
    if not username or not password:
        return
    if User.query.filter_by(username=username).first():
        return
    db.session.add(User(
        username=username, nickname=username, password_hash=hash_password(password),
        is_admin=True, in_ranking=False, must_change_password=False, balance=0,
    ))
    db.session.commit()
