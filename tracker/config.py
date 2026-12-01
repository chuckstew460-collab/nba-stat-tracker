"""Sources and shared settings.

Both sources are ESPN's public stats API, which answers a plain HTTP GET with
no login or key. Each source is one request and one raw file a day.

  espn_players    every NBA player who has played this regular season (~480),
                  season totals and per-game averages
  espn_teams      all 30 teams, the same team totals and per-game averages,
                  plus what their opponents did against them
  espn_standings  all 30 teams' records: wins, losses, seed, games behind,
                  streak. It adds columns to the espn_teams rows (convert.MERGES)

The `name` is the source key used in raw file names and in the history's
`source` column. A source taken out of SOURCES must keep its converter in
convert.py, so the build can still read the raw files it left behind.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

REPO = "chuckstew460-collab/nba-stat-tracker"
REPO_URL = f"https://github.com/{REPO}"
SITE_URL = "https://chuckstew460-collab.github.io/nba-stat-tracker/"
USER_AGENT = f"nba-stat-tracker/1.0 (+{REPO_URL})"

ESPN_STATS = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics"
ESPN_STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings"

SOURCES = [
    {"name": "espn_players", "format": "json", "kind": "player",
     "url": f"{ESPN_STATS}/byathlete",
     # isqualified=false lists every player, not just those meeting ESPN's
     # leaderboard minimums; limit=1000 puts the whole league on one page.
     "params": {"region": "us", "lang": "en", "contentorigin": "espn",
                "isqualified": "false", "limit": "1000", "page": "1"}},
    {"name": "espn_teams", "format": "json", "kind": "team",
     "url": f"{ESPN_STATS}/byteam",
     "params": {"region": "us", "lang": "en", "contentorigin": "espn", "limit": "50"}},
    {"name": "espn_standings", "format": "json", "kind": "team",
     "url": ESPN_STANDINGS,
     "params": {"region": "us", "lang": "en", "contentorigin": "espn"}},
]

# A source that converts to fewer items than this is treated as failed, so a
# truncated or empty answer never wipes a day of the history.
MIN_ITEMS = 10

# A scheduled run before this UTC hour fetches nothing: the previous night's
# late games can still be on (they end by about 07:00 UTC), and a snapshot
# taken mid-night would split that night's games across two dates.
SETTLED_HOUR_UTC = 8

# Box scores (boxscores.py, nights.py). A night is a US date; ESPN's
# scoreboard takes it as dates=YYYYMMDD. The summary of one game holds its
# box score.
ESPN_SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
ESPN_SCOREBOARD = f"{ESPN_SITE}/scoreboard"
ESPN_SUMMARY = f"{ESPN_SITE}/summary"
SEASON_START = "2026-10-20"      # opening night of the 2026-27 regular season
GAME_SEASON_TYPES = {2, 3, 5}    # regular season, playoffs, play-in (not preseason)
NIGHTS_PER_RUN = 60              # most missing nights fetched in one run (newest first)
STALE_DAYS = 3                   # a night this old is saved even with a game not final
