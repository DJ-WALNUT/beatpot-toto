from pathlib import Path

import requests

FIX = Path(__file__).parent / "fixtures"

ROUTES = {
    "season6/index.html": "official_index.html",
    "ranking/index.html": "official_ranking.html",
    "regular/1209.html": "official_1209_result.html",
    "regular/1216.html": "official_1216_before.html",
    "bpl-predict.vercel.app/": "private_index.html",
}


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
