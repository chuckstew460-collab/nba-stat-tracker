"""The site's numbers agree with the history file.

scripts/site_numbers.mjs runs the site's own assets/js/stats.js on a history
file and prints every number the pages compute: Today and Trends, the derived
stats (true shooting, ratings, ...), last night's box scores, recent form,
game logs, standings, percentiles and the race frames. Each one is recomputed
here in Python, straight from history.csv, and compared. This runs on a
made-up history and on the real data/history.csv. Needs Node (GitHub's
runners have it); skipped without it.
"""
import json
import math
import random
import shutil
import subprocess
from collections import defaultdict
from pathlib import Path

import pytest

from tracker import config
from tracker.build import build_history, read_history, write_history
from tracker.games import game_line, last_night
from tracker.moves import LEADER_STATS, compare, leaders, moves, team_games

ROOT = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="node is not installed")


def js_round1(x: float) -> float:
    """Math.round(x * 10) / 10, as the site rounds."""
    return math.floor(x * 10 + 0.5) / 10


def js_round(x: float) -> int:
    """Math.round(x)."""
    return math.floor(x + 0.5)


def has(*xs) -> bool:
    return all(x is not None for x in xs)


# ------------------------------------------------------------------ the site's rules, again in Python
DERIVED = ["ts_pct", "efg_pct", "fg3a_share", "ft_rate", "ast_to", "pts36", "reb36", "ast36",
           "ortg", "drtg", "net_rtg", "pace", "margin", "win_pct", "opp_fg_pct", "opp_fg3_pct"]


def derive(r: dict) -> dict:
    """stats.js derive(), written out again."""
    d = dict.fromkeys(DERIVED)
    shots = 2 * (r["fga"] + 0.44 * r["fta"]) if has(r["fga"], r["fta"]) else 0
    if has(r["points_total"]) and shots:
        d["ts_pct"] = js_round1(100 * r["points_total"] / shots)
    if has(r["fgm"], r["fg3m"]) and r["fga"]:
        d["efg_pct"] = js_round1(100 * (r["fgm"] + 0.5 * r["fg3m"]) / r["fga"])
    if has(r["fg3a"]) and r["fga"]:
        d["fg3a_share"] = js_round1(100 * r["fg3a"] / r["fga"])
    if has(r["fta"]) and r["fga"]:
        d["ft_rate"] = js_round1(100 * r["fta"] / r["fga"])
    if has(r["assists_total"]) and r["turnovers_total"]:
        d["ast_to"] = js_round1(r["assists_total"] / r["turnovers_total"])
    for key, col in (("pts36", "points_total"), ("reb36", "rebounds_total"), ("ast36", "assists_total")):
        if r["kind"] == "player" and has(r[col]) and r["minutes_total"]:
            d[key] = js_round1(36 * r[col] / r["minutes_total"])
    if r["kind"] == "team":
        cols = ("fga", "fta", "oreb", "turnovers_total", "opp_fga", "opp_fta", "opp_oreb", "opp_turnovers",
                "points_total", "opp_points_total")
        if has(*(r[c] for c in cols)):
            own = r["fga"] + 0.44 * r["fta"] - r["oreb"] + r["turnovers_total"]
            opp = r["opp_fga"] + 0.44 * r["opp_fta"] - r["opp_oreb"] + r["opp_turnovers"]
            poss = 0.5 * (own + opp)
            if poss > 0:
                o, df = 100 * r["points_total"] / poss, 100 * r["opp_points_total"] / poss
                d.update(ortg=js_round1(o), drtg=js_round1(df), net_rtg=js_round1(o - df),
                         pace=js_round1(poss / r["games"]) if r["games"] else None)
        if has(r["points_total"], r["opp_points_total"]) and r["games"]:
            d["margin"] = js_round1((r["points_total"] - r["opp_points_total"]) / r["games"])
    if has(r["wins"], r["losses"]) and r["wins"] + r["losses"] > 0:
        d["win_pct"] = js_round(1000 * r["wins"] / (r["wins"] + r["losses"])) / 1000
    if has(r["opp_fgm"]) and r["opp_fga"]:
        d["opp_fg_pct"] = js_round1(100 * r["opp_fgm"] / r["opp_fga"])
    if has(r["opp_fg3m"]) and r["opp_fg3a"]:
        d["opp_fg3_pct"] = js_round1(100 * r["opp_fg3m"] / r["opp_fg3a"])
    return d


def form(rows: list[dict], day: str) -> list[list]:
    """Last 5 games against the average before them (stats.js form())."""
    past = defaultdict(list)
    for r in rows:
        if r["kind"] == "player" and r["date"] < day:
            past[r["item_id"]].append(r)
    cols = ("points_total", "rebounds_total", "assists_total", "minutes_total", "fga", "fta")
    out = []
    for cur in rows:
        if cur["date"] != day or cur["kind"] != "player" or cur["games"] is None or (cur["minutes"] or 0) < 20:
            continue
        earlier = [r for r in past[cur["item_id"]] if r["games"] is not None and r["games"] <= cur["games"] - 5]
        if not earlier:
            continue
        base = max(earlier, key=lambda r: r["date"])
        if base["games"] < 5 or not all(has(cur[c], base[c]) for c in cols):
            continue
        span = cur["games"] - base["games"]
        recent = (cur["points_total"] - base["points_total"]) / span
        before = base["points_total"] / base["games"]
        out.append([cur["item_id"], span, js_round1(recent), js_round1(before), js_round1(recent - before)])
    out.sort(key=lambda f: (-f[4], f[0]))
    return out


def game_log(rows: list[dict], item_id: str) -> list[list]:
    """An item's tracked games, newest first (stats.js gameLog())."""
    mine = sorted((r for r in rows if r["item_id"] == item_id), key=lambda r: r["date"])
    lines = [g for g in (game_line(a, b) for a, b in zip(mine, mine[1:])) if g]
    if mine and mine[0]["kind"] == "team":
        team_rows = [r for r in rows if r["kind"] == "team"]
        for g in lines:
            match = next((m for m in last_night(team_rows, g["date"])["games"]
                          if item_id in (m["winner"]["item_id"], m["loser"]["item_id"])), None)
            if match:
                g["opponent"] = match["loser"]["team"] if match["winner"]["item_id"] == item_id else match["winner"]["team"]
    return [[g["date"], g["points"], g["opp"], g.get("opponent")] if g["kind"] == "team"
            else [g["date"], g["points"], g["rebounds"], g["assists"], g["tags"]] for g in reversed(lines)]


def percentile(pool: list[dict], stat: str, value, lower_is_better: bool = False):
    vals = [r[stat] for r in pool if r[stat] is not None]
    if value is None or not vals:
        return None
    below = sum((v > value) if lower_is_better else (v < value) for v in vals)
    equal = sum(v == value for v in vals)
    return js_round(100 * (below + 0.5 * equal) / len(vals))


def site_numbers(csv_path: Path) -> dict:
    out = subprocess.run([NODE, str(ROOT / "scripts" / "site_numbers.mjs"), str(csv_path)],
                         capture_output=True, text=True, check=True, encoding="utf-8")
    return json.loads(out.stdout)


def python_numbers(rows: list[dict]) -> dict:
    dates = sorted({r["date"] for r in rows})
    by_day = {d: [r for r in rows if r["date"] == d] for d in dates}
    out: dict = {"dates": dates, "rows": len(rows)}

    day = dates[-1] if dates else None
    if day:
        cmp = compare(rows, day)
        out["today"] = {
            "previous": cmp["previous"],
            "appeared": [r["item_id"] for r in cmp["appeared"]],
            "gone": [r["item_id"] for r in cmp["gone"]],
            "moves": [[m["item_id"], m["old"], m["new"], m["change"]] for m in moves(cmp)],
            "leaders": {s: [[r["item_id"], r[s]] for r in leaders(by_day[day], s, 5)] for s, _ in LEADER_STATS},
        }

    # 1. scoring race
    per_day = []
    for d in dates:
        top = leaders(by_day[d], "points", 1)
        if top:
            per_day.append([d, top[0]["item_id"], top[0]["points"]])
    last_id = per_day[-1][1] if per_day else None
    latest = by_day[per_day[-1][0]] if per_day else []
    out["race"] = {"perDay": per_day, "daysLed": sum(p[1] == last_id for p in per_day),
                   "top5": [r["item_id"] for r in leaders(latest, "points", 5)]}

    # 2. risers and fallers, first date vs latest date
    if len(dates) >= 2:
        first, last = dates[0], dates[-1]
        old = {r["item_id"]: r for r in by_day[first] if r["kind"] == "player"}
        lst = []
        for r in by_day[last]:
            o = old.get(r["item_id"])
            if r["kind"] != "player" or not o or o["points"] is None or r["points"] is None:
                continue
            if (o["games"] or 0) < 5 or (r["games"] or 0) < 5:
                continue
            lst.append([r["item_id"], o["points"], r["points"], round(r["points"] - o["points"], 1)])
        lst.sort(key=lambda m: (-m[3], m[0]))
        out["risers"] = {"first": first, "last": last, "list": lst}
    else:
        out["risers"] = {"first": dates[0] if dates else None, "last": dates[0] if dates else None, "list": []}

    # 3. largest move of each day
    daily, best, best_size = [], None, -1.0
    for d in dates[1:]:
        cmp = compare(rows, d)
        ms = [m for m in moves(cmp, limit=None) if m["kind"] == "player"]
        played = sum(1 for o, n in cmp["pairs"] if n["kind"] == "player" and (n["games"] or 0) > (o["games"] or 0))
        top = ms[0] if ms else None
        daily.append([d, top and top["item_id"], top and top["change"], len(ms), played])
        if top and abs(top["change"]) > best_size:
            best, best_size = d, abs(top["change"])
    out["daily"] = {"perDay": daily, "best": best}

    # 4. league shooting from team rows
    shooting = []
    for d in dates:
        teams = [r for r in by_day[d] if r["kind"] == "team"]
        if not teams:
            continue
        s = {k: sum(r[k] or 0 for r in teams) for k in ("fg3m", "fg3a", "fgm", "fga", "games")}
        shooting.append([d, len(teams), s["fg3m"], s["fg3a"],
                         js_round1(100 * s["fg3m"] / s["fg3a"]) if s["fg3a"] else None,
                         js_round1(100 * s["fgm"] / s["fga"]) if s["fga"] else None,
                         js_round1(s["fg3a"] / s["games"]) if s["games"] else None, s["games"]])
    out["shooting"] = shooting

    # 5. team scoring on the latest date with team rows
    team_dates = sorted({r["date"] for r in rows if r["kind"] == "team"})
    if team_dates:
        f, l = team_dates[0], team_dates[-1]
        first_pts = {r["item_id"]: r["points"] for r in by_day[f] if r["kind"] == "team"}
        lst = sorted((r for r in by_day[l] if r["kind"] == "team" and r["points"] is not None),
                     key=lambda r: (-r["points"], r["item_id"]))
        out["teams"] = {"date": l, "list": [[r["item_id"], r["points"], first_pts.get(r["item_id"])] for r in lst]}
    else:
        out["teams"] = {"date": None, "list": []}

    today = by_day[day] if day else []
    out["derived"] = [[r["item_id"], *(derive(r)[k] for k in DERIVED)] for r in today]
    if day:
        night = last_night(rows, day)
        out["lastNight"] = {
            "players": [[g["item_id"], g["minutes"], g["points"], g["rebounds"], g["assists"], g["steals"], g["blocks"],
                         g["turnovers"], g["fgm"], g["fga"], g["fg3m"], g["fg3a"], g["ftm"], g["fta"], g["eff"], g["tags"],
                         g["debut"]]
                        for g in night["players"]],
            "top": [g["item_id"] for g in night["top"]],
            "bests": [[b["stat"], b["value"], [g["item_id"] for g in b["lines"]]] for b in night["bests"]],
            "teams": [[t["item_id"], t["points"], t["opp"], t["win"]] for t in night["teams"]],
            "games": [[g["winner"]["item_id"], g["loser"]["item_id"]] for g in night["games"]],
            "multi": night["multi"],
        }
    else:
        out["lastNight"] = None
    out["form"] = form(rows, day) if day else []
    log_ids = [r["item_id"] for r in leaders(today, "points", 5)] + [r["item_id"] for r in today if r["kind"] == "team"]
    out["gameLog"] = {i: game_log(rows, i) for i in log_ids}
    conf = defaultdict(list)
    for t in today:
        if t["kind"] == "team" and t["conference"] and t["seed"] is not None:
            conf[t["conference"]].append(t)
    out["standings"] = {k: [t["item_id"] for t in sorted(v, key=lambda t: (t["seed"], t["item_id"]))]
                        for k, v in sorted(conf.items())}
    tg = team_games(today)
    pool = [r for r in today if r["kind"] == "player" and (r["minutes"] or 0) >= 15
            and (r["games"] or 0) >= 0.5 * (tg.get(r["team"]) or r["games"] or 0)]
    out["percentiles"] = {"pool": [r["item_id"] for r in pool],
                          "points": [percentile(pool, "points", r["points"]) for r in pool],
                          "turnovers": [percentile(pool, "turnovers", r["turnovers"], True) for r in pool]}
    out["frames"] = [[d, [r["item_id"] for r in leaders(by_day[d], "points", 10)]] for d in dates
                     if leaders(by_day[d], "points", 10)]
    return out


def assert_same(csv_path: Path):
    js = site_numbers(csv_path)
    py = json.loads(json.dumps(python_numbers(read_history(csv_path))))  # same number types as JSON
    assert js.keys() == py.keys()
    for key in py:
        assert js[key] == py[key], key


def made_up_history(put):
    """Seven days, 40 players and 4 teams. Season totals grow day by day, so
    single games, form and game logs have something to find. Teams play in
    mirrored pairs (ATL-BOS, LAL-NY) so their games pair up. Player ids that
    are multiples of 4 play two games a day (no single lines; long form
    spans); one player debuts on the last day; one disappears; the team source
    fails on day 3; standings exist from day 2 on."""
    random.seed(4)
    teams = ["ATL", "BOS", "LAL", "NY"]
    players = [{"id": i, "name": f"Player {i}", "team": teams[i % 4], "pos": "GFC"[i % 3]} for i in range(1, 42)]
    days = [f"2026-11-{d}" for d in range(18, 25)]
    cols = ["minutes_total", "points_total", "rebounds_total", "assists_total", "steals_total", "blocks_total",
            "turnovers_total", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"]
    tot = {p["id"]: {c: random.randint(40, 200) for c in cols} for p in players}
    team_tot = {t: {"points_total": 1000 + 7 * i, "opp_points_total": 990 + 5 * i, "fgm": 380, "fga": 840,
                    "fg3m": 100, "fg3a": 300, "ftm": 150, "fta": 200, "oreb": 90, "turnovers_total": 130,
                    "opp_fgm": 370, "opp_fga": 830, "opp_fg3m": 95, "opp_fg3a": 290, "opp_fta": 190,
                    "opp_oreb": 85, "opp_turnovers": 135} for i, t in enumerate(teams)}
    wins = {t: 4 for t in teams}
    for n, day in enumerate(days):
        if n:
            for p in players:
                for c in cols:
                    tot[p["id"]][c] += random.randint(0, 45) * (2 if p["id"] % 4 == 0 else 1)
            for a, b in (("ATL", "BOS"), ("LAL", "NY")):
                sa, sb = random.randint(95, 130), random.randint(95, 130)
                sb += sb == sa
                team_tot[a]["points_total"] += sa; team_tot[a]["opp_points_total"] += sb
                team_tot[b]["points_total"] += sb; team_tot[b]["opp_points_total"] += sa
                wins[a if sa > sb else b] += 1
                for t in (a, b):
                    for c in ("fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "turnovers_total",
                              "opp_fgm", "opp_fga", "opp_fg3m", "opp_fg3a", "opp_fta", "opp_oreb", "opp_turnovers"):
                        team_tot[t][c] += random.randint(5, 40)
        ps = []
        for p in players:
            if p["id"] in (37, 38, 39, 40) and n < 2:   # four players appear on day 3
                continue
            if p["id"] == 5 and n >= 3:                # one disappears
                continue
            if p["id"] == 41 and n < 6:                # a debut on the last day
                continue
            g = 1 if p["id"] == 41 else (8 + 2 * n if p["id"] % 4 == 0 else 8 + n + (p["id"] % 3 == 0) * -2)
            totals = dict(tot[p["id"]])
            if p["id"] == 41:
                totals = {c: random.randint(1, 12) for c in cols}
            ps.append({**p, **totals, "games": g, "minutes": round(random.uniform(10, 38), 1),
                       "points": round(random.uniform(4, 32), 1),
                       "rebounds": round(random.uniform(1, 13), 1), "assists": round(random.uniform(0.5, 10), 1),
                       "steals": round(random.uniform(0, 2.5), 1), "blocks": round(random.uniform(0, 3), 1),
                       "turnovers": round(random.uniform(0.5, 4), 1),
                       "fg_pct": round(random.uniform(35, 65), 1), "fg3_pct": round(random.uniform(25, 45), 1),
                       "ft_pct": round(random.uniform(60, 95), 1)})
        ts = None if n == 2 else [  # the team source fails on day 3
            {"abbr": t, "name": f"Team {t}", "games": 9 + n, "points": round(random.uniform(105, 122), 1),
             **team_tot[t]} for t in teams]
        st = None if n == 0 else [
            {"abbr": t, "conf": "East" if t in ("ATL", "BOS") else "West", "wins": wins[t], "losses": 4 + n - (wins[t] - 4),
             "seed": 1 + sorted(teams, key=lambda x: (-wins[x], x)).index(t), "games_behind": 0.0, "streak": 1}
            for t in teams]
        put(day, players=ps, teams=ts, standings=st)


def test_site_numbers_match_python_on_a_made_up_history(put, data_dir):
    made_up_history(put)
    csv_path = data_dir / "history.csv"
    write_history(build_history(data_dir / "raw"), csv_path)
    assert_same(csv_path)
    numbers = site_numbers(csv_path)
    assert len(numbers["dates"]) == 7 and numbers["today"]["appeared"] == ["player-41"]
    assert numbers["today"]["gone"] == []           # player-5 left on day 4, not today
    assert numbers["daily"]["best"] is not None and len(numbers["shooting"]) == 6
    # the new numbers aren't vacuous on this history
    night = numbers["lastNight"]
    assert len(night["players"]) > 20 and night["multi"] == 10 and len(night["games"]) == 2
    assert any(p[0] == "player-41" and p[-1] is True for p in night["players"])   # the debut
    assert len(night["top"]) == 10 and len(night["bests"]) >= 4
    assert len(numbers["form"]) > 5 and set(numbers["standings"]) == {"East", "West"}
    assert any(log for i, log in numbers["gameLog"].items() if i.startswith("team-"))
    assert all(d[1] is not None for d in numbers["derived"])                      # true shooting everywhere
    assert sum(d[9] is not None for d in numbers["derived"]) == 4                 # ratings for the 4 teams


@pytest.mark.skipif(not (config.DATA_DIR / "history.csv").exists(), reason="no history yet")
def test_site_numbers_match_python_on_the_real_history():
    assert_same(config.DATA_DIR / "history.csv")
