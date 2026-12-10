from collections import defaultdict
from datetime import datetime

from sqlalchemy import func, update

from ..extensions import db
from ..ledger import apply_delta
from ..locking import serialized
from ..models import Bet, Match, User
from ..odds import OUTCOMES, market_selections, mixed_odds
from ..settings_store import get_all_settings
from ..timeutil import utcnow

LIVE_BET_STATUSES = ("pending", "won", "lost")


class BetError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def match_markets(match: Match) -> list[str]:
    n = match.n_battles or len(match.battles)
    return ["team"] + [f"battle:{i}" for i in range(1, n + 1)] + ["exacta"]


def our_pools(match_id: int) -> dict:
    rows = (db.session.query(Bet.market, Bet.selection, func.sum(Bet.stake))
            .filter(Bet.match_id == match_id, Bet.status.in_(LIVE_BET_STATUSES))
            .group_by(Bet.market, Bet.selection).all())
    pools: dict = defaultdict(dict)
    for market, selection, total in rows:
        pools[market][selection] = int(total)
    return dict(pools)


def current_odds_for_match(match: Match) -> dict:
    if match.final_odds:
        return match.final_odds
    s = get_all_settings()
    ours = our_pools(match.id)
    n = match.n_battles or len(match.battles)
    return {
        market: mixed_odds(
            (match.ext_pools or {}).get(market, {}), ours.get(market, {}), market_selections(market, n),
            k=float(s["blend_k"]), cap=float(s["blend_cap"]),
            min_odds=float(s["min_odds"]), max_odds=float(s["max_odds"]),
        )
        for market in match_markets(match)
    }


def _validate_selection(match: Match, market: str, selection: str) -> None:
    if market not in match_markets(match):
        raise BetError("invalid_market")
    if market == "exacta":
        parts = selection.split("/")
        if len(parts) != (match.n_battles or len(match.battles)) or any(p not in OUTCOMES for p in parts):
            raise BetError("invalid_selection")
    elif selection not in OUTCOMES:
        raise BetError("invalid_selection")


def _validate_stake(stake) -> None:
    s = get_all_settings()
    if not isinstance(stake, int) or isinstance(stake, bool) or not (int(s["min_stake"]) <= stake <= int(s["max_stake"])):
        raise BetError("stake_out_of_range")
    step = int(s["stake_step"])
    if step > 1 and stake % step != 0:
        raise BetError("stake_not_on_step")


@serialized
def place_bet(user: User, match_id: int, market: str, selection: str, stake: int,
              now: datetime | None = None) -> Bet:
    now = now or utcnow()
    if user.must_change_password:
        raise BetError("password_change_required")
    match = db.session.get(Match, match_id)
    if match is None:
        raise BetError("match_not_found")
    db.session.refresh(match)  # under money_lock: see the latest status, never a stale cached "open"
    if match.status != "open" or now >= match.closes_at:
        raise BetError("betting_closed")
    _validate_selection(match, market, selection)
    _validate_stake(stake)

    bet = Bet(user_id=user.id, match_id=match.id, market=market, selection=selection, stake=stake, status="pending")
    db.session.add(bet)
    db.session.flush()
    if not apply_delta(user.id, -stake, "bet", f"bet:{bet.id}", require_funds=True):
        db.session.rollback()
        raise BetError("insufficient_funds")
    db.session.commit()
    return bet


@serialized
def cancel_bet(user: User, bet_id: int, now: datetime | None = None) -> Bet:
    now = now or utcnow()
    bet = db.session.get(Bet, bet_id)
    if bet is None or bet.user_id != user.id:
        raise BetError("not_cancellable")
    db.session.refresh(bet)
    db.session.refresh(bet.match)
    if bet.match.status != "open" or now >= bet.match.closes_at:
        raise BetError("not_cancellable")
    # Claim the transition atomically: only one caller can move this bet out of "pending".
    claimed = db.session.execute(
        update(Bet).where(Bet.id == bet.id, Bet.user_id == user.id, Bet.status == "pending")
        .values(status="cancelled").execution_options(synchronize_session=False)
    ).rowcount
    if claimed != 1:
        db.session.rollback()
        raise BetError("not_cancellable")
    apply_delta(user.id, bet.stake, "cancel", f"bet:{bet.id}")
    db.session.commit()
    db.session.refresh(bet)
    return bet


@serialized
def change_stake(user: User, bet_id: int, new_stake: int, now: datetime | None = None) -> Bet:
    """Raise or lower a pending bet's stake before close; only the difference moves."""
    now = now or utcnow()
    bet = db.session.get(Bet, bet_id)
    if bet is None or bet.user_id != user.id:
        raise BetError("not_editable")
    db.session.refresh(bet)
    db.session.refresh(bet.match)
    if bet.status != "pending" or bet.match.status != "open" or now >= bet.match.closes_at:
        raise BetError("not_editable")
    _validate_stake(new_stake)
    diff = new_stake - bet.stake
    if diff > 0 and not apply_delta(user.id, -diff, "bet", f"bet:{bet.id}", require_funds=True):
        db.session.rollback()
        raise BetError("insufficient_funds")
    if diff < 0:
        apply_delta(user.id, -diff, "cancel", f"bet:{bet.id}")
    bet.stake = new_stake
    db.session.commit()
    return bet
