from sqlalchemy import update

from .extensions import db
from .models import LedgerEntry, User


def apply_delta(user_id: int, delta: int, reason: str, ref: str | None, *, require_funds: bool = False) -> bool:
    """The only writer of User.balance: one atomic conditional UPDATE. Does not commit."""
    stmt = update(User).where(User.id == user_id).values(balance=User.balance + delta)
    if require_funds and delta < 0:
        stmt = stmt.where(User.balance >= -delta)
    result = db.session.execute(stmt.execution_options(synchronize_session=False))
    if result.rowcount != 1:
        return False
    db.session.add(LedgerEntry(user_id=user_id, delta=delta, reason=reason, ref=ref))
    return True
