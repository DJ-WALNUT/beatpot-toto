"""Parsers for the official BPL site (p.eagate.573.jp). Pure functions: HTML string in, dataclasses out."""
import re
from dataclasses import dataclass, field
from datetime import datetime

from bs4 import BeautifulSoup, Tag

from ..timeutil import infer_year, jst_to_utc

GAME_SLUGS = {"ddr": "ddr", "sdvx": "sdvx", "2dx": "iidx"}
GAME_TYPES = ("ddr", "sdvx", "iidx")
KIND_BY_CLASS = {"sb": "single", "tb": "tag", "mb": "megamix"}

TEAM_HREF = re.compile(r"/(ddr|sdvx|2dx)/team/([a-z0-9_]+)/index\.html")
MEMBER_HREF = re.compile(r"/(ddr|sdvx|2dx)/team/([a-z0-9_]+)/(\d{2})/index\.html")
MATCH_PATH = re.compile(r"(/game/bpl/[^\"'#]+/game/([a-z_]+)/\d{4}\.html)")
NUMBER = re.compile(r"第\s*(\d+)\s*試合")


@dataclass
class TeamInfo:
    slug: str
    name: str
    css_class: str


@dataclass
class Roster:
    teams: dict = field(default_factory=dict)    # slug -> TeamInfo
    players: dict = field(default_factory=dict)  # (game_type, slug, number) -> name


@dataclass
class ScheduleEntry:
    phase: str
    number: int
    path: str


@dataclass
class OfficialBattle:
    order: int
    kind: str
    genre: str
    players_a: list
    players_b: list
    points_a: int | None
    points_b: int | None


@dataclass
class OfficialMatch:
    game_type: str
    phase: str
    number: int
    starts_at_utc: datetime
    team_a_slug: str
    team_b_slug: str
    team_points_a: int | None
    team_points_b: int | None
    battles: list


@dataclass
class StandingRow:
    rank: int
    team_slug: str
    win_points: int
    played: int
    wins: int
    draws: int
    losses: int
    pt: int


def _soup(html: str) -> BeautifulSoup:
    return BeautifulSoup(html, "html.parser")


def _team_class(tag: Tag) -> str:
    return next((c for c in tag.get("class", []) if c.startswith("team-")), "")


def _int_or_none(text: str | None) -> int | None:
    text = (text or "").strip()
    return int(text) if re.fullmatch(r"-?\d+", text) else None


def parse_roster(html: str) -> Roster:
    roster = Roster()
    for block in _soup(html).select("div[class^='team-']"):
        team_link = next((a for a in block.find_all("a", href=True) if TEAM_HREF.search(a["href"])), None)
        if team_link is None:
            continue
        game_slug, slug = TEAM_HREF.search(team_link["href"]).groups()
        name = (team_link.get("title") or team_link.get_text(strip=True)).strip()
        if slug not in roster.teams and name:
            roster.teams[slug] = TeamInfo(slug=slug, name=name, css_class=_team_class(block))
        for a in block.find_all("a", href=True):
            m = MEMBER_HREF.search(a["href"])
            if m and a.get_text(strip=True):
                roster.players[(GAME_SLUGS[m.group(1)], m.group(2), int(m.group(3)))] = a.get_text(strip=True)
    return roster


def parse_schedule(html: str) -> list[ScheduleEntry]:
    seen: dict[str, ScheduleEntry] = {}
    for a in _soup(html).select("a.game[href]"):
        m = MATCH_PATH.search(a["href"])
        n = NUMBER.search(a.get_text(""))
        if not m or not n or m.group(1) in seen:
            continue
        seen[m.group(1)] = ScheduleEntry(phase=m.group(2), number=int(n.group(1)), path=m.group(1))
    return list(seen.values())


def battle_result(points_a: int | None, points_b: int | None) -> str | None:
    if points_a is None or points_b is None:
        return None
    if points_a > points_b:
        return "a"
    if points_b > points_a:
        return "b"
    return "draw"


def _member_names(container: Tag | None, game_type: str, roster: Roster) -> list[str]:
    if container is None:
        return []
    names = []
    for a in container.find_all("a", href=True):
        m = MEMBER_HREF.search(a["href"])
        if m:
            names.append(roster.players.get((game_type, m.group(2), int(m.group(3))), "?"))
    return names


def _side_points(result: Tag, css_class: str) -> int | None:
    total, found = 0, False
    for ul in result.select(f"div.cat ul.{css_class}"):
        items = ul.find_all("li")
        if len(items) >= 2:
            value = _int_or_none(items[1].get_text())
            if value is None:
                return None
            total += value
            found = True
    return total if found else None


def _parse_battles(main: Tag, game_type: str, roster: Roster, cls_a: str, cls_b: str) -> list[OfficialBattle]:
    battles: list[OfficialBattle] = []
    current: dict | None = None

    def flush():
        if current is not None:
            battles.append(OfficialBattle(order=len(battles) + 1, **current))

    for child in main.find_all(recursive=False):
        classes = child.get("class", [])
        if child.name == "ul" and "card" in classes:
            flush()
            items = child.find_all("li")
            genre = items[-1].get_text(" ", strip=True) if items else ""
            current = dict(kind="single", genre=genre, players_a=[], players_b=[], points_a=None, points_b=None)
        elif current is None:
            continue
        elif "battle" in classes:
            current["kind"] = next((KIND_BY_CLASS[c] for c in classes if c in KIND_BY_CLASS), "single")
        elif "member" in classes:
            current["players_a"] = _member_names(child.find("div", class_=cls_a), game_type, roster)
            current["players_b"] = _member_names(child.find("div", class_=cls_b), game_type, roster)
        elif "result" in classes:
            current["points_a"] = _side_points(child, cls_a)
            current["points_b"] = _side_points(child, cls_b)
    flush()
    return battles


def _parse_start(soup: BeautifulSoup, season_start_year: int) -> datetime | None:
    date_p = soup.select_one("#game-date p")
    if date_p is None:
        return None
    m = re.search(r"(\d+)月(\d+)日.*?(\d{1,2}):(\d{2})", date_p.get_text(""))
    if not m:
        return None
    month, day, hour, minute = map(int, m.groups())
    return jst_to_utc(datetime(infer_year(month, season_start_year), month, day, hour, minute))


def parse_match_page(html: str, roster: Roster, season_start_year: int) -> list[OfficialMatch]:
    soup = _soup(html)
    path_m = MATCH_PATH.search(html)
    h1 = soup.select_one("#page-title h1")
    num_m = NUMBER.search(h1.get_text("") if h1 else "")
    starts = _parse_start(soup, season_start_year)
    if not path_m or not num_m or starts is None:
        return []
    phase, number = path_m.group(2), int(num_m.group(1))

    matches = []
    for game_type in GAME_TYPES:
        tab = soup.select_one(f"div.tab-inner.{game_type}")
        if tab is None:
            continue
        sides = tab.select(".match-team ul[class^='team-']")
        if len(sides) < 2:
            continue
        slugs = []
        for ul in sides[:2]:
            link = ul.find("a", href=TEAM_HREF)
            slugs.append(TEAM_HREF.search(link["href"]).group(2) if link else "")
        cls_a, cls_b = _team_class(sides[0]), _team_class(sides[1])
        points = [_int_or_none(ul.select_one("li.point").get_text() if ul.select_one("li.point") else None)
                  for ul in sides[:2]]
        main = tab.select_one(".match-main")
        battles = _parse_battles(main, game_type, roster, cls_a, cls_b) if main else []
        matches.append(OfficialMatch(
            game_type=game_type, phase=phase, number=number, starts_at_utc=starts,
            team_a_slug=slugs[0], team_b_slug=slugs[1],
            team_points_a=points[0], team_points_b=points[1], battles=battles,
        ))
    return matches


def parse_standings(html: str) -> dict[str, list[StandingRow]]:
    out: dict[str, list[StandingRow]] = {}
    soup = _soup(html)
    for game_type in GAME_TYPES:
        block = soup.select_one(f"div.ranking.{game_type}")
        if block is None:
            continue
        rows, seen = [], set()
        for row in block.select("div.inner[class*='team-']"):
            link = row.find("a", href=TEAM_HREF)
            rank = row.select_one("li.rank")
            if link is None or rank is None:
                continue
            slug = TEAM_HREF.search(link["href"]).group(2)
            if slug in seen:
                continue
            seen.add(slug)
            vals = {li["data-title"]: _int_or_none(li.get_text()) or 0 for li in row.select("li[data-title]")}
            rows.append(StandingRow(
                rank=_int_or_none(rank.get_text()) or 0, team_slug=slug,
                win_points=vals.get("勝点", 0), played=vals.get("試合", 0), wins=vals.get("勝", 0),
                draws=vals.get("分", 0), losses=vals.get("負", 0), pt=vals.get("pt", 0),
            ))
        out[game_type] = rows
    return out
