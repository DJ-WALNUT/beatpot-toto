from datetime import datetime

from ..extensions import db
from ..ledger import apply_delta
from ..locking import serialized
from ..models import RefillLog, User
from ..settings_store import get_setting


@serialized
def refill_round(round_key: str, now: datetime) -> int:
    """Top up broke players once per round. The refilled amount is tracked as borrowed (refill_total)."""
    threshold = int(get_setting("refill_threshold"))
    target = int(get_setting("refill_target"))
    done = {r.user_id for r in RefillLog.query.filter_by(round_key=round_key)}
    refilled = 0
    users = User.query.filter_by(is_active=True, in_ranking=True).execution_options(populate_existing=True).all()
    for user in users:
        if user.id in done:
            continue
        if user.balance < threshold and target > user.balance:
            delta = target - user.balance
            apply_delta(user.id, delta, "refill", f"round:{round_key}")
            user.refill_total += delta
            refilled += 1
        db.session.add(RefillLog(user_id=user.id, round_key=round_key))
    db.session.commit()
    return refilled
