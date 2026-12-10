"""Blended odds (spec section 6.2). Pure functions."""
from itertools import product

OUTCOMES = ["a", "draw", "b"]


def exacta_selections(n: int) -> list[str]:
    return ["/".join(combo) for combo in product(OUTCOMES, repeat=n)]


def market_selections(market: str, n_battles: int) -> list[str]:
    if market == "exacta":
        return exacta_selections(n_battles)
    return list(OUTCOMES)


def mixed_odds(ext_pool: dict, our_pool: dict, selections: list[str], *,
               k: float, cap: float, min_odds: float, max_odds: float) -> dict[str, float]:
    n = len(selections)
    ext_total = sum(ext_pool.get(s, 0) for s in selections)
    our_total = sum(our_pool.get(s, 0) for s in selections)
    w = min(cap, our_total / (our_total + k)) if our_total > 0 else 0.0

    odds = {}
    for s in selections:
        ext_share = ext_pool.get(s, 0) / ext_total if ext_total > 0 else 1 / n
        our_share = our_pool.get(s, 0) / our_total if our_total > 0 else 0.0
        mixed = (1 - w) * ext_share + w * our_share
        odds[s] = max_odds if mixed <= 0 else min(max_odds, max(min_odds, round(1 / mixed, 2)))
    return odds
