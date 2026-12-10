from app.models import LedgerEntry, User
from tests.conftest import auth_header, make_user


def test_admin_create_user_sets_starting_points(client):
    admin = make_user("admin", admin=True, balance=0)
    res = client.post("/api/admin/users", headers=auth_header(admin),
                      json={"username": "bob", "nickname": "밥", "password": "init1"})
    assert res.status_code == 201
    user = res.get_json()["user"]
    assert user["balance"] == 10000
    assert user["must_change_password"] is True
    bob = User.query.filter_by(username="bob").one()
    entries = LedgerEntry.query.filter_by(user_id=bob.id).all()
    assert [(e.delta, e.reason) for e in entries] == [(10000, "initial")]


def test_admin_create_duplicate_409(client):
    admin = make_user("admin", admin=True)
    make_user("bob")
    res = client.post("/api/admin/users", headers=auth_header(admin),
                      json={"username": "bob", "nickname": "B", "password": "init1"})
    assert res.status_code == 409
    assert res.get_json() == {"error": "username_taken"}


def test_non_admin_forbidden(client):
    u = make_user("alice")
    res = client.get("/api/admin/users", headers=auth_header(u))
    assert res.status_code == 403
    assert res.get_json() == {"error": "forbidden"}


def test_admin_list_and_patch(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob")
    listed = client.get("/api/admin/users", headers=auth_header(admin)).get_json()["users"]
    assert {u["username"] for u in listed} == {"admin", "bob"}
    res = client.patch(f"/api/admin/users/{bob.id}", headers=auth_header(admin),
                       json={"nickname": "Bobby", "reset_password": "temp9"})
    assert res.status_code == 200
    body = res.get_json()["user"]
    assert body["nickname"] == "Bobby" and body["must_change_password"] is True
    assert client.post("/api/auth/login", json={"username": "bob", "password": "temp9"}).status_code == 200
