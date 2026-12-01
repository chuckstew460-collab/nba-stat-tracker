"""Make the small test fixtures from a real day of raw files.

    python tests/fixtures/make_fixtures.py data/raw/2026-11-18
    python tests/fixtures/make_fixtures.py data/games/2026-11-30.json.gz   # espn_night.json

Keeps the answers' structure (header categories, pagination, the per-item
category lists) and a handful of items, and drops bulky keys the converters
never read (links, logos, headshots, glossary). The standings fixture is made
when the day has an espn_standings file (espn_standings.json was cut from the
2026-11-30 answer).
"""
import gzip
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
DROP = {"links", "logos", "headshot", "teamLogos", "glossary", "uid", "guid"}
PLAYERS = {"3945274", "4278073"}  # Luka Doncic, Shai Gilgeous-Alexander
TEAMS = {"LAL", "OKC", "UTAH"}
STANDING_TEAMS = {"LAL", "OKC", "UTAH", "BOS", "NY"}


def standings(data: dict) -> dict:
    """Both conferences, a few teams each, without logos, links or the season list."""
    data = {k: v for k, v in data.items() if k not in ("seasons", "links")}
    for conf in data["children"]:
        conf["standings"]["entries"] = [e for e in conf["standings"]["entries"]
                                        if e["team"]["abbreviation"] in STANDING_TEAMS]
    return slim(data)


NIGHT_GAMES = {"DEN @ DET", "NO @ SAC"}


def night(path: Path) -> dict:
    """Two games of a saved night (boxscores.py), with only what nights.py reads:
    the events' id, date, name, season, status and competitors, and each box
    score's team, keys and athletes."""
    data = json.loads(gzip.decompress(path.read_bytes()))
    events = [e for e in data["events"] if e["shortName"] in NIGHT_GAMES]
    keep_event = lambda e: {
        "id": e["id"], "date": e["date"], "name": e["name"], "shortName": e["shortName"], "season": e["season"],
        "status": {"type": e["status"]["type"]},
        "competitions": [{"competitors": [
            {"homeAway": c["homeAway"], "winner": c.get("winner"), "score": c["score"],
             "team": {"abbreviation": c["team"]["abbreviation"]}, "records": c.get("records", [])}
            for c in e["competitions"][0]["competitors"]]}]}
    games = {}
    for e in events:
        box = data["games"][e["id"]]["boxscore"]
        games[e["id"]] = {"boxscore": {"players": [
            {"team": {"abbreviation": t["team"]["abbreviation"]},
             "statistics": [{"keys": t["statistics"][0]["keys"], "athletes": [
                 {"athlete": {"id": a["athlete"]["id"], "displayName": a["athlete"]["displayName"]},
                  "starter": a.get("starter", False), "didNotPlay": a.get("didNotPlay", False), "stats": a["stats"]}
                 for a in t["statistics"][0]["athletes"]]}]}
            for t in box["players"]]}}
    return {"night": data["night"], "fetched": data["fetched"], "events": [keep_event(e) for e in events], "games": games}


def slim(x):
    if isinstance(x, dict):
        return {k: slim(v) for k, v in x.items() if k not in DROP}
    if isinstance(x, list):
        return [slim(v) for v in x]
    return x


def main(day_dir: str) -> None:
    day = Path(day_dir)
    if day.name.endswith(".json.gz"):
        (HERE / "espn_night.json").write_text(json.dumps(night(day), indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        return
    p = json.loads(gzip.decompress((day / "espn_players.json.gz").read_bytes()))
    keep = [a for a in p["athletes"] if a["athlete"]["id"] in PLAYERS]
    # plus the first player with no three-point attempts (an empty 3-point %)
    keep += [next(a for a in p["athletes"] if a["categories"][1]["values"][16] == 0)]
    p["athletes"] = keep
    p["pagination"].update(count=len(keep))
    (HERE / "espn_players.json").write_text(json.dumps(slim(p), indent=1) + "\n", encoding="utf-8")

    t = json.loads(gzip.decompress((day / "espn_teams.json.gz").read_bytes()))
    t["teams"] = [x for x in t["teams"] if x["team"]["abbreviation"] in TEAMS]
    (HERE / "espn_teams.json").write_text(json.dumps(slim(t), indent=1) + "\n", encoding="utf-8")

    if (day / "espn_standings.json.gz").exists():
        s = json.loads(gzip.decompress((day / "espn_standings.json.gz").read_bytes()))
        (HERE / "espn_standings.json").write_text(json.dumps(standings(s), indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1])
