"""Pipeline step 1b: every night's box scores, straight from ESPN.

    python -m tracker.boxscores                      # the missing nights, up to last night
    python -m tracker.boxscores --night 2026-11-30   # (re)fetch one night

A night is a US date: ESPN's scoreboard takes it as dates=YYYYMMDD (US
Eastern), and night N's games end by about 07:00 UTC on N+1. So "last night"
is the date of (now − SETTLED_HOUR_UTC hours) minus one day: a run at 08:17
UTC on Dec 2 gets Dec 1, and so does one at 23:00 UTC on Dec 2.

For each night: GET the scoreboard, then GET the summary of every finished
game. Saved, gzip-compressed, to data/games/<night>.json.gz:

    {"night": "2026-11-30", "fetched": "<UTC time>",
     "events": [<the scoreboard's events, as sent>],
     "games": {"<event id>": {"header": ..., "boxscore": ...}}}

Only a summary's header and box score are kept; the rest (mostly play-by-
play) is about 90% of it. Preseason games are left out (GAME_SEASON_TYPES).

A night is saved only when every game on it is over: final (it then needs a
box score with both teams' players), or postponed, canceled, suspended or
forfeited (no box score). A night with a game still on or not started is
left for a later run, unless it is STALE_DAYS or more old; then it is saved
and that game is left out. A night with no games is saved too, so it is not
asked for again. Each run fetches the nights from SEASON_START to last night
that have no file yet, newest first and at most NIGHTS_PER_RUN, so a missed
run is made up by the next one. A saved night is never fetched again unless
asked for with --night. nights.py turns the files into the site's data.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

from . import config
from .fetch import download

OVER = {"STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_SUSPENDED", "STATUS_FORFEIT"}
MIN_PLAYED = 5   # players with stats each team's box score needs


class NotReady(Exception):
    """A game on the night is not over yet."""


def last_night(now: datetime) -> str:
    return ((now - timedelta(hours=config.SETTLED_HOUR_UTC)).date() - timedelta(days=1)).isoformat()


def nights_between(first: str, last: str) -> list[str]:
    a, b = date.fromisoformat(first), date.fromisoformat(last)
    return [(a + timedelta(days=i)).isoformat() for i in range((b - a).days + 1)]


def night_path(data_dir: Path, night: str) -> Path:
    return data_dir / "games" / f"{night}.json.gz"


def missing_nights(data_dir: Path, now: datetime) -> list[str]:
    """Nights from SEASON_START to last night with no file, newest first."""
    last = last_night(now)
    if last < config.SEASON_START:
        return []
    todo = [n for n in nights_between(config.SEASON_START, last) if not night_path(data_dir, n).exists()]
    return todo[::-1][:config.NIGHTS_PER_RUN]


def _get_json(url: str, params: dict) -> dict:
    return json.loads(download({"url": url, "params": params}))


def counted(event: dict) -> bool:
    """A game of the season (not preseason, not the All-Star game)."""
    return event.get("season", {}).get("type") in config.GAME_SEASON_TYPES and "All-Star" not in event.get("name", "")


def state(event: dict) -> str:
    """'final', 'over' (postponed or the like: no box score) or 'open'."""
    st = event["status"]["type"]
    if st.get("completed"):
        return "final"
    return "over" if st.get("name") in OVER else "open"


def check_box(event_id: str, summary: dict) -> None:
    teams = summary.get("boxscore", {}).get("players", [])
    if len(teams) != 2:
        raise ValueError(f"game {event_id}: box score has {len(teams)} teams")
    for t in teams:
        played = [a for a in t["statistics"][0]["athletes"] if a.get("stats")]
        if len(played) < MIN_PLAYED:
            raise ValueError(f"game {event_id}: {t['team']['abbreviation']} has {len(played)} players with stats")


def fetch_night(night: str, now: datetime, get: Callable[[str, dict], dict] = _get_json) -> dict:
    """The night's file contents. Raises NotReady if a game is still open
    (and the night is not stale), or any error from the requests."""
    board = get(config.ESPN_SCOREBOARD, {"dates": night.replace("-", "")})
    events = [e for e in board.get("events", []) if counted(e)]
    stale = (now.date() - date.fromisoformat(night)).days >= config.STALE_DAYS
    open_games = [e["shortName"] for e in events if state(e) == "open"]
    if open_games and not stale:
        raise NotReady(f"{len(open_games)} game(s) not over: {', '.join(open_games)}")
    games = {}
    for e in events:
        if state(e) != "final":
            continue
        summary = get(config.ESPN_SUMMARY, {"event": e["id"]})
        check_box(e["id"], summary)
        games[e["id"]] = {"header": summary["header"], "boxscore": summary["boxscore"]}
    return {"night": night, "fetched": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "events": events, "games": games}


def write_night(data_dir: Path, content: dict) -> Path:
    path = night_path(data_dir, content["night"])
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    return path


def read_night(path: Path) -> dict:
    return json.loads(gzip.decompress(path.read_bytes()))


def run(data_dir: Path, now: datetime, nights: list[str] | None = None,
        get: Callable[[str, dict], dict] = _get_json) -> list[str]:
    """Fetch and save the given nights (default: the missing ones). Returns
    the nights saved; a night that fails is reported and left for later."""
    todo = missing_nights(data_dir, now) if nights is None else nights
    saved = []
    for night in todo:
        try:
            content = fetch_night(night, now, get)
        except NotReady as exc:
            print(f"{night}: not saved yet, {exc}")
            continue
        except Exception as exc:  # one night failing must not stop the rest
            print(f"{night}: failed, {type(exc).__name__}: {exc}"[:300])
            continue
        write_night(data_dir, content)
        players = sum(1 for g in content["games"].values() for t in g["boxscore"]["players"]
                      for a in t["statistics"][0]["athletes"] if a.get("stats"))
        print(f"{night}: saved {len(content['games'])} games, {players} player lines")
        saved.append(night)
    if not todo:
        print(f"Nothing to fetch: every night up to {last_night(now)} is saved.")
    return saved


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-dir", type=Path, default=config.DATA_DIR)
    ap.add_argument("--night", action="append", help="fetch this night (YYYY-MM-DD) again; repeatable")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    saved = run(args.data_dir, datetime.now(timezone.utc), args.night)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"fetched={'true' if saved else 'false'}\n")
            f.write(f"nights={', '.join(saved)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
