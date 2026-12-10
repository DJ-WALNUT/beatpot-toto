from app.extensions import db
from app.models import Bet, User
from app.ranking import UserStats, compute_ranking
from app.services.ranking_service import create_snapshot, current_ranking
from tests.conftest import auth_header, make_user

EQUAL = {"points": 1.0, "roi": 1.0, "hits": 1.0}
A = UserStats(1, "A", balance=12000, refill_total=0, staked=4000, returned=6000, hits=3)
B = UserStats(2, "B", balance=9000, refill_total=0, staked=2000, returned=4000, hits=2)
C = UserStats(3, "C", balance=13000, refill_total=2000, staked=5000, returned=3000, hits=3)


def test_compute_ranking_example():
    rows = compute_ranking([A, B, C], EQUAL)
    assert [r["nickname"] for r in rows] == ["A", "C", "B"]
    by_name = {r["nickname"]: r for r in rows}
    assert (by_name["A"]["rank_points"], by_name["A"]["rank_roi"], by_name["A"]["rank_hits"]) == (1, 2, 1)
    assert (by_name["C"]["adjusted"], by_name["C"]["roi"], by_name["C"]["score"]) == (11000, 0.6, 6)
    assert [r["rank"] for r in rows] == [1, 2, 3]
    assert by_name["B"]["score"] == 7


def test_ties_share_rank():
    x = UserStats(1, "X", 5000, 0, 0, 0, 0)
    y = UserStats(2, "Y", 5000, 0, 0, 0, 0)
    rows = compute_ranking([x, y], EQUAL)
    assert [r["rank"] for r in rows] == [1, 1]
    assert rows[0]["roi"] == 0


def test_weights_change_order():
    rows = compute_ranking([A, B, C], {"points": 1.0, "roi": 5.0, "hits": 1.0})
    assert rows[0]["nickname"] == "B"


def test_current_ranking_from_db(app):
    alice = make_user("alice", balance=12000)
    make_user("admin", admin=True, balance=0)
    db.session.add(Bet(user_id=alice.id, match_id=1, market="team", selection="a", stake=1000,
                       status="won", odds=2.0, payout=2000))
    db.session.add(Bet(user_id=alice.id, match_id=1, market="battle:1", selection="a", stake=500,
                       status="pending"))
    db.session.commit()
    rows = current_ranking()
    assert [r["nickname"] for r in rows] == ["ALICE"]
    assert (rows[0]["hits"], rows[0]["roi"]) == (1, 2.0)


def test_snapshot_frozen(app):
    u = make_user("alice", balance=12000)
    snap = create_snapshot("정규 시즌 중간 순위")
    user = db.session.get(User, u.id)
    user.balance = 1
    db.session.commit()
    assert snap.data["rows"][0]["adjusted"] == 12000
    assert snap.data["weights"] == EQUAL


def test_ranking_api(client):
    admin = make_user("admin", admin=True, balance=0)
    u = make_user("alice")
    assert client.get("/api/ranking", headers=auth_header(u)).get_json()["rows"][0]["nickname"] == "ALICE"
    created = client.post("/api/admin/ranking/snapshots", headers=auth_header(admin), json={"name": "중간"})
    assert created.status_code == 201
    listed = client.get("/api/ranking/snapshots", headers=auth_header(u)).get_json()["snapshots"]
    assert [s["name"] for s in listed] == ["중간"]
    one = client.get(f"/api/ranking/snapshots/{listed[0]['id']}", headers=auth_header(u)).get_json()
    assert one["snapshot"]["data"]["rows"][0]["nickname"] == "ALICE"
    assert client.post("/api/admin/ranking/snapshots", headers=auth_header(u), json={"name": "x"}).status_code == 403
