"""Parser for bpl-predict (Next.js RSC payload embedded in the HTML). Never raises."""
import json
import logging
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
        return PrivateData(matches=matches, schedule=_schedule(payload))
    except Exception:  # structure changed: degrade to "no data", never crash the sync
        log.exception("bpl-predict parse failed")
        return PrivateData()
