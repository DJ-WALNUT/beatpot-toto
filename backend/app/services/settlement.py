import math

from ..extensions import db
from ..ledger import apply_delta
from ..locking import serialized
from ..models import Battle, Bet, Match


def payout_for(stake: int, odds: float | None) -> int:
    """floor(stake * odds), rounded first so binary float error can't drop a point (100 * 1.15 -> 115)."""
    return math.floor(round(stake * (odds or 0), 6))


def _counted_battles(match: Match) -> list[Battle]:
    """Battles inside the frozen market (orders 1..n_battles), in order."""
    n = match.n_battles or len(match.battles)
    return sorted((b for b in match.battles if b.order <= n), key=lambda b: b.order)


def _has_result(battle: Battle) -> bool:
    return battle.played and battle.result is not None


def results_complete(match: Match) -> bool:
    """True when the team result and every counted battle's result are known (safe to auto-settle)."""
    battles = _counted_battles(match)
    return match.result is not None and bool(battles) and all(_has_result(b) for b in battles)


def _outcome(match: Match, bet: Bet) -> str:
    """Return 'won', 'lost' or 'refunded' for a pending bet on a match with results."""
    battles = _counted_battles(match)
    if bet.market == "team":
        return "won" if bet.selection == match.result else "lost"
    if bet.market == "exacta":
        if not battles or not all(_has_result(b) for b in battles) or len(battles) != match.n_battles:
            return "refunded"
        actual = "/".join(b.result for b in battles)
        return "won" if bet.selection == actual else "lost"
    order = int(bet.market.split(":", 1)[1])
    battle = next((b for b in battles if b.order == order), None)
    if battle is None or not _has_result(battle):
        return "refunded"
    return "won" if bet.selection == battle.result else "lost"


def _bet_odds(match: Match, bet: Bet) -> float | None:
    if bet.odds is not None:
        return bet.odds
    return ((match.final_odds or {}).get(bet.market) or {}).get(bet.selection)


def _load(match_id: int) -> Match | None:
    match = db.session.get(Match, match_id)
    if match is not None:
        db.session.refresh(match)
        for battle in match.battles:
            db.session.refresh(battle)
    return match


def _pending_bets(match_id: int) -> list[Bet]:
    return (Bet.query.filter_by(match_id=match_id, status="pending")
            .execution_options(populate_existing=True).all())


@serialized
def settle_match(match_id: int) -> int:
    match = _load(match_id)
    if match is None or match.status != "closed" or match.result is None:
        return 0
    bets = _pending_bets(match.id)
    for bet in bets:
        outcome = _outcome(match, bet)
        bet.status = outcome
        if outcome == "won":
            bet.odds = _bet_odds(match, bet)
            bet.payout = payout_for(bet.stake, bet.odds)
            apply_delta(bet.user_id, bet.payout, "payout", f"bet:{bet.id}")
        elif outcome == "refunded":
            apply_delta(bet.user_id, bet.stake, "refund", f"bet:{bet.id}")
    match.status = "settled"
    db.session.commit()
    return len(bets)


def _reverse_settlement(match: Match) -> None:
    """Undo every credit a previous settlement gave; balances may go negative."""
    bets = (Bet.query.filter(Bet.match_id == match.id, Bet.status != "cancelled")
            .execution_options(populate_existing=True).all())
    for bet in bets:
        if bet.status == "won":
            apply_delta(bet.user_id, -bet.payout, "reverse", f"bet:{bet.id}")
        elif bet.status == "refunded":
            apply_delta(bet.user_id, -bet.stake, "reverse", f"bet:{bet.id}")
        bet.status, bet.payout = "pending", 0


@serialized
def resettle_match(match_id: int) -> int:
    match = _load(match_id)
    if match is None or match.status != "settled":
        return 0
    _reverse_settlement(match)
    match.status = "closed"
    db.session.flush()
    return settle_match(match.id)


@serialized
def void_match(match_id: int) -> None:
    match = _load(match_id)
    if match is None or match.status == "void":
        return
    if match.status == "settled":
        _reverse_settlement(match)
    for bet in _pending_bets(match.id):
        bet.status = "refunded"
        apply_delta(bet.user_id, bet.stake, "refund", f"bet:{bet.id}")
    match.status = "void"
    db.session.commit()
