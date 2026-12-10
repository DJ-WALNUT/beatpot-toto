from datetime import datetime

from app.extensions import db
from app.models import LedgerEntry
from app.services.refill import refill_round
from tests.conftest import make_user

NOW = datetime(2026, 12, 10)


def test_refill_once_per_round(app):
    u = make_user("poor", balance=500)
    assert refill_round("regular:4", NOW) == 1
    db.session.refresh(u)
    assert (u.balance, u.refill_total) == (2000, 1500)
    assert refill_round("regular:4", NOW) == 0
    db.session.refresh(u)
    assert u.balance == 2000
    assert [e.reason for e in LedgerEntry.query.filter_by(user_id=u.id)] == ["refill"]


def test_refill_skips_rich_and_admin(app):
    rich = make_user("rich", balance=5000)
    admin = make_user("admin", admin=True, balance=0)
    assert refill_round("regular:4", NOW) == 0
    db.session.refresh(rich)
    db.session.refresh(admin)
    assert rich.balance == 5000 and admin.balance == 0


def test_refill_next_round_again(app):
    u = make_user("poor", balance=0)
    refill_round("regular:4", NOW)
    u.balance = 100
    db.session.commit()
    assert refill_round("regular:5", NOW) == 1
    db.session.refresh(u)
    assert (u.balance, u.refill_total) == (2000, 3900)
