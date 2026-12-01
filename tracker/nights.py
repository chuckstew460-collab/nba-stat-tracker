"""Pipeline step 2b: the site's nights, built from data/games alone.

    python -m tracker.nights

Reads every data/games/<night>.json.gz (boxscores.py) and writes

    data/nights.json            every night: its final scores, the player of the
                                night, the top performers, the bests, the milestones
    data/nights/<night>.json    every player line of that night (best EFF first)

Nothing else is read, so building again writes the same files byte for byte.

A player line is one player's box score in one game; players who did not
play are left out. It has the player's team and opponent, home or away, win
or loss, the counting stats, the shooting counts, +/- and EFF, the NBA's
efficiency rating: PTS + REB + AST + STL + BLK − missed FG − missed FT − TOV.

A night's top performers are its lines by EFF (high first), then points,
then item_id; the first is the player of the night. The night's bests are,
for each of TOP_STATS, every line with the night's highest value (when it is
above 0). Milestones are those of games.py (40-point game, triple-double, ...).
Games are listed by tip-off time, then id.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import config
from .boxscores import read_night, state
from .games import MILESTONES

TOP_LIMIT = 10
# (line stat, label) for the night's bests, in the order they are listed
TOP_STATS = [("points", "Points"), ("rebounds", "Rebounds"), ("assists", "Assists"),
             ("fg3m", "Threes"), ("steals", "Steals"), ("blocks", "Blocks")]

# box score key -> line stat; "made-attempted" keys -> (made, attempted)
SINGLE = {"minutes": "minutes", "points": "points", "rebounds": "rebounds", "offensiveRebounds": "oreb",
          "defensiveRebounds": "dreb", "assists": "assists", "steals": "steals", "blocks": "blocks",
          "turnovers": "turnovers", "fouls": "fouls", "plusMinus": "plus_minus"}
PAIRS = {"fieldGoalsMade-fieldGoalsAttempted": ("fgm", "fga"),
         "threePointFieldGoalsMade-threePointFieldGoalsAttempted": ("fg3m", "fg3a"),
         "freeThrowsMade-freeThrowsAttempted": ("ftm", "fta")}
STATS = ["minutes", "points", "rebounds", "oreb", "dreb", "assists", "steals", "blocks", "turnovers", "fouls",
         "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "plus_minus"]


def _int(text) -> int:
    s = str(text).strip().lstrip("+")
    return int(s) if s.lstrip("-").isdigit() else 0


def efficiency(g: dict) -> int:
    return (g["points"] + g["rebounds"] + g["assists"] + g["steals"] + g["blocks"]
            - (g["fga"] - g["fgm"]) - (g["fta"] - g["ftm"]) - g["turnovers"])


def game_record(event: dict) -> dict:
    """One game of the scoreboard: away and home team, score, winner, record."""
    comp = event["competitions"][0]
    sides = {}
    for t in comp["competitors"]:
        record = next((r.get("summary") for r in t.get("records", []) if r.get("type") == "total"), None)
        score = t.get("score")
        sides[t["homeAway"]] = {"team": t["team"]["abbreviation"],
                                "score": _int(score) if score not in (None, "") else None,
                                "win": bool(t.get("winner")), "record": record}
    st = event["status"]["type"]
    return {"id": event["id"], "tip": event["date"], "final": state(event) == "final",
            "status": st.get("shortDetail") or st.get("description") or "", "away": sides["away"], "home": sides["home"]}


def player_lines(game: dict, record: dict) -> list[dict]:
    """Every player with stats in one game's box score."""
    sides = {record["away"]["team"]: ("away", record["home"]), record["home"]["team"]: ("home", record["away"])}
    out = []
    for team in game["boxscore"]["players"]:
        abbr = team["team"]["abbreviation"]
        side, opp = sides[abbr]
        block = team["statistics"][0]
        keys = block["keys"]
        for a in block["athletes"]:
            if not a.get("stats"):
                continue
            values = dict(zip(keys, a["stats"]))
            line = {"item_id": f"player-{a['athlete']['id']}", "item": a["athlete"]["displayName"],
                    "team": abbr, "opp": opp["team"], "home": side == "home",
                    "win": record[side]["win"], "game": record["id"], "starter": bool(a.get("starter"))}
            for key, stat in SINGLE.items():
                line[stat] = _int(values.get(key, 0))
            for key, (made, tried) in PAIRS.items():
                m, _, t = str(values.get(key, "0-0")).partition("-")
                line[made], line[tried] = _int(m), _int(t)
            line["eff"] = efficiency(line)
            line["tags"] = [tag for tag, test in MILESTONES if test(line)]
            out.append(line)
    return out


def by_eff(g: dict):
    return (-g["eff"], -g["points"], g["item_id"])


def bests(lines: list[dict]) -> list[dict]:
    out = []
    for stat, label in TOP_STATS:
        best = max((g[stat] for g in lines), default=0)
        if best > 0:
            who = sorted((g for g in lines if g[stat] == best), key=by_eff)
            out.append({"stat": stat, "label": label, "value": best,
                        "lines": [{k: g[k] for k in ("item_id", "item", "team", "opp")} for g in who]})
    return out


def build_night(content: dict) -> tuple[dict, list[dict]]:
    """(the night's summary, all its player lines best first)."""
    records = sorted((game_record(e) for e in content["events"]), key=lambda r: (r["tip"], r["id"]))
    lines = []
    for r in records:
        game = content["games"].get(r["id"])
        if game is not None:
            lines += player_lines(game, r)
    lines.sort(key=by_eff)
    summary = {"night": content["night"], "games": records, "players": len(lines),
               "potn": lines[0] if lines else None, "top": lines[:TOP_LIMIT], "bests": bests(lines),
               "milestones": [g for g in lines if g["tags"]]}
    return summary, lines


def build_all(games_dir: Path) -> list[tuple[dict, list[dict]]]:
    paths = sorted(games_dir.glob("*.json.gz")) if games_dir.exists() else []
    return [build_night(read_night(p)) for p in paths]


def _dump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


def write_all(data_dir: Path) -> list[dict]:
    built = build_all(data_dir / "games")
    index = [s for s, _ in built]
    (data_dir / "nights.json").write_text(_dump({"season_start": config.SEASON_START, "nights": index}),
                                         encoding="utf-8", newline="\n")
    out_dir = data_dir / "nights"
    out_dir.mkdir(parents=True, exist_ok=True)
    keep = set()
    for summary, lines in built:
        path = out_dir / f"{summary['night']}.json"
        path.write_text(_dump({"night": summary["night"], "lines": lines}), encoding="utf-8", newline="\n")
        keep.add(path.name)
    for path in out_dir.glob("*.json"):
        if path.name not in keep:
            path.unlink()
    return index


def read_index(data_dir: Path) -> list[dict]:
    path = data_dir / "nights.json"
    return json.loads(path.read_text(encoding="utf-8"))["nights"] if path.exists() else []


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-dir", type=Path, default=config.DATA_DIR)
    args = ap.parse_args(argv)
    index = write_all(args.data_dir)
    played = [n for n in index if n["games"]]
    print(f"nights.json: {len(index)} nights, {len(played)} with games, "
          f"{sum(n['players'] for n in index)} player lines")
    return 0


if __name__ == "__main__":
    sys.exit(main())
