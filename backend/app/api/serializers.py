from ..models import Battle, Bet, Match, Team
from ..timeutil import iso_z


def team_dict(t: Team) -> dict:
    return {"slug": t.slug, "name": t.name}


def battle_dict(b: Battle) -> dict:
    return {
        "order": b.order, "label": b.label, "kind": b.kind, "genre": b.genre, "level": b.level,
        "players_a": b.players_a, "players_b": b.players_b,
        "points_a": b.points_a, "points_b": b.points_b, "result": b.result, "played": b.played,
    }


def match_summary(m: Match) -> dict:
    return {
        "id": m.id, "game_type": m.game_type, "phase": m.phase, "number": m.number,
        "starts_at": iso_z(m.starts_at), "closes_at": iso_z(m.closes_at), "status": m.status,
        "team_a": team_dict(m.team_a), "team_b": team_dict(m.team_b),
        "team_points": {"a": m.team_points_a, "b": m.team_points_b}, "result": m.result,
        "official_url": m.official_url,
    }


def match_detail(m: Match) -> dict:
    return {**match_summary(m), "n_battles": m.n_battles, "battles": [battle_dict(b) for b in m.battles]}


def bet_dict(b: Bet) -> dict:
    return {
        "id": b.id, "match_id": b.match_id, "market": b.market, "selection": b.selection,
        "stake": b.stake, "status": b.status, "odds": b.odds, "payout": b.payout,
        "created_at": iso_z(b.created_at),
    }
