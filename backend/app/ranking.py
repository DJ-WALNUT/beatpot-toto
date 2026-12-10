"""Group ranking (spec 6.6). Pure functions."""
from dataclasses import dataclass


@dataclass
class UserStats:
    user_id: int
    nickname: str
    balance: int
    refill_total: int
    staked: int    # settled (won/lost) bets only
    returned: int  # sum of payouts of those bets
    hits: int


def _competition_ranks(values: list, *, higher_is_better: bool = True) -> list[int]:
    """1,1,3 style ranks for each value, in the input order."""
    ranks = []
    for v in values:
        better = sum(1 for o in values if (o > v if higher_is_better else o < v))
        ranks.append(better + 1)
    return ranks


def compute_ranking(stats: list[UserStats], weights: dict) -> list[dict]:
    rows = []
    for s in stats:
        rows.append({
            "user_id": s.user_id,
            "nickname": s.nickname,
            "adjusted": s.balance - s.refill_total,
            "roi": round(s.returned / s.staked, 4) if s.staked > 0 else 0,
            "hits": s.hits,
        })
    for metric, key in (("points", "adjusted"), ("roi", "roi"), ("hits", "hits")):
        for row, rank in zip(rows, _competition_ranks([r[key] for r in rows])):
            row[f"rank_{metric}"] = rank
    for row in rows:
        row["score"] = round(weights["points"] * row["rank_points"] + weights["roi"] * row["rank_roi"]
                             + weights["hits"] * row["rank_hits"], 4)

    rows.sort(key=lambda r: (r["score"], -r["adjusted"]))
    keys = [(r["score"], -r["adjusted"]) for r in rows]
    for row, rank in zip(rows, _competition_ranks(keys, higher_is_better=False)):
        row["rank"] = rank
    return rows
