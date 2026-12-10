"""Parser for bpl-predict (Next.js RSC payload embedded in the HTML). Never raises."""
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone

log = logging.getLogger(__name__)

PUSH_MARKER = "self.__next_f.push("
GAME_TYPES = ("ddr", "sdvx", "iidx")
_decoder = json.JSONDecoder()


@dataclass
class PrivateMatch:
    phase: str
    number: int
    closes_at_utc: datetime | None
    pools: dict  # market -> {selection: amount}


@dataclass
class PrivateData:
    matches: dict = field(default_factory=dict)  # game_type -> PrivateMatch
    schedule: list = field(default_factory=list)
    outright: dict = field(default_factory=dict)  # game_type -> {"first": Market|None, "top4": Market|None}
    exacta_ranking: dict = field(default_factory=dict)  # game_type -> [{"picks": [...], "odds": float}]


def decode_rsc(html: str) -> str:
    """Concatenate the string payloads of every self.__next_f.push([1, "..."]) call."""
    parts = []
    pos = html.find(PUSH_MARKER)
    while pos != -1:
        start = pos + len(PUSH_MARKER)
        try:
            value, end = _decoder.raw_decode(html, start)
        except json.JSONDecodeError:
            end = start
        else:
            if isinstance(value, list) and len(value) >= 2 and value[0] == 1 and isinstance(value[1], str):
                parts.append(value[1])
        pos = html.find(PUSH_MARKER, end)
    return "".join(parts)


def _props_object(payload: str) -> dict | None:
    key = payload.find('"games":{')
    if key == -1:
        return None
    start = payload.rfind("{", 0, key)
    if start == -1:
        return None
    value, _ = _decoder.raw_decode(payload, start)
    return value if isinstance(value, dict) else None


def _pool(raw) -> dict:
    if not isinstance(raw, dict):
        return {}
    return {str(k): float(v) for k, v in raw.items() if isinstance(v, (int, float)) and not isinstance(v, bool)}


def _parse_time(raw) -> datetime | None:
    if not isinstance(raw, str):
        return None
    try:
        dt = datetime.fromisoformat(raw)
    except ValueError:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _parse_heading(h: dict) -> PrivateMatch | None:
    if not isinstance(h, dict) or not isinstance(h.get("matchNumber"), int):
        return None
    voting = h.get("voting") if isinstance(h.get("voting"), dict) else {}
    pools = {"team": _pool(h.get("teamPool"))}
    for battle in h.get("battles") or []:
        if isinstance(battle, dict) and isinstance(battle.get("order"), int):
            pools[f"battle:{battle['order']}"] = _pool(battle.get("pool"))
    pools["exacta"] = _pool(voting.get("exactaPool"))
    return PrivateMatch(
        phase=str(h.get("phase") or "regular"),
        number=h["matchNumber"],
        closes_at_utc=_parse_time(voting.get("votingClosesAt")),
        pools=pools,
    )


def _schedule(payload: str) -> list:
    key = payload.find('"schedule":[')
    if key == -1:
        return []
    value, _ = _decoder.raw_decode(payload, key + len('"schedule":'))
    return value if isinstance(value, list) else []


def parse_private_index(html: str) -> PrivateData:
    try:
        payload = decode_rsc(html)
        props = _props_object(payload)
        if props is None:
            return PrivateData()
        matches = {}
        for game_type in GAME_TYPES:
            game = (props.get("games") or {}).get(game_type)
            headings = game.get("headings") if isinstance(game, dict) else None
            if headings:
                parsed = _parse_heading(headings[0])
                if parsed is not None:
                    matches[game_type] = parsed
        outright, ranking = _extras(payload, props)
        return PrivateData(matches=matches, schedule=_schedule(payload), outright=outright, exacta_ranking=ranking)
    except Exception:  # structure changed: degrade to "no data", never crash the sync
        log.exception("bpl-predict parse failed")
        return PrivateData()


def _extras(payload: str, props: dict) -> tuple[dict, dict]:
    """Display-only extras. Isolated: a shape change here must never cost the core pools."""
    try:
        directory = team_directory(payload)
        outright, ranking = {}, {}
        for game_type in GAME_TYPES:
            game = (props.get("games") or {}).get(game_type)
            headings = game.get("headings") if isinstance(game, dict) else None
            if headings and isinstance(headings[0], dict):
                voting = headings[0].get("voting")
                rows = (voting.get("exactaRanking") if isinstance(voting, dict) else None) or []
                ranking[game_type] = [
                    {"picks": list(r["picks"]), "odds": float(r["odds"])}
                    for r in rows if isinstance(r, dict) and isinstance(r.get("picks"), list) and isinstance(r.get("odds"), (int, float))
                ]
        regular = _object_at(payload, '"regular":{"games"', '"regular":')
        games = (regular or {}).get("games")
        for game_type in GAME_TYPES:
            markets = games.get(game_type) if isinstance(games, dict) else None
            if isinstance(markets, dict):
                outright[game_type] = {
                    "first": _market(markets.get("regular_first"), directory),
                    "top4": _market(markets.get("regular_top4"), directory),
                }
        return outright, ranking
    except Exception:
        log.exception("bpl-predict extras parse failed")
        return {}, {}


# --- standings predictions, team directory, history -------------------------

_TEAM_OBJ = re.compile(r'\{"id":"([0-9a-f-]{8,})","name":"([^"]+)"(?:,"shortName":"[^"]*")?,"color":"(#[0-9a-fA-F]{6})"')


def team_directory(payload: str) -> dict:
    """Every {"id","name",...,"color"} object in the payload: id -> {name, color}."""
    return {m.group(1): {"name": m.group(2), "color": m.group(3)} for m in _TEAM_OBJ.finditer(payload)}


def resolve_team(directory: dict, team_id: str) -> dict:
    found = directory.get(team_id)
    if found:
        return {"id": team_id, **found}
    return {"id": team_id, "name": team_id.split("-")[0], "color": None}


def _object_at(payload: str, marker: str, prefix: str):
    i = payload.find(marker)
    if i == -1:
        return None
    try:
        value, _ = _decoder.raw_decode(payload, i + len(prefix))
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


def _market(raw, directory: dict):
    if not isinstance(raw, dict) or not isinstance(raw.get("current"), dict):
        return None
    cur = raw["current"]
    odds = cur.get("odds") if isinstance(cur.get("odds"), dict) else {}
    pool = cur.get("pool") if isinstance(cur.get("pool"), dict) else {}
    options = []
    for key, value in odds.items():
        if not isinstance(value, (int, float)):
            continue
        options.append({
            "key": key,
            "teams": [resolve_team(directory, tid) for tid in str(key).split("/")],
            "odds": float(value),
            "pool": float(pool.get(key, 0) or 0),
        })
    stages = [
        {"stage": st.get("stage"), "weight": st.get("weight"), "match_number": st.get("matchNumber"),
         "state": st.get("state"), "closes_at": st.get("votingClosesAt")}
        for st in raw.get("stages") or [] if isinstance(st, dict)
    ]
    return {
        "stages": stages,
        "current": {
            "stage": cur.get("stage"), "weight": cur.get("weight"), "closes_at": cur.get("votingClosesAt"),
            "max_choices": cur.get("maxChoices"), "max_stake": cur.get("maxStakePerOption"), "options": options,
        },
    }


def _history_entry(m: dict) -> tuple[str, dict] | None:
    if not isinstance(m, dict) or not isinstance(m.get("matchNumber"), int):
        return None
    parlay = m.get("parlayStats") if isinstance(m.get("parlayStats"), dict) else {}
    combos = sorted((c for c in parlay.get("combos") or [] if isinstance(c, dict)), key=lambda c: c.get("popularity", 99))[:5]
    key = f"{m.get('gameType')}:{m.get('phase') or 'regular'}:{m['matchNumber']}"
    team_result = m.get("teamResult")
    return key, {
        "team": {
            "odds": (m.get("teamOdds") or {}).get(team_result) if team_result else None,
            "result": team_result,
            "total_votes": m.get("totalVotes"),
            "correct": m.get("correctPredictions"),
        },
        "battles": [
            {"order": b.get("order"), "result": b.get("result"),
             "odds": (b.get("odds") or {}).get(b.get("result")) if b.get("result") else None,
             "total_votes": b.get("totalVotes"), "correct": b.get("correctVotes")}
            for b in m.get("battles") or [] if isinstance(b, dict)
        ],
        "exacta": {
            "winning_odds": parlay.get("winningOdds"),
            "total_votes": parlay.get("totalVotes"),
            "correct": parlay.get("correctVotes"),
            "combos": [{"picks": c.get("picks"), "odds": c.get("odds"), "votes": c.get("votes"),
                        "is_winner": bool(c.get("isWinner"))} for c in combos],
        },
    }


def parse_private_history(html: str) -> dict:
    """bpl-predict /history: crowd stats per finished match, keyed "game:phase:number". Never raises."""
    try:
        payload = decode_rsc(html)
        i = payload.find('"pastMatches":[')
        if i == -1:
            return {}
        matches, _ = _decoder.raw_decode(payload, i + len('"pastMatches":'))
        out = {}
        for m in matches if isinstance(matches, list) else []:
            entry = _history_entry(m)
            if entry:
                out[entry[0]] = entry[1]
        return out
    except Exception:
        log.exception("bpl-predict history parse failed")
        return {}
