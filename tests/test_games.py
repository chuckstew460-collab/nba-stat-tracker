"""Single games rebuilt from two days of season totals (tracker/games.py)."""
from tracker.build import build_history
from tracker.games import efficiency, game_line, last_night, night_bests, pair_games, top_performers

D1, D2, D3 = "2026-11-18", "2026-11-19", "2026-11-20"


def P(i, games, **totals):
    """A player whose season totals are given; everything else takes defaults."""
    return {"id": i, "name": f"Player {i}", "games": games, **totals}


def row(kind="player", date=D2, games=10, **cols):
    base = {"item_id": f"{kind}-1", "item": "One", "kind": kind, "team": "BOS", "position": "G", "date": date,
            "games": games, "minutes_total": 300, "points_total": 100, "rebounds_total": 50, "assists_total": 30,
            "steals_total": 10, "blocks_total": 5, "turnovers_total": 20, "fgm": 40, "fga": 90, "fg3m": 10,
            "fg3a": 30, "ftm": 10, "fta": 12, "opp_points_total": 1000}
    return {**base, **cols}


def test_one_game_between_two_rows_is_the_difference_of_the_totals():
    old = row(date=D1, games=10)
    new = row(games=11, minutes_total=336, points_total=141, rebounds_total=59, assists_total=37,
              steals_total=12, blocks_total=6, turnovers_total=23, fgm=55, fga=114, fg3m=15, fg3a=39, ftm=16, fta=18)
    g = game_line(old, new)
    assert (g["minutes"], g["points"], g["rebounds"], g["assists"]) == (36, 41, 9, 7)
    assert (g["steals"], g["blocks"], g["turnovers"]) == (2, 1, 3)
    assert (g["fgm"], g["fga"], g["fg3m"], g["fg3a"], g["ftm"], g["fta"]) == (15, 24, 5, 9, 6, 6)
    assert g["prev"] == D1 and g["date"] == D2 and g["debut"] is False
    assert g["tags"] == ["40-point game"]
    # EFF: 41 + 9 + 7 + 2 + 1 − (24 − 15) − (6 − 6) − 3
    assert g["eff"] == efficiency(g) == 48


def line(i, eff, points, **stats):
    return {"item_id": f"player-{i}", "eff": eff, "points": points, "rebounds": 0, "assists": 0, "fg3m": 0,
            "steals": 0, "blocks": 0, **stats}


def test_top_performers_go_by_eff_then_points_then_id():
    lines = [line(1, 30, 20), line(2, 35, 10), line(3, 30, 25), line(4, 30, 25), line(5, 5, 40)]
    assert [g["item_id"] for g in top_performers(lines)] == ["player-2", "player-3", "player-4", "player-1", "player-5"]
    assert len(top_performers([line(i, i, i) for i in range(15)])) == 10


def test_night_bests_keep_ties_and_skip_zeros():
    lines = [line(1, 30, 20, rebounds=12, blocks=2), line(2, 40, 31, rebounds=12), line(3, 10, 31, assists=9)]
    bests = {b["stat"]: b for b in night_bests(lines)}
    assert [g["item_id"] for g in bests["points"]["lines"]] == ["player-2", "player-3"]     # tie: higher EFF first
    assert bests["rebounds"]["value"] == 12 and len(bests["rebounds"]["lines"]) == 2
    assert bests["assists"]["lines"][0]["item_id"] == "player-3"
    assert "fg3m" not in bests and "steals" not in bests                                   # nobody had one
    assert [b["stat"] for b in night_bests(lines)] == ["points", "rebounds", "assists", "blocks"]


def test_no_line_without_exactly_one_game():
    old = row(date=D1, games=10)
    assert game_line(old, row(games=10)) is None          # didn't play
    assert game_line(old, row(games=12)) is None          # two games: can't be split
    assert game_line(old, row(games=11, points_total=None)) is None
    assert game_line(None, row(games=2)) is None          # no earlier row and more than one game


def test_a_season_debut_is_his_totals():
    g = game_line(None, row(games=1, minutes_total=22, points_total=12, rebounds_total=3, assists_total=2,
                             steals_total=1, blocks_total=0, turnovers_total=1, fgm=5, fga=9, fg3m=1, fg3a=3, ftm=1, fta=2))
    assert g["points"] == 12 and g["rebounds"] == 3 and g["debut"] is True and g["tags"] == ["Season debut"]


def test_milestones():
    old = row(date=D1, games=10, points_total=0, rebounds_total=0, assists_total=0, steals_total=0, blocks_total=0, fg3m=0)
    g = game_line(old, row(games=11, points_total=52, rebounds_total=21, assists_total=15, steals_total=5,
                             blocks_total=5, fg3m=8))
    assert g["tags"] == ["50-point game", "Triple-double", "20+ rebounds", "15+ assists", "8+ threes",
                         "5+ blocks", "5+ steals"]
    g = game_line(old, row(games=11, points_total=12, rebounds_total=10, assists_total=9, steals_total=10,
                             blocks_total=0, fg3m=0))
    assert g["tags"] == ["Triple-double", "5+ steals"]    # points, rebounds and steals in double figures


def team(abbr, pts, opp, date=D2):
    return {"item_id": f"team-{abbr}", "team": abbr, "points": pts, "opp": opp, "date": date}


def test_teams_pair_when_their_scores_mirror():
    lines = [team("BOS", 110, 102), team("NY", 102, 110), team("LAL", 99, 120), team("SA", 120, 99)]
    games = pair_games(lines)
    assert [(g["winner"]["team"], g["loser"]["team"]) for g in games] == [("BOS", "NY"), ("SA", "LAL")]


def test_an_ambiguous_score_is_left_unpaired():
    lines = [team("BOS", 110, 102), team("NY", 102, 110), team("MIA", 102, 110), team("ATL", 90, 80)]
    assert pair_games(lines) == []


def test_team_line_scores_and_result():
    old = row("team", date=D1, games=10, points_total=1100, opp_points_total=1050)
    g = game_line(old, row("team", games=11, points_total=1215, opp_points_total=1158))
    assert (g["points"], g["opp"], g["win"]) == (115, 108, True)
    assert "tags" not in g


def test_last_night_from_the_history(put, data_dir):
    put(D1, players=[P(1, 10, points_total=200), P(2, 10, points_total=150), P(3, 8, points_total=80)],
        teams=[{"abbr": "BOS", "games": 10, "points_total": 1100, "opp_points_total": 1050},
               {"abbr": "NY", "games": 10, "points_total": 1080, "opp_points_total": 1090}])
    put(D2, players=[P(1, 11, points_total=231), P(2, 10, points_total=150), P(3, 10, points_total=99),
                     P(4, 1, points_total=14)],
        teams=[{"abbr": "BOS", "games": 11, "points_total": 1212, "opp_points_total": 1155},
               {"abbr": "NY", "games": 11, "points_total": 1185, "opp_points_total": 1202}])
    night = last_night(build_history(data_dir / "raw"), D2)
    assert [(g["item_id"], g["points"]) for g in night["players"]] == [("player-1", 31), ("player-4", 14)]
    assert night["players"][1]["debut"] is True
    assert night["multi"] == 1                            # player 3 played twice
    assert [(g["winner"]["team"], g["winner"]["points"], g["loser"]["team"], g["loser"]["points"])
            for g in night["games"]] == [("BOS", 112, "NY", 105)]
    # the debut's line is his (default) season totals, a bigger stat line than player 1's 31 points
    assert [(g["item_id"], g["eff"] > night["players"][0]["eff"]) for g in night["top"]] == [("player-4", True),
                                                                                              ("player-1", False)]
    assert night["bests"][0]["stat"] == "points" and night["bests"][0]["lines"][0]["item_id"] == "player-1"
