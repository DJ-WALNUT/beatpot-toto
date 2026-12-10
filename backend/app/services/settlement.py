import math

from ..extensions import db
from ..ledger import apply_delta
from ..models import Bet, Match


def payout_for(stake: int, odds: float | None) -> int:
    """floor(stake * odds), rounded first so binary float error can't drop a point (100 * 1.15 -> 115)."""
    return math.floor(round(stake * (odds or 0), 6))


def _outcome(match: Match, bet: Bet) -> str:
    """Return 'won', 'lost' or 'refunded' for a pending bet on a match with results."""
    played = [b for b in match.battles if b.played]
    if bet.market == "team":
        return "won" if bet.selection == match.result else "lost"
    if bet.market == "exacta":
        if len(played) != match.n_battles:
            return "refunded"
        actual = "/".join(b.result for b in sorted(match.battles, key=lambda b: b.order))
        return "won" if bet.selection == actual else "lost"
    order = int(bet.market.split(":", 1)[1])
    battle = next((b for b in match.battles if b.order == order), None)
    if battle is None or not battle.played:
        return "refunded"
    return "won" if bet.selection == battle.result else "lost"


def settle_match(match_id: int) -> int:
    match = db.session.get(Match, match_id)
    if match is None or match.status != "closed" or match.result is None:
        return 0
    bets = Bet.query.filter_by(match_id=match.id, status="pending").all()
    for bet in bets:
        outcome = _outcome(match, bet)
        bet.status = outcome
        if outcome == "won":
            bet.payout = payout_for(bet.stake, bet.odds)
            apply_delta(bet.user_id, bet.payout, "payout", f"bet:{bet.id}")
        elif outcome == "refunded":
            apply_delta(bet.user_id, bet.stake, "refund", f"bet:{bet.id}")
    match.status = "settled"
    db.session.commit()
    return len(bets)


def _reverse_settlement(match: Match) -> None:
    """Undo every credit a previous settlement gave; balances may go negative."""
    for bet in Bet.query.filter(Bet.match_id == match.id, Bet.status != "cancelled").all():
        if bet.status == "won":
            apply_delta(bet.user_id, -bet.payout, "reverse", f"bet:{bet.id}")
        elif bet.status == "refunded":
            apply_delta(bet.user_id, -bet.stake, "reverse", f"bet:{bet.id}")
        bet.status, bet.payout = "pending", 0


def resettle_match(match_id: int) -> int:
    match = db.session.get(Match, match_id)
    if match is None or match.status != "settled":
        return 0
    _reverse_settlement(match)
    match.status = "closed"
    db.session.flush()
    return settle_match(match.id)


def void_match(match_id: int) -> None:
    match = db.session.get(Match, match_id)
    if match is None or match.status == "void":
        return
    if match.status == "settled":
        _reverse_settlement(match)
    for bet in Bet.query.filter_by(match_id=match.id, status="pending").all():
        bet.status = "refunded"
        apply_delta(bet.user_id, bet.stake, "refund", f"bet:{bet.id}")
    match.status = "void"
    db.session.commit()
