from datetime import datetime, timedelta

from ..extensions import db
from ..locking import serialized
from ..models import Bet, Match
from .betting import current_odds_for_match
from .sync import sync_private

PRE_CLOSE_WINDOW = timedelta(minutes=2)
FRESH_FOR = timedelta(seconds=60)


def freeze_match(match: Match) -> None:
    """Fix final odds (spec 6.3: odds are decided at close) and stamp them on every pending bet.
    Callers must hold money_lock."""
    final = current_odds_for_match(match)
    match.final_odds = final
    for bet in Bet.query.filter_by(match_id=match.id, status="pending").execution_options(populate_existing=True):
        bet.odds = final.get(bet.market, {}).get(bet.selection)
    match.status = "closed"


@serialized
def close_due_matches(now: datetime) -> int:
    due = (Match.query.filter(Match.status == "open", Match.closes_at <= now)
           .execution_options(populate_existing=True).all())
    for match in due:
        freeze_match(match)
    db.session.commit()
    return len(due)


def tick(now: datetime) -> None:
    closing_soon = Match.query.filter(Match.status == "open", Match.closes_at <= now + PRE_CLOSE_WINDOW).all()
    stale = any(m.ext_fetched_at is None or now - m.ext_fetched_at > FRESH_FOR for m in closing_soon)
    db.session.rollback()  # end the read transaction before a network fetch
    if stale:
        sync_private(now, with_history=False)
    close_due_matches(now)
