"""The site's nights from the saved box scores (tracker/nights.py)."""
import copy
import json
from pathlib import Path

from tracker.boxscores import write_night
from tracker.nights import build_night, efficiency, write_all

FIX = json.loads((Path(__file__).parent / "fixtures" / "espn_night.json").read_text(encoding="utf-8"))


def athletes():
    return [a for g in FIX["games"].values() for t in g["boxscore"]["players"] for a in t["statistics"][0]["athletes"]]


def test_games_are_listed_with_both_teams_by_tip_off():
    summary, _ = build_night(FIX)
    assert [(g["away"]["team"], g["away"]["score"], g["home"]["team"], g["home"]["score"]) for g in summary["games"]] == [
        ("DEN", 99, "DET", 112), ("NO", 113, "SAC", 105)]
    first = summary["games"][0]
    assert first["home"]["win"] and not first["away"]["win"] and first["final"] and first["status"] == "Final"
    assert first["home"]["record"] == "13-7"


def test_a_line_for_every_player_who_played():
    summary, lines = build_night(FIX)
    played = [a for a in athletes() if a["stats"]]
    assert len(lines) == summary["players"] == len(played) < len(athletes())    # those who didn't play are left out
    zion = next(g for g in lines if g["item"] == "Zion Williamson")
    assert (zion["team"], zion["opp"], zion["home"], zion["win"]) == ("NO", "SAC", False, True)
    assert (zion["minutes"], zion["points"], zion["rebounds"], zion["assists"]) == (38, 34, 12, 5)
    assert (zion["fgm"], zion["fga"], zion["ftm"], zion["fta"]) == (14, 19, 4, 8)
    assert zion["item_id"].startswith("player-") and zion["game"] == summary["games"][1]["id"]
    assert all(g["eff"] == efficiency(g) for g in lines)
    # EFF: 34 + 12 + 5 + 1 + 0 − (19 − 14) − (8 − 4) − 2
    assert zion["eff"] == 41


def test_top_performers_by_eff_and_the_player_of_the_night():
    summary, lines = build_night(FIX)
    assert summary["potn"]["item"] == "Zion Williamson" and summary["top"][0] == summary["potn"]
    assert [g["eff"] for g in lines] == sorted((g["eff"] for g in lines), reverse=True)
    assert summary["top"] == lines[:10]
    ties = [(a, b) for a, b in zip(lines, lines[1:]) if a["eff"] == b["eff"]]
    assert all(a["points"] >= b["points"] for a, b in ties)


def test_bests_list_every_player_tied_for_the_top():
    summary, lines = build_night(FIX)
    bests = {b["stat"]: b for b in summary["bests"]}
    assert (bests["points"]["value"], [x["item"] for x in bests["points"]["lines"]]) == (34, ["Zion Williamson"])
    assert (bests["rebounds"]["value"], bests["rebounds"]["lines"][0]["item"]) == (18, "Nikola Jokic")
    for b in summary["bests"]:
        assert len(b["lines"]) == sum(g[b["stat"]] == b["value"] for g in lines)
        assert b["value"] == max(g[b["stat"]] for g in lines)


def test_milestones_are_tagged():
    night = copy.deepcopy(FIX)
    zion = next(a for a in athletes_of(night) if a["athlete"]["displayName"] == "Zion Williamson")
    zion["stats"][1] = "41"                                          # 41 points
    summary, _ = build_night(night)
    assert [(g["item"], g["tags"]) for g in summary["milestones"]] == [("Zion Williamson", ["40-point game"])]


def athletes_of(night):
    return [a for g in night["games"].values() for t in g["boxscore"]["players"] for a in t["statistics"][0]["athletes"]]


def test_a_postponed_game_is_listed_with_no_lines():
    night = copy.deepcopy(FIX)
    e = copy.deepcopy(night["events"][0])
    e.update(id="9", date="2026-12-01T04:00Z")
    e["status"] = {"type": {"name": "STATUS_POSTPONED", "completed": False, "shortDetail": "Postponed"}}
    night["events"].append(e)
    summary, lines = build_night(night)
    assert summary["games"][-1]["status"] == "Postponed" and not summary["games"][-1]["final"]
    assert not any(g["game"] == "9" for g in lines)


def test_a_night_with_no_games():
    summary, lines = build_night({"night": "2026-11-26", "fetched": "", "events": [], "games": {}})
    assert summary == {"night": "2026-11-26", "games": [], "players": 0, "potn": None, "top": [], "bests": [],
                       "milestones": []} and lines == []


def test_rebuilding_writes_the_same_files(data_dir):
    write_night(data_dir, FIX)
    write_night(data_dir, {"night": "2026-11-26", "fetched": "", "events": [], "games": {}})
    (data_dir / "nights").mkdir()
    (data_dir / "nights" / "2026-01-01.json").write_text("{}")      # a night whose box scores are gone
    index = write_all(data_dir)
    assert [n["night"] for n in index] == ["2026-11-26", "2026-11-30"]
    first = (data_dir / "nights.json").read_bytes(), (data_dir / "nights" / "2026-11-30.json").read_bytes()
    write_all(data_dir)
    assert first == ((data_dir / "nights.json").read_bytes(), (data_dir / "nights" / "2026-11-30.json").read_bytes())
    assert sorted(p.name for p in (data_dir / "nights").iterdir()) == ["2026-11-26.json", "2026-11-30.json"]
    lines = json.loads(first[1])["lines"]
    assert lines[0]["item"] == "Zion Williamson" and b"\r" not in first[0]
