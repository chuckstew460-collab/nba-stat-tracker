"""Convert one raw file into rows with the common columns.

    rows = convert("espn_players", raw_bytes, "2026-11-18")

Every source has one converter, keyed by source name. A converter takes the
bytes exactly as the source sent them and returns one row per item for that
day, each a dict with every column in COLUMNS (None for a value the source
does not report).

A source listed in MERGES adds columns to another source's rows instead of
adding rows of its own: espn_standings fills the standings columns of the
espn_teams row for the same team on the same day (see build.py).

ESPN's stats API sends each item's numbers as unnamed lists; the names of the
list positions are given once, at the top of the answer, per category
("general", "offensive", "defensive"). The converters look every value up by
its ESPN name, never by position, so a reordered answer still converts right.
"""
from __future__ import annotations

import json

# history.csv columns. The first four are fixed by the assignment.
COLUMNS = [
    "date", "item_id", "item", "source",
    "kind", "team", "position",
    "games", "minutes",
    "points", "rebounds", "assists", "steals", "blocks", "turnovers",
    "fg_pct", "fg3_pct", "ft_pct",
    "fgm", "fga", "fg3m", "fg3a", "ftm", "fta",
    "double_doubles", "triple_doubles",
    # Season totals. Two days apart, their difference is what happened in
    # between: one game's box score when one game was played.
    "minutes_total", "points_total", "rebounds_total", "assists_total",
    "steals_total", "blocks_total", "turnovers_total",
    # Teams only: offensive rebounds, and the opponents' side of the team's
    # games (what the team allowed), for points allowed and ratings.
    "oreb", "opp_points", "opp_points_total", "opp_fgm", "opp_fga", "opp_fg3m", "opp_fg3a",
    "opp_fta", "opp_oreb", "opp_turnovers",
    # Teams only, from espn_standings.
    "conference", "wins", "losses", "seed", "games_behind", "streak",
]

# Columns written with one decimal (per-game averages and percentages); the
# other numeric columns are whole counts.
DECIMAL = {"minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers",
           "fg_pct", "fg3_pct", "ft_pct", "opp_points", "games_behind"}
COUNTS = {"games", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "double_doubles", "triple_doubles",
          "minutes_total", "points_total", "rebounds_total", "assists_total",
          "steals_total", "blocks_total", "turnovers_total",
          "oreb", "opp_points_total", "opp_fgm", "opp_fga", "opp_fg3m", "opp_fg3a",
          "opp_fta", "opp_oreb", "opp_turnovers",
          "wins", "losses", "seed", "streak"}
NUMERIC = [c for c in COLUMNS if c in DECIMAL or c in COUNTS]

# A shooting percentage is left empty when the item has no attempts of that
# kind (ESPN reports 0.0, which would read as "missed every shot").
PCT_ATTEMPTS = {"fg_pct": "fga", "fg3_pct": "fg3a", "ft_pct": "fta"}

# (ESPN category, ESPN stat name) -> our column, for each source.
PLAYER_FIELDS = {
    ("general", "gamesPlayed"): "games",
    ("general", "avgMinutes"): "minutes",
    ("general", "avgRebounds"): "rebounds",
    ("general", "doubleDouble"): "double_doubles",
    ("general", "tripleDouble"): "triple_doubles",
    ("offensive", "avgPoints"): "points",
    ("offensive", "avgAssists"): "assists",
    ("offensive", "avgTurnovers"): "turnovers",
    ("offensive", "fieldGoalPct"): "fg_pct",
    ("offensive", "threePointFieldGoalPct"): "fg3_pct",
    ("offensive", "freeThrowPct"): "ft_pct",
    ("offensive", "fieldGoalsMade"): "fgm",
    ("offensive", "fieldGoalsAttempted"): "fga",
    ("offensive", "threePointFieldGoalsMade"): "fg3m",
    ("offensive", "threePointFieldGoalsAttempted"): "fg3a",
    ("offensive", "freeThrowsMade"): "ftm",
    ("offensive", "freeThrowsAttempted"): "fta",
    ("defensive", "avgSteals"): "steals",
    ("defensive", "avgBlocks"): "blocks",
    ("general", "minutes"): "minutes_total",
    ("general", "rebounds"): "rebounds_total",
    ("offensive", "points"): "points_total",
    ("offensive", "assists"): "assists_total",
    ("offensive", "turnovers"): "turnovers_total",
    ("defensive", "steals"): "steals_total",
    ("defensive", "blocks"): "blocks_total",
}
TEAM_FIELDS = {
    ("general", "gamesPlayed"): "games",
    ("general", "avgRebounds"): "rebounds",
    ("offensive", "avgPoints"): "points",
    ("offensive", "avgAssists"): "assists",
    ("offensive", "avgTurnovers"): "turnovers",
    ("offensive", "fieldGoalPct"): "fg_pct",
    ("offensive", "threePointFieldGoalPct"): "fg3_pct",
    ("offensive", "freeThrowPct"): "ft_pct",
    ("offensive", "fieldGoalsMade"): "fgm",
    ("offensive", "fieldGoalsAttempted"): "fga",
    ("offensive", "threePointFieldGoalsMade"): "fg3m",
    ("offensive", "threePointFieldGoalsAttempted"): "fg3a",
    ("offensive", "freeThrowsMade"): "ftm",
    ("offensive", "freeThrowsAttempted"): "fta",
    ("defensive", "avgSteals"): "steals",
    ("defensive", "avgBlocks"): "blocks",
    ("general", "rebounds"): "rebounds_total",
    ("offensive", "points"): "points_total",
    ("offensive", "assists"): "assists_total",
    ("offensive", "turnovers"): "turnovers_total",
    ("offensive", "offensiveRebounds"): "oreb",
    ("defensive", "steals"): "steals_total",
    ("defensive", "blocks"): "blocks_total",
}
# Read from a team's opponents' split (ESPN's second, "Opponent ..." copy of
# each category): what the team's opponents did against it.
TEAM_OPP_FIELDS = {
    ("offensive", "avgPoints"): "opp_points",
    ("offensive", "points"): "opp_points_total",
    ("offensive", "fieldGoalsMade"): "opp_fgm",
    ("offensive", "fieldGoalsAttempted"): "opp_fga",
    ("offensive", "threePointFieldGoalsMade"): "opp_fg3m",
    ("offensive", "threePointFieldGoalsAttempted"): "opp_fg3a",
    ("offensive", "freeThrowsAttempted"): "opp_fta",
    ("offensive", "offensiveRebounds"): "opp_oreb",
    ("offensive", "turnovers"): "opp_turnovers",
}
# espn_standings: ESPN stat name -> our column (each entry's "value").
STANDINGS_FIELDS = {
    "wins": "wins",
    "losses": "losses",
    "playoffSeed": "seed",
    "gamesBehind": "games_behind",
    "streak": "streak",  # signed: +3 is three straight wins, -2 two straight losses
}
STANDINGS_COLUMNS = ["conference", *STANDINGS_FIELDS.values()]


class ConvertError(ValueError):
    """The raw file is not the shape this source's converter expects."""


def _json(raw: bytes):
    try:
        return json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ConvertError(f"not JSON: {exc}") from exc


def _load(raw: bytes) -> dict:
    data = _json(raw)
    if not isinstance(data, dict) or not isinstance(data.get("categories"), list):
        raise ConvertError("answer has no 'categories' list")
    return data


def _positions(data: dict) -> dict[str, dict[str, int]]:
    """{category: {stat name: position}} from the answer's header. ESPN lists a
    category twice for teams (own, then opponent); the first, named one is used.
    A name that repeats within a category keeps its first position."""
    out: dict[str, dict[str, int]] = {}
    for cat in data["categories"]:
        names = cat.get("names")
        if not names or cat.get("name") in out:
            continue
        index: dict[str, int] = {}
        for i, name in enumerate(names):
            index.setdefault(name, i)
        out[cat["name"]] = index
    return out


def _split(categories: list[dict], side: str = "Own") -> dict[str, list]:
    """{category: values} for one side of an item: "Own" (the item's own
    numbers) or "Opponent" (a team's opponents' numbers). A category without a
    label counts as the item's own. The first category of each name is kept."""
    out: dict[str, list] = {}
    for cat in categories:
        name = cat.get("name")
        if name in out:
            continue
        label = str(cat.get("displayName", "")) or "Own"
        if label.split(" ")[0] != side:
            continue
        out[name] = cat.get("values") or []
    return out


def _number(value, column: str):
    if value is None or value == "":
        return None
    try:
        x = float(value)
    except (TypeError, ValueError):
        return None
    if x != x:  # NaN
        return None
    if column in COUNTS:
        return int(round(x))
    return round(x, 1)


def _stats(item_categories: list[dict], positions: dict, fields: dict, side: str = "Own") -> dict:
    by_cat = _split(item_categories, side)
    out = {}
    for (cat, stat), column in fields.items():
        i = positions.get(cat, {}).get(stat)
        values = by_cat.get(cat)
        out[column] = _number(values[i], column) if values is not None and i is not None and i < len(values) else None
    for pct, attempts in PCT_ATTEMPTS.items():
        if pct in out and not out.get(attempts):
            out[pct] = None
    return out


def _row(date: str, source: str, **values) -> dict:
    row = {c: None for c in COLUMNS}
    row.update(date=date, source=source)
    row.update(values)
    return row


def espn_players(raw: bytes, date: str, source: str = "espn_players") -> list[dict]:
    data = _load(raw)
    athletes = data.get("athletes")
    if not isinstance(athletes, list):
        raise ConvertError("answer has no 'athletes' list")
    pages = (data.get("pagination") or {}).get("pages", 1)
    if pages and pages > 1:
        raise ConvertError(f"answer is page 1 of {pages}; raise the limit")
    positions = _positions(data)
    rows = []
    for entry in athletes:
        a = entry.get("athlete") or {}
        if not a.get("id"):
            continue
        rows.append(_row(
            date, source,
            item_id=f"player-{a['id']}",
            item=a.get("displayName") or a.get("shortName") or "",
            kind="player",
            team=a.get("teamShortName") or "",
            position=(a.get("position") or {}).get("abbreviation") or "",
            **_stats(entry.get("categories") or [], positions, PLAYER_FIELDS)))
    return rows


def espn_teams(raw: bytes, date: str, source: str = "espn_teams") -> list[dict]:
    data = _load(raw)
    teams = data.get("teams")
    if not isinstance(teams, list):
        raise ConvertError("answer has no 'teams' list")
    positions = _positions(data)
    rows = []
    for entry in teams:
        t = entry.get("team") or {}
        abbr = t.get("abbreviation")
        if not abbr:
            continue
        cats = entry.get("categories") or []
        rows.append(_row(
            date, source,
            item_id=f"team-{abbr}",
            item=t.get("displayName") or abbr,
            kind="team",
            team=abbr,
            position="",
            **_stats(cats, positions, TEAM_FIELDS),
            **_stats(cats, positions, TEAM_OPP_FIELDS, side="Opponent")))
    return rows


def espn_standings(raw: bytes, date: str, source: str = "espn_standings") -> list[dict]:
    """One row per team with its conference and standings columns. ESPN groups
    the teams by conference ("children"), each with its own list of entries."""
    data = _json(raw)
    children = data.get("children") if isinstance(data, dict) else None
    if not isinstance(children, list) or not children:
        raise ConvertError("answer has no 'children' list of conferences")
    rows = []
    for conf in children:
        entries = (conf.get("standings") or {}).get("entries")
        if not isinstance(entries, list):
            raise ConvertError("a conference has no 'standings.entries' list")
        for entry in entries:
            t = entry.get("team") or {}
            abbr = t.get("abbreviation")
            if not abbr:
                continue
            stats = {s.get("name"): s.get("value") for s in entry.get("stats") or [] if isinstance(s, dict)}
            rows.append(_row(
                date, source,
                item_id=f"team-{abbr}",
                item=t.get("displayName") or abbr,
                kind="team",
                team=abbr,
                position="",
                conference=conf.get("abbreviation") or conf.get("name") or "",
                **{col: _number(stats.get(name), col) for name, col in STANDINGS_FIELDS.items()}))
    return rows


CONVERTERS = {
    "espn_players": espn_players,
    "espn_teams": espn_teams,
    "espn_standings": espn_standings,
}

# Sources whose rows fill columns of another source's rows (same item, same
# day) instead of standing as rows of their own: {source: (into, columns)}.
MERGES = {
    "espn_standings": ("espn_teams", STANDINGS_COLUMNS),
}


def convert(source: str, raw: bytes, date: str) -> list[dict]:
    """Rows for one source's raw file on one date."""
    try:
        fn = CONVERTERS[source]
    except KeyError:
        raise ConvertError(f"no converter for source {source!r}") from None
    return fn(raw, date, source)
