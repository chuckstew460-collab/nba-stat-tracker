"""Single games, rebuilt from two days of season totals.

Each day's row holds a player's (or team's) season totals. Between two runs
in which a player's games played went up by exactly one, the difference of
the totals is that one game's box score: minutes, points, rebounds, assists,
steals, blocks, turnovers and the shooting counts. When it went up by two or
more (a run was missed), the games cannot be told apart and no line is made.
A player who first appears with exactly 1 game (a season debut) gets a line
from his totals alone.

For a team, the line is the points it scored and allowed in that game.
Two teams whose lines mirror each other (A scored what B allowed and B scored
what A allowed) played each other; a pairing is kept only when it is the
only one possible.

The site does the same in assets/js/stats.js (gameLine, lastNight, gameLog).
"""
from __future__ import annotations

from .moves import compare

# line stat -> history column holding its season total
LINE_COLUMNS = {
    "minutes": "minutes_total", "points": "points_total", "rebounds": "rebounds_total",
    "assists": "assists_total", "steals": "steals_total", "blocks": "blocks_total",
    "turnovers": "turnovers_total",
    "fgm": "fgm", "fga": "fga", "fg3m": "fg3m", "fg3a": "fg3a", "ftm": "ftm", "fta": "fta",
}
TEAM_LINE_COLUMNS = {"points": "points_total", "opp": "opp_points_total"}


def _triple(g: dict) -> bool:
    return sum(g[k] >= 10 for k in ("points", "rebounds", "assists", "steals", "blocks")) >= 3


# (tag, test), in the order tags are listed on a line
MILESTONES = [
    ("50-point game", lambda g: g["points"] >= 50),
    ("40-point game", lambda g: 40 <= g["points"] < 50),
    ("Triple-double", _triple),
    ("20+ rebounds", lambda g: g["rebounds"] >= 20),
    ("15+ assists", lambda g: g["assists"] >= 15),
    ("8+ threes", lambda g: g["fg3m"] >= 8),
    ("5+ blocks", lambda g: g["blocks"] >= 5),
    ("5+ steals", lambda g: g["steals"] >= 5),
]


def game_line(old: dict | None, new: dict) -> dict | None:
    """The one game between two rows of the same item, or None. old=None
    means no earlier row: a line only if `new` has exactly one game."""
    columns = LINE_COLUMNS if new["kind"] == "player" else TEAM_LINE_COLUMNS
    g_old = (old["games"] or 0) if old else 0
    if new["games"] is None or (old and old["games"] is None) or new["games"] - g_old != 1:
        return None
    line = {}
    for stat, col in columns.items():
        b = new.get(col)
        a = old.get(col) if old else 0
        if a is None or b is None:
            return None
        line[stat] = b - a
    out = {"item_id": new["item_id"], "item": new["item"], "kind": new["kind"], "team": new["team"],
           "position": new["position"], "date": new["date"], "prev": old["date"] if old else None,
           "debut": old is None, **line}
    if new["kind"] == "player":
        out["tags"] = [tag for tag, test in MILESTONES if test(line)] + (["Season debut"] if old is None else [])
    else:
        out["win"] = line["points"] > line["opp"]
    return out


def pair_games(team_lines: list[dict]) -> list[dict]:
    """Matchups among one night's team lines: [{winner, loser}] (lines),
    sorted by the winner's item_id. Ambiguous or unmatched lines are left out."""
    def candidates(a):
        return [b for b in team_lines if b is not a
                and b["points"] == a["opp"] and b["opp"] == a["points"]]
    games, used = [], set()
    for a in team_lines:
        if a["item_id"] in used:
            continue
        ca = candidates(a)
        if len(ca) != 1:
            continue
        b = ca[0]
        if len(candidates(b)) != 1 or b["item_id"] in used or a["points"] == b["points"]:
            continue
        used.update({a["item_id"], b["item_id"]})
        win, lose = (a, b) if a["points"] > b["points"] else (b, a)
        games.append({"winner": win, "loser": lose})
    games.sort(key=lambda g: g["winner"]["item_id"])
    return games


def last_night(rows: list[dict], day: str) -> dict:
    """Every single game between each source's previous run and `day`.
    players: lines sorted by points (high first), then item_id.
    teams: team lines by item_id. games: paired matchups. multi: players whose
    games went up by 2 or more (no line can be made)."""
    cmp = compare(rows, day)
    players, teams, multi = [], [], 0
    for old, new in cmp["pairs"]:
        line = game_line(old, new)
        if line is None:
            if new["kind"] == "player" and (new["games"] or 0) - (old["games"] or 0) >= 2:
                multi += 1
            continue
        (players if new["kind"] == "player" else teams).append(line)
    for new in cmp["appeared"]:
        if new["kind"] == "player":
            line = game_line(None, new)
            if line:
                players.append(line)
    players.sort(key=lambda g: (-g["points"], g["item_id"]))
    teams.sort(key=lambda g: g["item_id"])
    return {"day": day, "previous": cmp["previous"], "players": players, "teams": teams,
            "games": pair_games(teams), "multi": multi}
