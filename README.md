# NBA Stat Tracker

[![Tests](https://github.com/chuckstew460-collab/nba-stat-tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/chuckstew460-collab/nba-stat-tracker/actions/workflows/tests.yml)
[![Daily pipeline](https://github.com/chuckstew460-collab/nba-stat-tracker/actions/workflows/daily.yml/badge.svg)](https://github.com/chuckstew460-collab/nba-stat-tracker/actions/workflows/daily.yml)

**Live site:** https://chuckstew460-collab.github.io/nba-stat-tracker/

Every day, on its own, this tool downloads the season stats of every NBA player
and team, the standings, and every game's box score from ESPN. It adds the
stats to a history with one row per item per day, opens a GitHub Issue with
last night's games, top performers and the biggest moves, and publishes a
website. The site shows last night's final scores, the **player of the night**
and the top performers (for any night of the season), a **POTN history** of
every night's winner, the league leaders, who's hot and cold, the standings, a
page for every player and team, a head-to-head comparison, and trends across
the history, in a holiday look from Nov 20 to Jan 6.

Unofficial fan project; not affiliated with the NBA or ESPN.

## Items and sources

**Items** are every NBA player who has played in the current regular season
(about 480 by late November, more as players make their debuts) plus all 30 teams.
The source updates their numbers after every game night.

| Source | URL | Format | Items | What is kept |
|---|---|---|---|---|
| `espn_players` | `https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&limit=1000&page=1` | JSON | every player with a game this season | The raw answer is saved whole. The build keeps each player's ID, name, team, position, per-game averages and season totals (the player columns below). It drops the rest: headshots, links, ranks, fouls, technicals and ejections. |
| `espn_teams` | `https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byteam?region=us&lang=en&contentorigin=espn&limit=50` | JSON | the 30 teams | The raw answer is saved whole. The build keeps the team's own per-game averages and season totals, and from the opponents' split what the team allowed (the `opp_*` columns). It drops the differentials, logos and ranks. |
| `espn_standings` | `https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?region=us&lang=en&contentorigin=espn` | JSON | the 30 teams | The raw answer is saved whole. The build keeps each team's conference, wins, losses, playoff seed, games behind and streak, and **adds them to that team's `espn_teams` row** for the day (it makes no rows of its own). It drops home/road splits, records against divisions and conferences, and logos. Started 2026-11-30; earlier days have empty standings columns. |

All three are public endpoints that answer a plain GET with no login or key. Each
source is **one request a day**.

**Box scores** come from two more public ESPN endpoints, night by night (a
night is a US date): the scoreboard,
`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=YYYYMMDD`,
lists the night's games with both teams, home and away, the final score and
each team's record; the summary of each finished game,
`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=<game id>`,
holds its box score. `tracker/boxscores.py` saves the scoreboard's games and each
summary's header and box score (it drops the play-by-play and the rest, about
90% of a summary) to `data/games/<night>.json.gz`. Every night since opening
night (2026-10-20) is saved; preseason and All-Star games are left out. `isqualified=false` makes ESPN list every
player, not just those meeting its leaderboard minimums. `limit=1000` puts the
whole league on one page; the converter refuses an answer that says there is a
second page.

**Item key (`item_id`).** `player-<ESPN athlete id>` for players (for example
`player-3945274` is Luka Dončić). `team-<ESPN team abbreviation>` for teams (for
example `team-LAL`, `team-GS`). The ESPN athlete ID never changes, even when a
player is traded, so the same player lines up day after day.

## Data files

These files live at fixed paths, and the pipeline commits them every day.

### `data/history.csv`

One row per item per day, sorted by `date`, then `item_id`. A value the source
does not report for an item on a day is left empty.

| Column | Meaning | Unit |
|---|---|---|
| `date` | UTC date of the run that fetched the row | `YYYY-MM-DD` |
| `item_id` | the item's key (see above) | text |
| `item` | player name, or team name (for example `Los Angeles Lakers`) | text |
| `source` | the source the row came from: `espn_players` or `espn_teams` (standings fill team rows but are never a row's source) | text |
| `kind` | `player` or `team` | text |
| `team` | the player's team, or the team itself, as ESPN's abbreviation (`LAL`, `NY`, `UTAH`, …) | text |
| `position` | player position: `G`, `F` or `C` (empty for teams) | text |
| `games` | games played this season | games |
| `minutes` | minutes per game (empty for teams) | minutes per game |
| `points` | points per game | points per game |
| `rebounds` | rebounds per game | rebounds per game |
| `assists` | assists per game | assists per game |
| `steals` | steals per game | steals per game |
| `blocks` | blocks per game | blocks per game |
| `turnovers` | turnovers per game | turnovers per game |
| `fg_pct` | field goal percentage (empty with no field goal attempts) | percent, 0–100 |
| `fg3_pct` | 3-point percentage (empty with no 3-point attempts) | percent, 0–100 |
| `ft_pct` | free throw percentage (empty with no free throw attempts) | percent, 0–100 |
| `fgm` | field goals made this season | count |
| `fga` | field goals attempted this season | count |
| `fg3m` | 3-pointers made this season | count |
| `fg3a` | 3-pointers attempted this season | count |
| `ftm` | free throws made this season | count |
| `fta` | free throws attempted this season | count |
| `double_doubles` | double-doubles this season (empty for teams) | count |
| `triple_doubles` | triple-doubles this season (empty for teams) | count |
| `minutes_total` | minutes played this season (empty for teams) | minutes |
| `points_total` | points this season | count |
| `rebounds_total` | rebounds this season | count |
| `assists_total` | assists this season | count |
| `steals_total` | steals this season | count |
| `blocks_total` | blocks this season | count |
| `turnovers_total` | turnovers this season | count |
| `oreb` | offensive rebounds this season (teams only) | count |
| `opp_points` | points allowed per game (teams only) | points per game |
| `opp_points_total` | points allowed this season (teams only) | count |
| `opp_fgm`, `opp_fga` | field goals made / attempted by the team's opponents this season (teams only) | count |
| `opp_fg3m`, `opp_fg3a` | 3-pointers made / attempted by its opponents (teams only) | count |
| `opp_fta` | free throws attempted by its opponents (teams only) | count |
| `opp_oreb`, `opp_turnovers` | its opponents' offensive rebounds and turnovers (teams only) | count |
| `conference` | `East` or `West` (teams only, from `espn_standings`) | text |
| `wins`, `losses` | the team's record (teams only, from `espn_standings`) | games |
| `seed` | place in its conference, 1–15 (teams only, from `espn_standings`) | rank |
| `games_behind` | games behind the conference leader; 0 for the leader (teams only, from `espn_standings`) | games |
| `streak` | current streak: `3` is three straight wins, `-2` two straight losses (teams only, from `espn_standings`) | games |

The season totals are what make single games visible (see "Box scores" below):
between two days, the difference of a player's totals is what he did in between.

Per-game averages and percentages are written with one decimal place, the
precision ESPN shows. Counts are whole numbers. ESPN reports a percentage of
0.0 for a player with no attempts, but that would read as "missed every shot",
so it is left empty.

### `data/status.json`

Describes the latest run.

| Key | Meaning |
|---|---|
| `run_time` | UTC time of the latest run (`YYYY-MM-DDTHH:MM:SSZ`) |
| `run_date` | its UTC date |
| `first_run_date` | date of the earliest raw file |
| `days_with_success` | number of different dates with a raw file |
| `items` | number of items (rows) in the latest run |
| `new_today` | number of items that appeared since their source's previous run |
| `gone_today` | number of items that disappeared since their source's previous run |
| `sources` | one entry per source: `name`, `ok` (true/false), `count` (items), `format`, `error` |
| `previous` | each source's previous run date (what "since the previous run" compares with) |
| `new_items`, `gone_items` | the items behind `new_today` and `gone_today` |

The pipeline also writes `data/raw/<date>/<source>.json.gz`, the answers exactly
as ESPN sent them, gzip-compressed. It records every source's result, success or
failure, in `data/runs/<date>.json`.

### `data/nights.json` and `data/nights/<night>.json`

Built from `data/games/` alone by `python -m tracker.nights`. `nights.json` has
one entry per night, oldest first: `night` (the US date), `games` (each with
`id`, `tip` (UTC), `final`, `status` such as `Final` or `Final/OT`, and `away`
and `home`, each `team`, `score`, `win`, `record`), `players` (how many
played), `potn` (the player of the night's line), `top` (the 10 best lines),
`bests` and `milestones`. `nights/<night>.json` has every player line of that
night, best EFF first. A **line** is one player's box score in one game:
`item_id`, `item` (name), `team`, `opp`, `home`, `win`, `game`, `starter`,
`minutes`, `points`, `rebounds`, `oreb`, `dreb`, `assists`, `steals`, `blocks`,
`turnovers`, `fouls`, `fgm`, `fga`, `fg3m`, `fg3a`, `ftm`, `fta`,
`plus_minus`, `eff` and `tags` (milestones). Players who did not play have no line.

## The move rule

**Previous run.** Each source has its own previous run: the latest earlier date
on which that source has rows. Items are compared only within their own source.
If a source failed yesterday, it is compared with the last day it worked, and a
source that failed today makes nothing "gone".

**Move.** An item's move is its **points per game now minus its points per game
at the previous run**, rounded to 0.1. Two kinds of item are left out: those
with **fewer than 5 games** played now, because one game swings a short average
too much, and moves of 0. Moves are ranked by size (absolute value), largest
first, with ties broken by `item_id`.

**The daily issue** is titled with the run date. It starts with **last night**
(the US night before the run date) from ESPN's box scores: the final scores
(away @ home, winner in bold, closest first), the **player of the night**, the
night's **best** in points, rebounds, assists, threes, steals and blocks, every
milestone, and the **top 10 performers** by EFF with their game (see "Top
performers" below). If that night had no games, or its box scores aren't in
yet, it shows the latest night with games and says so. Then the **15 largest moves** with the old and
new points per game and the games played on each date. It also lists every item
that appeared or disappeared, each source's status, and the current leader in
each category. It is opened every day, even with no changes, and the previous
day's issue is closed.

The Today page's "biggest moves" table uses the same rule. It can switch to any
other stat, or to players or teams only.

**Appeared / disappeared.** An item appears when its source lists it and did not
list it at the source's previous run. That is usually a player's first game of
the season. It disappears when its source stops listing it. Nothing appears on a
source's first run.

## Leader rules (Today page, issue, Trends)

Leaders follow the NBA's qualification rules, prorated to the games played so far:

- **Per-game stats** (points, rebounds, assists, steals, blocks): the player has
  played in at least **70%** of his team's games (the NBA's 58-of-82 rule).
- **FG%**: at least **300 field goals made per 82 team games**, prorated.
- **3P%**: at least **82 threes made per 82 team games**, prorated.
- **FT%**: at least **125 free throws made per 82 team games**, prorated.

A team's games come from its `espn_teams` row. On a day without one, they come
from the most games any of its players has played.

## Box scores, form and the other derived numbers

Every rule here is in `assets/js/stats.js` (the site) and, for game logs,
`tracker/games.py`; `tests/test_site_numbers.py` checks the two agree. The
nights (last night, top performers, the player of the night) come from ESPN's
real box scores instead, built in `tracker/nights.py`.

**Top performers and the player of the night.** Each player line of a night
carries its efficiency rating, **EFF** (the NBA's formula): points + rebounds +
assists + steals + blocks − missed field goals − missed free throws −
turnovers. A night's top performers are its lines by EFF (high first), then
points, then `item_id`; the first is the **player of the night**. The night's
**bests** are, for points, rebounds, assists, threes, steals and blocks, every
line with the night's highest value (ties are all listed).

**Game logs (player and team pages).** Between an item's row on a day and
its row at the previous run, if its games played went up by **exactly one**, the
difference of every season total is that one game: minutes, points, rebounds,
assists, steals, blocks, turnovers and the shooting counts. If games went up by
two or more (a missed run), the games can't be told apart and no line is made;
the page and issue say how many players that hit. A player who first appears with
exactly 1 game gets a line from his totals alone (a season debut). A game log
only covers games since tracking began (2026-11-18).

**Milestones** on a line: 50-point game, 40-point game, triple-double (10+ in
three of points, rebounds, assists, steals, blocks), 20+ rebounds, 15+ assists,
8+ threes, 5+ blocks, 5+ steals.

**Game log results (team pages).** A team's line is the points it scored and
allowed in the game. Two teams whose lines mirror each other (A scored what B
allowed, and B what A allowed) played each other; the pairing is kept only when
it is the only one possible.

**Recent form ("Who's hot").** For a player averaging 20+ minutes: the base is
his latest earlier row with at most (games now − 5) games. Recent = (totals now −
totals at the base) ÷ the games in between (usually 5); before = totals at the
base ÷ games at the base, which must be at least 5. Hot and cold rank recent
points per game minus before.

**Derived stats**, from each row's season totals:

| Stat | Formula |
|---|---|
| True shooting % | 100 × points ÷ (2 × (FGA + 0.44 × FTA)) |
| Effective FG % | 100 × (FGM + 0.5 × 3PM) ÷ FGA |
| Share of shots that are threes, FT rate | 100 × 3PA ÷ FGA, 100 × FTA ÷ FGA |
| Assists per turnover | assists ÷ turnovers |
| Per 36 minutes (players) | 36 × total ÷ minutes |
| Possessions (teams) | ½ × ((FGA + 0.44 × FTA − OREB + TOV) + the same for its opponents) |
| Offensive / defensive rating | 100 × points scored / allowed ÷ possessions |
| Net rating, pace, margin | ORTG − DRTG; possessions ÷ games; (points − points allowed) ÷ games |
| Win % | W ÷ (W + L) |

**Percentiles** (player pages, Compare) are among *rotation players*: half their
team's games or more and 15+ minutes a game (by position on player pages, the
whole league on Compare). A player's percentile is the share of that group below
him, ties counting half. **On pace** is a season total ÷ team games × 82; a
team's wins on pace are its win % × 82.

## Pipeline

`.github/workflows/daily.yml` runs **every hour** (at :17). NBA games finish
by about 07:00 UTC. GitHub starts this repo's scheduled runs 6 to 11 hours late
and sometimes drops them, so a few fixed times a day can leave the site without
an update until the afternoon. With hourly runs, the first one that starts
after 08:00 UTC gets the day; the others find nothing to do and stop after the
fetch step. A scheduled run (`python -m tracker.fetch --scheduled`):

- fetches nothing before **08:00 UTC**, when the previous night's games may still be on;
- leaves alone a day whose run log already has every source ok, so a run that
  starts after the next night's games tip off never replaces a clean snapshot;
- replaces the whole day when that day's run started before 08:00 UTC (a manual
  run, or one GitHub started very late), since it was taken mid-night;
- otherwise fetches only the sources the day still lacks, keeping the rest.

Box scores have their own rule (`python -m tracker.boxscores`), on every run,
scheduled or manual: "last night" is the date of (now − 8 hours) minus one
day, so a run at 08:17 UTC on Dec 2 gets Dec 1, and so does one at 23:00 UTC.
Every night from opening night to last night with no saved file is fetched,
newest first (at most 60 per run), so a missed run is made up by the next one.
A night is saved only when every game on it is over (final, or postponed and
the like); one with a game still on waits for a later run, unless it is 3 or
more days old. A night with no games is saved too. A saved night is never
fetched again (`--night YYYY-MM-DD` fetches one again).

The "Run workflow" button (a manual run) always fetches every source. Each run:

1. **Fetch** (`python -m tracker.fetch`): calls the sources and saves each
   answer to `data/raw/<date>/<source>.json.gz`. An answer must convert to at
   least 10 items to count. A source that fails (an HTTP error, a timeout, an
   HTML page, an empty or cut-off list) writes no raw file that day. The run
   carries on, and the failure is recorded in `data/runs/<date>.json`.
   1b. **Box scores** (`python -m tracker.boxscores`): saves the missing nights
   (above). When neither step saved anything, steps 2–6 are skipped.
2. **Build** (`python -m tracker.build` and `python -m tracker.nights`):
   rebuilds `data/history.csv` from the raw files and the nights from
   `data/games/` (see below).
3. **Status** (`python -m tracker.status`): writes `data/status.json`.
4. **Issue** (`python -m tracker.issue`): opens the day's issue, or updates it
   on a second run that day, and closes the previous one.
5. **Commit**: commits `data/` (raw files, box scores, run log, history,
   nights, status) to `main`.
6. **Tests**: starts the Tests workflow on the new commit.

A run that finishes and commits counts as successful, even when a source
failed. A **manual second run on the same UTC day** replaces that day's raw
files and run log, rebuilds the history and updates that day's issue, so each
day counts once.

### Building the history from the raw files

```bash
python -m tracker.build
```

The build reads every raw file, date folder by date folder and source by
source. It converts each one to the common columns (`tracker/convert.py`),
fills each team row's standings columns from that day's `espn_standings` file,
and writes the rows sorted by date, then `item_id`. It reads nothing else, so
running it again writes the same file byte for byte, and a change to a
conversion rule reaches every day of the history. The nights build works the
same way from `data/games/`. The Tests workflow rebuilds both on every push and
after every pipeline run that commits data, and fails if anything differs from
the committed files.

### Running it yourself

```bash
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m tracker.run                  # fetch + box scores + build + nights + status
python -m tracker.run --skip-fetch     # rebuild history, nights and status from the saved files
python -m tracker.boxscores --night 2026-11-30   # fetch one night's box scores again
python -m tracker.issue --dry-run      # print the day's issue instead of posting it
python -m tracker.fetch --only espn_teams   # re-fetch one source, keep the rest of the day
python -m tracker.fetch --scheduled    # what a scheduled run does (may fetch nothing)
python -m pytest                       # the test suite
```

## Site

Six pages share one navigation bar, one font pair (Barlow Condensed and
Barlow) and one set of colors, with light and dark themes. Each page loads
`data/history.csv` (Today also `data/status.json` and `data/nights.json`; POTN
only `data/nights.json`) and does every calculation in the browser. Every
player and team name links to its profile page.

- **Today** (`index.html`): **last night**, dated in every heading: the final
  scores (away @ home, each team's record, winner in bold), the **player of the
  night**, the next 6 **top performers** with their game, the night's **best**
  in six stats, every milestone, and every box score (loaded when opened, best
  EFF first). A picker steps through every game night of the season
  (`index.html?night=YYYY-MM-DD` links to one). Then the eight
  **leader boards** with each leader's headshot and change since the previous
  run, **who's hot and cold** (last 5 games vs before), the **standings** by
  conference with the playoff and play-in lines, the **biggest moves** (any stat,
  all items or players or teams), **today's run** (counts and each source's
  status), items that appeared or disappeared, and every player and team's
  latest values with their change.
- **POTN** (`potn.html`): the **Player of the Night history**. The latest
  winner; the season's count of nights, different winners, most nights and best
  EFF; who has won it most (a top 3 and a top 12, everyone in a table); the
  leader of each month; every night's winning EFF as a chart; and every Player
  of the Night, newest first, filtered by month or team (each date opens that
  night on Today).
- **Browse** (`browse.html`): the latest values of every item. Players add true
  shooting, effective FG%, shot mix, assists per turnover and per-36 numbers;
  teams add the record, points allowed, margin and ratings. Filters for kind,
  team, position, minimum games and shortlist only, plus a name search. Every
  column sorts up and down. A star saves an item to a shortlist kept in the
  browser's `localStorage`.
- **Profile** (`profile.html?id=<item_id>`): a player's season line (with how
  many times he has been Player of the Night), on-pace totals, percentiles
  among rotation players at his position, his last 5 games against before, and
  **every game this season** from the box scores: date, opponent, home or away,
  result, the full line, +/-, EFF, milestones and Player of the Night nights,
  with season highs and a points chart (it loads the nights his team played).
  A team's record, ratings with league ranks, **every result this season**
  (opponent, home or away, score, overtime) and its roster.
- **Compare** (`compare.html?a=<item_id>&b=<item_id>`): two players or two
  teams side by side on every stat, the better one in bold; for players, league
  percentiles and their recent games too.
- **Trends** (`trends.html`) is a report on the history. An explorer charts any
  stat over the days for up to 8 chosen items (your shortlist, or the current
  top 5). A **replay** animates the top 10 scorers day by day (play, or drag the
  slider). Seven findings follow, each with a heading that states it, a
  paragraph with the numbers and how they are computed, a chart, and a table of
  the numbers:
  1. the scoring race: each day's qualified points leader, and the top 5 over time
  2. the biggest risers and fallers in points per game, first day vs latest day
  3. the day with the biggest one-day move under the move rule
  4. league 3-point shooting: sum of threes made ÷ sum of attempts over the team rows, by day
  5. team scoring: every team's points per game on the latest day
  6. volume vs efficiency: points per game against true shooting for qualified players
  7. team offense vs defense: offensive against defensive rating, each team shown by its logo

  `tests/test_site_numbers.py` runs the site's own `assets/js/stats.js` under
  Node on `data/history.csv` and checks every number against the same
  calculation done in Python, on every push and after every pipeline run that commits data.

**Headshots and logos** load from ESPN's image server
(`a.espncdn.com/combiner/i`, resized there to about 30 KB a headshot). A
missing one falls back to initials or the team abbreviation.

**Holiday decorations.** From Nov 20 to Jan 6 the site wears a Christmas look:
falling snow behind the cards, string lights under the nav bar, a decorated tree
(with basketball ornaments) and a countdown to the NBA's Christmas Day games on
Today, a treeline above the footer, and Santa hats on the night's top 3
performers, the players of the night, each category leader and the hottest
player. The rebounds, steals and blocks leaders (on the leader boards and
the night's bests) wear a green, crooked-tipped Grinch hat instead: they're
the ones taking things. The snowflake button in the nav
turns it on or off, and the choice is saved in the browser. Chart colors and the
good/bad arrows stay the same either way, and the snow and twinkling stop for
people who ask their system for reduced motion.

**Installable and offline.** `manifest.webmanifest` and the service worker
`sw.js` make the site installable as an app; Chrome and Edge show an
"Install app" button. Online, every page and data file comes from the network,
and a copy is kept. Offline, the kept copies are served, so the site still opens
and shows the last data it loaded. Headshots and logos are kept in a separate
cache, newest 400.

## Every file

| File | What it does |
|---|---|
| `tracker/config.py` | the three sources (URL, query, format), paths, the repository and site URLs, the 10-item minimum, the 08:00 UTC settle hour, the box score endpoints, opening night and the per-run night limit |
| `tracker/fetch.py` | step 1: calls each source, saves raw files, records every result in the run log; the scheduled-run rules |
| `tracker/convert.py` | one converter per source: raw bytes → rows with the common columns; the column list; which source merges into which |
| `tracker/boxscores.py` | step 1b: saves each night's scoreboard and box scores to `data/games/` |
| `tracker/build.py` | step 2: builds `data/history.csv` from the raw files (standings merged into team rows); reads it back |
| `tracker/nights.py` | step 2b: builds `data/nights.json` and `data/nights/` from `data/games/`: player lines, EFF, top performers, the player of the night, bests, milestones |
| `tracker/moves.py` | previous run per source, appeared/gone items, the move rule, leader qualification |
| `tracker/games.py` | game logs from the change in season totals, the milestone rules, team results paired by mirrored lines |
| `tracker/status.py` | step 3: writes `data/status.json` |
| `tracker/issue.py` | step 4: renders the daily issue; opens/updates it and closes the previous one |
| `tracker/run.py` | runs steps 1–4 in one command |
| `tests/fixtures/espn_night.json` | two games of a real saved night (2026-11-30), trimmed, for the box score and nights tests |
| `tests/test_boxscores.py` | which night is last night, missing nights, saving a night, games not over yet, postponed games, preseason left out, failures |
| `tests/test_nights.py` | games with both teams, a line per player who played, EFF, top performers, bests and ties, milestones, byte-identical rebuilds |
| `tests/conftest.py` | helpers that write small ESPN-shaped raw files into a temp folder |
| `tests/fixtures/espn_players.json`, `espn_teams.json`, `espn_standings.json` | trimmed real ESPN answers used by the conversion tests |
| `tests/fixtures/make_fixtures.py` | how those fixtures were cut from a real day of raw files |
| `tests/test_convert.py` | each source converts to the common columns, values and empty cells, own and opponent splits |
| `tests/test_moves.py` | the move rule, previous run per source, appeared/gone, leader minimums |
| `tests/test_games.py` | game log lines, debuts, milestones, paired team results, last night from a history |
| `tests/test_history.py` | history logic: one row per item per day, sorting, failed sources, the standings merge, rebuilds, a second run on the same day |
| `tests/test_fetch.py` | a failing source never stops the run, raw files are byte-exact, retries, the scheduled-run rules |
| `tests/test_status_issue.py` | status keys and counts, the issue body (last night from the box scores, missing or empty nights), opening/updating/closing issues |
| `tests/test_site_numbers.py` | the site's numbers (run under Node) match Python's on `history.csv` |
| `scripts/site_numbers.mjs` | prints every number the site computes from a history file, as JSON |
| `scripts/make_icons.py` | draws the app icons |
| `.github/workflows/daily.yml` | the daily pipeline on a schedule (and a manual "Run workflow" button) |
| `.github/workflows/tests.yml` | pytest on every push and after every pipeline run that commits data, plus the history and nights rebuild check |
| `index.html`, `potn.html`, `browse.html`, `profile.html`, `compare.html`, `trends.html` | the six pages |
| `assets/js/common.js` | nav bar, theme, holiday decorations (snow, lights, trees, Santa and Grinch hats, countdown), data loading, CSV parsing, formatting, headshots and logos, the shortlist, service worker registration |
| `assets/js/stats.js` | every calculation the pages make (the same rules as `moves.py` and `games.py`), and the derived stats |
| `assets/js/charts.js` | the SVG line, bar, column and scatter charts, the scoring-race replay, percentile and head-to-head bars, tooltips and table views |
| `assets/js/today.js`, `potn.js`, `browse.js`, `profile.js`, `compare.js`, `trends.js` | one script per page |
| `assets/css/site.css` | the shared styles, light and dark, and the holiday look |
| `assets/icons/*` | app icons and favicon |
| `manifest.webmanifest` | web app manifest (name, icons, colors) |
| `sw.js` | service worker: network first, cached copy when offline; headshots and logos cache first |
| `data/history.csv` | the history (one row per item per day) |
| `data/status.json` | the latest run |
| `data/raw/<date>/<source>.json.gz` | what each source returned that day, gzip-compressed |
| `data/runs/<date>.json` | every source's result for that day's run |
| `data/games/<night>.json.gz` | one night's scoreboard and box scores from ESPN, gzip-compressed |
| `data/nights.json`, `data/nights/<night>.json` | every night's summary, and each night's player lines (built from `data/games/`) |
| `requirements.txt`, `pytest.ini` | Python dependencies and test settings |
| `.gitattributes` | keeps LF line endings so the rebuild is byte-identical on every OS |
| `.nojekyll` | serves the site as plain files on GitHub Pages |

## If a source stops working

The run keeps going and the Today page shows the source as failed. To replace
a source, add it to `SOURCES` in `tracker/config.py` with a converter in
`tracker/convert.py` and a fixture test. Keep the old converter, so the build
can still read the raw files the old source left behind.
