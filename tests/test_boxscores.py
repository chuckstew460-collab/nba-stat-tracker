"""Each night's box scores from ESPN (tracker/boxscores.py), with no network:
`get` answers from a two-game night cut from a real one (fixtures/espn_night.json)."""
import copy
import json
from datetime import datetime, timezone
from pathlib import Path

import pytest

from tracker import config
from tracker.boxscores import NotReady, fetch_night, last_night, missing_nights, night_path, read_night, run, write_night

FIX = json.loads((Path(__file__).parent / "fixtures" / "espn_night.json").read_text(encoding="utf-8"))
NIGHT = FIX["night"]   # 2026-11-30: DEN @ DET, NO @ SAC


def utc(text):
    return datetime.fromisoformat(text).replace(tzinfo=timezone.utc)


def answers(events=None, games=None, calls=None):
    """A stand-in for the two ESPN requests."""
    events = copy.deepcopy(FIX["events"] if events is None else events)
    games = FIX["games"] if games is None else games

    def get(url, params):
        if calls is not None:
            calls.append((url, dict(params)))
        if url == config.ESPN_SCOREBOARD:
            return {"leagues": [], "events": events}
        return {"header": {"id": params["event"]}, **copy.deepcopy(games[params["event"]]), "plays": ["…"]}
    return get


def event(i, status="STATUS_FINAL", completed=True, season_type=2, name="X @ Y"):
    e = copy.deepcopy(FIX["events"][0])
    e.update(id=str(i), name=name, shortName=name, season={"year": 2027, "type": season_type})
    e["status"] = {"type": {"name": status, "completed": completed, "shortDetail": status}}
    return e


def test_last_night_is_the_us_date_before_the_settled_hour():
    assert last_night(utc("2026-12-02T08:17:00")) == "2026-12-01"
    assert last_night(utc("2026-12-02T23:00:00")) == "2026-12-01"   # tonight's games are on: still Dec 1
    assert last_night(utc("2026-12-02T07:59:00")) == "2026-11-30"   # Dec 1's games may still be on


def test_missing_nights_newest_first_and_capped(data_dir, monkeypatch):
    monkeypatch.setattr(config, "SEASON_START", "2026-11-26")
    write_night(data_dir, {"night": "2026-11-28", "fetched": "", "events": [], "games": {}})
    now = utc("2026-12-01T09:00:00")
    assert missing_nights(data_dir, now) == ["2026-11-30", "2026-11-29", "2026-11-27", "2026-11-26"]
    monkeypatch.setattr(config, "NIGHTS_PER_RUN", 2)
    assert missing_nights(data_dir, now) == ["2026-11-30", "2026-11-29"]
    monkeypatch.setattr(config, "SEASON_START", "2026-12-05")
    assert missing_nights(data_dir, now) == []                       # before opening night


def test_a_night_is_its_scoreboard_and_each_games_box_score():
    calls = []
    content = fetch_night(NIGHT, utc("2026-12-01T09:00:00"), answers(calls=calls))
    assert calls[0] == (config.ESPN_SCOREBOARD, {"dates": "20261130"})
    assert [c[1] for c in calls[1:]] == [{"event": e["id"]} for e in FIX["events"]]
    assert content["night"] == NIGHT and content["fetched"] == "2026-12-01T09:00:00Z"
    assert [e["id"] for e in content["events"]] == [e["id"] for e in FIX["events"]]
    game = content["games"][FIX["events"][0]["id"]]
    assert set(game) == {"header", "boxscore"}                       # play-by-play and the rest dropped


def test_preseason_and_all_star_games_are_left_out():
    events = FIX["events"] + [event(1, season_type=1), event(2, name="Team A @ Team B All-Star Game")]
    calls = []
    content = fetch_night(NIGHT, utc("2026-12-01T09:00:00"), answers(events=events, calls=calls))
    assert len(content["events"]) == 2 and len(calls) == 3


def test_a_night_with_a_game_still_on_waits_unless_it_is_stale():
    events = FIX["events"] + [event(3, status="STATUS_IN_PROGRESS", completed=False, name="LAL @ HOU")]
    with pytest.raises(NotReady, match="LAL @ HOU"):
        fetch_night(NIGHT, utc("2026-12-01T09:00:00"), answers(events=events))
    calls = []
    content = fetch_night(NIGHT, utc("2026-12-03T09:00:00"), answers(events=events, calls=calls))
    assert len(content["events"]) == 3 and set(content["games"]) == {e["id"] for e in FIX["events"]}
    assert {"event": "3"} not in [c[1] for c in calls]


def test_a_postponed_game_has_no_box_score():
    events = FIX["events"] + [event(4, status="STATUS_POSTPONED", completed=False)]
    calls = []
    content = fetch_night(NIGHT, utc("2026-12-01T09:00:00"), answers(events=events, calls=calls))
    assert len(content["events"]) == 3 and "4" not in content["games"] and len(calls) == 3


def test_run_saves_each_night_once(data_dir, monkeypatch):
    monkeypatch.setattr(config, "SEASON_START", NIGHT)
    now = utc("2026-12-01T09:00:00")
    assert run(data_dir, now, get=answers()) == [NIGHT]
    saved = read_night(night_path(data_dir, NIGHT))
    assert saved["night"] == NIGHT and len(saved["games"]) == 2
    calls = []
    assert run(data_dir, now, get=answers(calls=calls)) == [] and calls == []   # nothing left to fetch


def test_a_night_with_no_games_is_saved(data_dir):
    assert run(data_dir, utc("2026-11-27T09:00:00"), ["2026-11-26"], get=answers(events=[])) == ["2026-11-26"]
    assert read_night(night_path(data_dir, "2026-11-26"))["events"] == []


def test_a_broken_box_score_saves_nothing(data_dir, capsys):
    games = copy.deepcopy(FIX["games"])
    first = FIX["events"][0]["id"]
    games[first]["boxscore"]["players"] = games[first]["boxscore"]["players"][:1]   # one team only
    assert run(data_dir, utc("2026-12-01T09:00:00"), [NIGHT], get=answers(games=games)) == []
    assert not night_path(data_dir, NIGHT).exists()
    assert "box score has 1 teams" in capsys.readouterr().out


def test_a_failed_request_is_reported_and_the_rest_carry_on(data_dir, capsys):
    def get(url, params):
        if params.get("dates") == "20261129":
            raise ConnectionError("down")
        return answers()(url, params)
    assert run(data_dir, utc("2026-12-01T09:00:00"), [NIGHT, "2026-11-29"], get=get) == [NIGHT]
    assert "2026-11-29: failed, ConnectionError: down" in capsys.readouterr().out
