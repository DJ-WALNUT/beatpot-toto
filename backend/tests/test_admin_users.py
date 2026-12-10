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


def test_admin_grant_points(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob", balance=1000)
    res = client.post(f"/api/admin/users/{bob.id}/points", headers=auth_header(admin), json={"amount": 500, "memo": "이벤트 우승"})
    assert res.status_code == 200
    assert res.get_json()["user"]["balance"] == 1500
    entry = LedgerEntry.query.filter_by(user_id=bob.id, reason="admin").one()
    assert (entry.delta, entry.ref) == (500, "이벤트 우승")


def test_admin_revoke_points(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob", balance=1000)
    res = client.post(f"/api/admin/users/{bob.id}/points", headers=auth_header(admin), json={"amount": -300})
    assert res.get_json()["user"]["balance"] == 700


def test_admin_revoke_cannot_go_negative(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob", balance=200)
    res = client.post(f"/api/admin/users/{bob.id}/points", headers=auth_header(admin), json={"amount": -300})
    assert res.status_code == 400 and res.get_json() == {"error": "would_go_negative"}
    from app.extensions import db
    assert db.session.get(User, bob.id).balance == 200


def test_admin_points_validation(client):
    admin = make_user("admin", admin=True)
    bob = make_user("bob")
    h = auth_header(admin)
    for bad in (0, "500", 1.5, True, None, 10_000_001):
        res = client.post(f"/api/admin/users/{bob.id}/points", headers=h, json={"amount": bad})
        assert res.status_code == 400 and res.get_json() == {"error": "invalid_amount"}, bad
    assert client.post("/api/admin/users/999/points", headers=h, json={"amount": 5}).status_code == 404
    assert client.post(f"/api/admin/users/{bob.id}/points", headers=auth_header(bob), json={"amount": 5}).status_code == 403


def test_granted_points_count_in_ranking(client):
    from app.services.ranking_service import current_ranking
    admin = make_user("admin", admin=True)
    bob = make_user("bob", balance=1000)
    client.post(f"/api/admin/users/{bob.id}/points", headers=auth_header(admin), json={"amount": 500})
    assert current_ranking()[0]["adjusted"] == 1500
