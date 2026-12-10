from sqlalchemy import case, func

from ..extensions import db
from ..models import Bet, RankingSnapshot, User
from ..ranking import UserStats, compute_ranking
from ..settings_store import get_all_settings


def ranking_weights() -> dict:
    s = get_all_settings()
    return {"points": float(s["rank_weight_points"]), "roi": float(s["rank_weight_roi"]),
            "hits": float(s["rank_weight_hits"])}


def current_ranking() -> list[dict]:
    totals = dict(
        (row[0], row[1:]) for row in db.session.query(
            Bet.user_id,
            func.sum(Bet.stake),
            func.sum(Bet.payout),
            func.sum(case((Bet.status == "won", 1), else_=0)),
        ).filter(Bet.status.in_(("won", "lost"))).group_by(Bet.user_id)
    )
    stats = []
    for user in User.query.filter_by(is_active=True, in_ranking=True).all():
        staked, returned, hits = totals.get(user.id, (0, 0, 0))
        stats.append(UserStats(user.id, user.nickname, user.balance, user.refill_total,
                               int(staked or 0), int(returned or 0), int(hits or 0)))
    return compute_ranking(stats, ranking_weights())


def create_snapshot(name: str) -> RankingSnapshot:
    snap = RankingSnapshot(name=name, data={"weights": ranking_weights(), "rows": current_ranking()})
    db.session.add(snap)
    db.session.commit()
    return snap
