from app.auth import bootstrap_admin
from app.extensions import db
from app.models import User
from tests.conftest import auth_header, make_user


def test_login_ok(client):
    make_user("alice")
    res = client.post("/api/auth/login", json={"username": "alice", "password": "pw1234"})
    assert res.status_code == 200
    body = res.get_json()
    assert body["token"]
    assert body["user"]["username"] == "alice"


def test_login_wrong_pw_401(client):
    make_user("alice")
    res = client.post("/api/auth/login", json={"username": "alice", "password": "nope"})
    assert res.status_code == 401
    assert res.get_json() == {"error": "invalid_credentials"}


def test_me_requires_token(client):
    assert client.get("/api/me").status_code == 401
    u = make_user("alice")
    res = client.get("/api/me", headers=auth_header(u))
    assert res.status_code == 200
    assert res.get_json()["user"]["nickname"] == "ALICE"


def test_change_password_clears_flag(client):
    u = make_user("alice", must_change=True)
    res = client.post("/api/auth/change-password", headers=auth_header(u),
                      json={"current_password": "pw1234", "new_password": "newpw"})
    assert res.status_code == 200
    assert res.get_json()["user"]["must_change_password"] is False
    ok = client.post("/api/auth/login", json={"username": "alice", "password": "newpw"})
    assert ok.status_code == 200


def test_change_password_errors(client):
    u = make_user("alice")
    bad = client.post("/api/auth/change-password", headers=auth_header(u),
                      json={"current_password": "x", "new_password": "newpw"})
    assert bad.get_json() == {"error": "invalid_password"}
    short = client.post("/api/auth/change-password", headers=auth_header(u),
                        json={"current_password": "pw1234", "new_password": "abc"})
    assert short.get_json() == {"error": "password_too_short"}


def test_bootstrap_admin_created_once(app):
    app.config["ADMIN_USERNAME"] = "admin"
    app.config["ADMIN_PASSWORD"] = "admin1234"
    bootstrap_admin()
    bootstrap_admin()
    admins = User.query.filter_by(username="admin").all()
    assert len(admins) == 1
    assert admins[0].is_admin and not admins[0].in_ranking and not admins[0].must_change_password


def test_inactive_user_token_rejected(client):
    u = make_user("alice")
    headers = auth_header(u)
    u.is_active = False
    db.session.commit()
    assert client.get("/api/me", headers=headers).status_code == 401
