from datetime import datetime

import pytest
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.ledger import apply_delta
from app.models import LedgerEntry, Match, Team, User


def _user(balance):
    u = User(username="u1", nickname="U1", password_hash="x", balance=balance)
    db.session.add(u)
    db.session.commit()
    return u


def test_apply_delta_insufficient(app):
    u = _user(100)
    assert apply_delta(u.id, -200, "bet", "bet:1", require_funds=True) is False
    db.session.commit()
    db.session.refresh(u)
    assert u.balance == 100
    assert LedgerEntry.query.count() == 0


def test_apply_delta_ok(app):
    u = _user(100)
    assert apply_delta(u.id, -60, "bet", "bet:1", require_funds=True) is True
    db.session.commit()
    db.session.refresh(u)
    assert u.balance == 40
    entry = LedgerEntry.query.one()
    assert (entry.delta, entry.reason, entry.ref) == (-60, "bet", "bet:1")


def test_match_unique(app):
    a = Team(slug="a", name="A", css_class="team-a")
    b = Team(slug="b", name="B", css_class="team-b")
    db.session.add_all([a, b])
    db.session.commit()
    kw = dict(game_type="sdvx", phase="regular", number=4, starts_at=datetime(2026, 12, 16, 11),
              closes_at=datetime(2026, 12, 16, 11), team_a_id=a.id, team_b_id=b.id)
    db.session.add(Match(**kw))
    db.session.commit()
    db.session.add(Match(**kw))
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()
