from pathlib import Path

import requests

FIX = Path(__file__).parent / "fixtures"

ROUTES = {
    "season6/index.html": "official_index.html",
    "ranking/index.html": "official_ranking.html",
    "regular/1209.html": "official_1209_result.html",
    "regular/1216.html": "official_1216_before.html",
    "bpl-predict.vercel.app/": "private_index.html",
    "bpl-predict.vercel.app/history": "private_history.html",
}


def make_open_match(now, *, game_type="sdvx", number=4, n_battles=3, status="open", ext_pools=None):
    """Insert two teams and an open match with n battles closing one hour after `now`."""
    from datetime import timedelta

    from app.extensions import db
    from app.models import Battle, Match, Team

    a = Team.query.filter_by(slug="gp").first() or Team(slug="gp", name="GAME PANIC", css_class="team-gp")
    b = Team.query.filter_by(slug="r1").first() or Team(slug="r1", name="ROUND1", css_class="team-r1")
    db.session.add_all([a, b])
    db.session.flush()
    match = Match(game_type=game_type, phase="regular", number=number, starts_at=now + timedelta(hours=1),
                  closes_at=now + timedelta(hours=1), team_a_id=a.id, team_b_id=b.id, status=status,
                  n_battles=n_battles, ext_pools=ext_pools or {})
    for order in range(1, n_battles + 1):
        match.battles.append(Battle(order=order, label=f"{order}", players_a=[f"A{order}"], players_b=[f"B{order}"]))
    db.session.add(match)
    db.session.commit()
    return match


def make_fake_fetch(overrides: dict | None = None, calls: list | None = None):
    """Return a fetch_html replacement serving saved fixtures by URL suffix."""
    routes = {**ROUTES, **(overrides or {})}

    def fake_fetch(url: str) -> str:
        if calls is not None:
            calls.append(url)
        for suffix, value in routes.items():
            if url.endswith(suffix):
                if isinstance(value, Exception):
                    raise value
                if value.startswith("<"):
                    return value
                return (FIX / value).read_text(encoding="utf-8")
        raise requests.HTTPError(f"404 for {url}")

    return fake_fetch
