// Every calculation the pages make from history.csv. No DOM here, so the same
// module runs in the browser and under Node (scripts/site_numbers.mjs).
// The rules match tracker/moves.py and tracker/games.py exactly; see the
// README for them in words.

export const MOVE_MIN_GAMES = 5;
export const MOVE_LIMIT = 15;
export const SEASON_GAMES = 82;
export const PER_GAME_SHARE = 0.7;
export const PCT_MINIMUMS = { fg_pct: ["fgm", 300], fg3_pct: ["fg3m", 82], ft_pct: ["ftm", 125] };

// Every numeric column of history.csv (the others stay text).
export const NUMERIC = [
  "games", "minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers",
  "fg_pct", "fg3_pct", "ft_pct", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta",
  "double_doubles", "triple_doubles",
  "minutes_total", "points_total", "rebounds_total", "assists_total", "steals_total", "blocks_total", "turnovers_total",
  "oreb", "opp_points", "opp_points_total", "opp_fgm", "opp_fga", "opp_fg3m", "opp_fg3a", "opp_fta", "opp_oreb", "opp_turnovers",
  "wins", "losses", "seed", "games_behind", "streak",
];

// Stats the pages show and let you pick: columns of history.csv, plus the
// ones derived from them (derived: true; see derive()). kind limits a stat to
// players or teams.
export const STATS = [
  { key: "points", label: "Points per game", short: "PTS", digits: 1 },
  { key: "rebounds", label: "Rebounds per game", short: "REB", digits: 1 },
  { key: "assists", label: "Assists per game", short: "AST", digits: 1 },
  { key: "steals", label: "Steals per game", short: "STL", digits: 1 },
  { key: "blocks", label: "Blocks per game", short: "BLK", digits: 1 },
  { key: "turnovers", label: "Turnovers per game", short: "TOV", digits: 1, lowerIsBetter: true },
  { key: "fg_pct", label: "Field goal %", short: "FG%", digits: 1, pct: true },
  { key: "fg3_pct", label: "3-point %", short: "3P%", digits: 1, pct: true },
  { key: "ft_pct", label: "Free throw %", short: "FT%", digits: 1, pct: true },
  { key: "ts_pct", label: "True shooting %", short: "TS%", digits: 1, pct: true, derived: true },
  { key: "efg_pct", label: "Effective field goal %", short: "eFG%", digits: 1, pct: true, derived: true },
  { key: "fg3a_share", label: "Share of shots that are threes", short: "3PA%", digits: 1, pct: true, derived: true },
  { key: "ft_rate", label: "Free throw rate (FTA per 100 shots)", short: "FTr", digits: 1, derived: true },
  { key: "ast_to", label: "Assists per turnover", short: "AST/TO", digits: 1, derived: true },
  { key: "pts36", label: "Points per 36 minutes", short: "PTS/36", digits: 1, derived: true, kind: "player" },
  { key: "reb36", label: "Rebounds per 36 minutes", short: "REB/36", digits: 1, derived: true, kind: "player" },
  { key: "ast36", label: "Assists per 36 minutes", short: "AST/36", digits: 1, derived: true, kind: "player" },
  { key: "minutes", label: "Minutes per game", short: "MIN", digits: 1, kind: "player" },
  { key: "games", label: "Games played", short: "G", digits: 0 },
  { key: "wins", label: "Wins", short: "W", digits: 0, kind: "team" },
  { key: "losses", label: "Losses", short: "L", digits: 0, kind: "team", lowerIsBetter: true },
  { key: "win_pct", label: "Win %", short: "PCT", digits: 3, kind: "team", derived: true },
  { key: "games_behind", label: "Games behind the conference leader", short: "GB", digits: 1, kind: "team", lowerIsBetter: true },
  { key: "streak", label: "Streak (+ wins, − losses)", short: "STRK", digits: 0, kind: "team" },
  { key: "opp_points", label: "Points allowed per game", short: "OPP", digits: 1, kind: "team", lowerIsBetter: true },
  { key: "margin", label: "Point margin per game", short: "+/−", digits: 1, kind: "team", signed: true, derived: true },
  { key: "ortg", label: "Offensive rating (points per 100 possessions)", short: "ORTG", digits: 1, kind: "team", derived: true },
  { key: "drtg", label: "Defensive rating (points allowed per 100 possessions)", short: "DRTG", digits: 1, kind: "team", lowerIsBetter: true, derived: true },
  { key: "net_rtg", label: "Net rating (ORTG − DRTG)", short: "NET", digits: 1, kind: "team", signed: true, derived: true },
  { key: "pace", label: "Possessions per game", short: "PACE", digits: 1, kind: "team", derived: true },
  { key: "opp_fg_pct", label: "Opponents' field goal %", short: "OFG%", digits: 1, pct: true, kind: "team", lowerIsBetter: true, derived: true },
  { key: "opp_fg3_pct", label: "Opponents' 3-point %", short: "O3P%", digits: 1, pct: true, kind: "team", lowerIsBetter: true, derived: true },
  { key: "fgm", label: "Field goals made (season)", short: "FGM", digits: 0 },
  { key: "fga", label: "Field goals attempted (season)", short: "FGA", digits: 0 },
  { key: "fg3m", label: "3-pointers made (season)", short: "3PM", digits: 0 },
  { key: "fg3a", label: "3-pointers attempted (season)", short: "3PA", digits: 0 },
  { key: "ftm", label: "Free throws made (season)", short: "FTM", digits: 0 },
  { key: "fta", label: "Free throws attempted (season)", short: "FTA", digits: 0 },
  { key: "points_total", label: "Points (season)", short: "PTS tot", digits: 0 },
  { key: "rebounds_total", label: "Rebounds (season)", short: "REB tot", digits: 0 },
  { key: "assists_total", label: "Assists (season)", short: "AST tot", digits: 0 },
  { key: "double_doubles", label: "Double-doubles (season)", short: "DD", digits: 0, kind: "player" },
  { key: "triple_doubles", label: "Triple-doubles (season)", short: "TD", digits: 0, kind: "player" },
];
export const STAT = Object.fromEntries(STATS.map((s) => [s.key, s]));
export const statsFor = (kind) => STATS.filter((s) => !kind || !s.kind || s.kind === kind);
export const LEADER_STATS = ["points", "rebounds", "assists", "steals", "blocks", "fg_pct", "fg3_pct", "ft_pct"];

// Plain code-point order, the same as Python's string sort (never localeCompare).
export const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const round1 = (x) => Math.round(x * 10) / 10;
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : round1(x));
const has = (...xs) => xs.every((x) => x != null);

// ------------------------------------------------------------------ parsing
export function toRows(records) {
  // records: [{column: text}] straight from the CSV
  return records.map((r) => {
    const row = { ...r };
    for (const k of NUMERIC) row[k] = r[k] === "" || r[k] == null ? null : Number(r[k]);
    return derive(row);
  });
}

// ------------------------------------------------------------------ derived stats
// Every derived stat comes from the season totals of the same row, rounded
// to 0.1 (win % to 0.001); empty when a needed column is empty or a divisor is 0.
//   ts_pct      100 × PTS ÷ (2 × (FGA + 0.44 × FTA))     true shooting
//   efg_pct     100 × (FGM + 0.5 × 3PM) ÷ FGA            effective FG%
//   fg3a_share  100 × 3PA ÷ FGA;  ft_rate  100 × FTA ÷ FGA
//   ast_to      AST ÷ TOV;  pts36 / reb36 / ast36  36 × total ÷ minutes (players)
// Teams: possessions = ½ × (own + opponents'), each FGA + 0.44 × FTA − OREB + TOV
//   ortg / drtg  100 × points scored / allowed ÷ possessions;  net_rtg = ortg − drtg
//   pace = possessions ÷ games;  margin = (points − points allowed) ÷ games
//   win_pct = W ÷ (W + L);  opp_fg_pct, opp_fg3_pct from the opponents' makes and attempts
const possessions = (fga, fta, oreb, tov) => fga + 0.44 * fta - oreb + tov;
export function derive(r) {
  const shots = has(r.fga, r.fta) ? 2 * (r.fga + 0.44 * r.fta) : 0;
  r.ts_pct = has(r.points_total) && shots ? r1((100 * r.points_total) / shots) : null;
  r.efg_pct = has(r.fgm, r.fg3m) && r.fga ? r1((100 * (r.fgm + 0.5 * r.fg3m)) / r.fga) : null;
  r.fg3a_share = has(r.fg3a) && r.fga ? r1((100 * r.fg3a) / r.fga) : null;
  r.ft_rate = has(r.fta) && r.fga ? r1((100 * r.fta) / r.fga) : null;
  r.ast_to = has(r.assists_total) && r.turnovers_total ? r1(r.assists_total / r.turnovers_total) : null;
  const per36 = (total) => (r.kind === "player" && has(total) && r.minutes_total ? r1((36 * total) / r.minutes_total) : null);
  r.pts36 = per36(r.points_total);
  r.reb36 = per36(r.rebounds_total);
  r.ast36 = per36(r.assists_total);
  r.ortg = r.drtg = r.net_rtg = r.pace = r.margin = null;
  if (r.kind === "team") {
    if (has(r.fga, r.fta, r.oreb, r.turnovers_total, r.opp_fga, r.opp_fta, r.opp_oreb, r.opp_turnovers,
            r.points_total, r.opp_points_total)) {
      const poss = 0.5 * (possessions(r.fga, r.fta, r.oreb, r.turnovers_total)
                          + possessions(r.opp_fga, r.opp_fta, r.opp_oreb, r.opp_turnovers));
      if (poss > 0) {
        const o = (100 * r.points_total) / poss, d = (100 * r.opp_points_total) / poss;
        r.ortg = r1(o);
        r.drtg = r1(d);
        r.net_rtg = r1(o - d);
        r.pace = r.games ? r1(poss / r.games) : null;
      }
    }
    if (has(r.points_total, r.opp_points_total) && r.games) r.margin = r1((r.points_total - r.opp_points_total) / r.games);
  }
  r.win_pct = has(r.wins, r.losses) && r.wins + r.losses > 0 ? Math.round((1000 * r.wins) / (r.wins + r.losses)) / 1000 : null;
  r.opp_fg_pct = has(r.opp_fgm) && r.opp_fga ? r1((100 * r.opp_fgm) / r.opp_fga) : null;
  r.opp_fg3_pct = has(r.opp_fg3m) && r.opp_fg3a ? r1((100 * r.opp_fg3m) / r.opp_fg3a) : null;
  return r;
}

// ------------------------------------------------------------------ dates
export function datesOf(rows) {
  return [...new Set(rows.map((r) => r.date))].sort();
}
export function byDate(rows) {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.date)) m.set(r.date, []);
    m.get(r.date).push(r);
  }
  return m;
}

// ------------------------------------------------------------------ previous run, new/gone, moves
// For each source with rows on `day`: the latest earlier date with rows from it.
export function previousDates(rows, day) {
  const prev = {};
  for (const r of rows) if (r.date === day) prev[r.source] = null;
  for (const r of rows) {
    if (r.source in prev && r.date < day && (prev[r.source] === null || r.date > prev[r.source])) {
      prev[r.source] = r.date;
    }
  }
  return prev;
}

export function compare(rows, day) {
  const previous = previousDates(rows, day);
  const now = new Map();
  const before = new Map();
  for (const r of rows) {
    if (r.date === day) now.set(r.item_id, r);
    else if (previous[r.source] === r.date) before.set(r.item_id, r);
  }
  const hadPrev = new Set(Object.keys(previous).filter((s) => previous[s]));
  const nowIds = [...now.keys()].sort(cmpStr);
  const pairs = nowIds.filter((id) => before.has(id)).map((id) => [before.get(id), now.get(id)]);
  const appeared = nowIds.filter((id) => !before.has(id) && hadPrev.has(now.get(id).source)).map((id) => now.get(id));
  const gone = [...before.keys()].sort(cmpStr).filter((id) => !now.has(id)).map((id) => before.get(id));
  return { day, previous, pairs, appeared, gone };
}

export function moves(cmp, stat = "points", { minGames = MOVE_MIN_GAMES, limit = MOVE_LIMIT, kind = null } = {}) {
  const out = [];
  for (const [old, cur] of cmp.pairs) {
    if (kind && cur.kind !== kind) continue;
    if ((cur.games || 0) < minGames) continue;
    const a = old[stat], b = cur[stat];
    if (a == null || b == null) continue;
    const change = round1(b - a);
    if (change === 0) continue;
    out.push({ item_id: cur.item_id, item: cur.item, kind: cur.kind, team: cur.team, position: cur.position,
               old: a, new: b, change, old_date: old.date, old_games: old.games, new_games: cur.games });
  }
  out.sort((x, y) => Math.abs(y.change) - Math.abs(x.change) || cmpStr(x.item_id, y.item_id));
  return limit ? out.slice(0, limit) : out;
}

// Change in every numeric column since the item's previous run: {item_id: {stat: change}}
export function changes(cmp) {
  const out = {};
  for (const [old, cur] of cmp.pairs) {
    const d = {};
    for (const k of NUMERIC) {
      d[k] = old[k] == null || cur[k] == null ? null : round1(cur[k] - old[k]);
    }
    out[cur.item_id] = d;
  }
  return out;
}

// ------------------------------------------------------------------ leaders
export function teamGames(dayRows) {
  const games = {};
  for (const r of dayRows) if (r.kind === "team" && r.games != null) games[r.team] = r.games;
  const fallback = {};
  for (const r of dayRows) {
    if (r.kind === "player" && r.team && r.games != null) fallback[r.team] = Math.max(fallback[r.team] || 0, r.games);
  }
  for (const [t, g] of Object.entries(fallback)) if (!(t in games)) games[t] = g;
  return games;
}

export function qualifies(row, stat, tg) {
  const g = tg[row.team] || row.games || 0;
  if (stat in PCT_MINIMUMS) {
    const [col, seasonTotal] = PCT_MINIMUMS[stat];
    return (row[col] || 0) >= (seasonTotal / SEASON_GAMES) * g;
  }
  return (row.games || 0) >= PER_GAME_SHARE * g;
}

// What a player needs to qualify, in words, for a team with g games.
export function minimumText(stat, g) {
  if (stat in PCT_MINIMUMS) {
    const [col, total] = PCT_MINIMUMS[stat];
    const name = { fgm: "field goals", fg3m: "threes", ftm: "free throws" }[col];
    return `at least ${Math.ceil((total / SEASON_GAMES) * g - 1e-9)} ${name} made`;
  }
  return `at least ${Math.ceil(PER_GAME_SHARE * g - 1e-9)} games`;
}

export function leaders(dayRows, stat, n = 5, tg = teamGames(dayRows)) {
  const pool = dayRows.filter((r) => r.kind === "player" && r[stat] != null && qualifies(r, stat, tg));
  pool.sort((a, b) => b[stat] - a[stat] || cmpStr(a.item_id, b.item_id));
  return n ? pool.slice(0, n) : pool;
}

// ------------------------------------------------------------------ trends (findings)
// 1. Scoring race: the qualified points leader on every date.
export function scoringRace(rows) {
  const days = byDate(rows);
  const perDay = [];
  for (const d of [...days.keys()].sort()) {
    const top = leaders(days.get(d), "points", 1)[0];
    if (top) perDay.push({ date: d, item_id: top.item_id, item: top.item, team: top.team, points: top.points });
  }
  const last = perDay[perDay.length - 1] || null;
  const daysLed = last ? perDay.filter((p) => p.item_id === last.item_id).length : 0;
  // current top five, with their points per game on every date
  const latest = last ? days.get(last.date) : [];
  const top5 = leaders(latest, "points", 5);
  return { perDay, last, daysLed, totalDays: perDay.length, top5 };
}

// 2. Risers and fallers: points per game on the latest date minus on the first
//    date in the history, players on both dates with at least 5 games on both.
export function risersFallers(rows, stat = "points", minGames = MOVE_MIN_GAMES) {
  const ds = datesOf(rows);
  if (ds.length < 2) return { first: ds[0] || null, last: ds[0] || null, list: [] };
  const first = ds[0], last = ds[ds.length - 1];
  const a = new Map(), list = [];
  for (const r of rows) if (r.date === first && r.kind === "player") a.set(r.item_id, r);
  for (const r of rows) {
    if (r.date !== last || r.kind !== "player") continue;
    const o = a.get(r.item_id);
    if (!o || o[stat] == null || r[stat] == null) continue;
    if ((o.games || 0) < minGames || (r.games || 0) < minGames) continue;
    list.push({ item_id: r.item_id, item: r.item, team: r.team, old: o[stat], new: r[stat],
                change: round1(r[stat] - o[stat]), old_games: o.games, new_games: r.games });
  }
  list.sort((x, y) => y.change - x.change || cmpStr(x.item_id, y.item_id));
  return { first, last, list };
}

// 3. Biggest move of each day (the move rule), and the day with the biggest.
export function dailyMoves(rows) {
  const ds = datesOf(rows);
  const perDay = [];
  for (const d of ds.slice(1)) {
    const cmp = compare(rows, d);
    const all = moves(cmp, "points", { limit: null, kind: "player" });
    const played = cmp.pairs.filter(([o, n]) => n.kind === "player" && (n.games || 0) > (o.games || 0)).length;
    perDay.push({ date: d, top: all[0] || null, movers: all.length, played });
  }
  let best = null;
  for (const p of perDay) {
    if (p.top && (!best || Math.abs(p.top.change) > Math.abs(best.top.change))) best = p;
  }
  return { perDay, best };
}

// 4. League shooting from the team rows: sum of makes / sum of attempts.
export function leagueShooting(rows) {
  const out = [];
  for (const [d, list] of [...byDate(rows)].sort((x, y) => cmpStr(x[0], y[0]))) {
    const teams = list.filter((r) => r.kind === "team");
    if (!teams.length) continue;
    const sum = (k) => teams.reduce((s, r) => s + (r[k] || 0), 0);
    const games = sum("games");
    out.push({
      date: d, teams: teams.length,
      fg3m: sum("fg3m"), fg3a: sum("fg3a"), fgm: sum("fgm"), fga: sum("fga"), games,
      fg3_pct: sum("fg3a") ? round1((100 * sum("fg3m")) / sum("fg3a")) : null,
      fg_pct: sum("fga") ? round1((100 * sum("fgm")) / sum("fga")) : null,
      fg3a_per_game: games ? round1(sum("fg3a") / games) : null,
    });
  }
  return out;
}

// 5. Team offenses on the latest date with team rows, best to worst.
export function teamScoring(rows) {
  const ds = datesOf(rows.filter((r) => r.kind === "team"));
  const last = ds[ds.length - 1];
  if (!last) return { date: null, list: [] };
  const list = rows.filter((r) => r.date === last && r.kind === "team" && r.points != null)
    .sort((a, b) => b.points - a.points || cmpStr(a.item_id, b.item_id));
  const first = ds[0];
  const firstPts = new Map(rows.filter((r) => r.date === first && r.kind === "team").map((r) => [r.item_id, r.points]));
  return { date: last, first, list: list.map((r) => ({ item_id: r.item_id, item: r.item, team: r.team,
    points: r.points, games: r.games, first: firstPts.get(r.item_id) ?? null })) };
}

// ------------------------------------------------------------------ single games (same rules as tracker/games.py)
// Between two rows of an item whose games played went up by exactly one, the
// difference of the season totals is that game's box score.
export const LINE_COLUMNS = {
  minutes: "minutes_total", points: "points_total", rebounds: "rebounds_total", assists: "assists_total",
  steals: "steals_total", blocks: "blocks_total", turnovers: "turnovers_total",
  fgm: "fgm", fga: "fga", fg3m: "fg3m", fg3a: "fg3a", ftm: "ftm", fta: "fta",
};
export const TEAM_LINE_COLUMNS = { points: "points_total", opp: "opp_points_total" };
const triple = (g) => [g.points, g.rebounds, g.assists, g.steals, g.blocks].filter((v) => v >= 10).length >= 3;
export const MILESTONES = [
  ["50-point game", (g) => g.points >= 50],
  ["40-point game", (g) => g.points >= 40 && g.points < 50],
  ["Triple-double", triple],
  ["20+ rebounds", (g) => g.rebounds >= 20],
  ["15+ assists", (g) => g.assists >= 15],
  ["8+ threes", (g) => g.fg3m >= 8],
  ["5+ blocks", (g) => g.blocks >= 5],
  ["5+ steals", (g) => g.steals >= 5],
];

// Top performers: lines by EFF (the NBA's efficiency rating), then points,
// then item_id. The night's bests: every line with the night's highest value
// in each of TOP_STATS (when above 0).
export const TOP_STATS = [["points", "Points"], ["rebounds", "Rebounds"], ["assists", "Assists"],
                          ["fg3m", "Threes"], ["steals", "Steals"], ["blocks", "Blocks"]];
export const TOP_LIMIT = 10;
export const efficiency = (g) => g.points + g.rebounds + g.assists + g.steals + g.blocks
  - (g.fga - g.fgm) - (g.fta - g.ftm) - g.turnovers;
export const byEff = (a, b) => b.eff - a.eff || b.points - a.points || cmpStr(a.item_id, b.item_id);
export function topPerformers(players, limit = TOP_LIMIT) {
  return [...players].sort(byEff).slice(0, limit);
}
export function nightBests(players) {
  const out = [];
  for (const [stat, label] of TOP_STATS) {
    const best = players.reduce((m, g) => Math.max(m, g[stat]), 0);
    if (best > 0) {
      const lines = players.filter((g) => g[stat] === best).sort((a, b) => b.eff - a.eff || cmpStr(a.item_id, b.item_id));
      out.push({ stat, label, value: best, lines });
    }
  }
  return out;
}

// The one game between two rows of the same item, or null. old = null: a
// season debut, a line only when `cur` has exactly one game.
export function gameLine(old, cur) {
  const columns = cur.kind === "player" ? LINE_COLUMNS : TEAM_LINE_COLUMNS;
  const gOld = old ? old.games || 0 : 0;
  if (cur.games == null || (old && old.games == null) || cur.games - gOld !== 1) return null;
  const line = {};
  for (const [stat, col] of Object.entries(columns)) {
    const b = cur[col], a = old ? old[col] : 0;
    if (a == null || b == null) return null;
    line[stat] = b - a;
  }
  const out = { item_id: cur.item_id, item: cur.item, kind: cur.kind, team: cur.team, position: cur.position,
                date: cur.date, prev: old ? old.date : null, debut: !old, ...line };
  if (cur.kind === "player") {
    out.eff = efficiency(line);
    out.tags = MILESTONES.filter(([, test]) => test(line)).map(([tag]) => tag).concat(old ? [] : ["Season debut"]);
  } else {
    out.win = line.points > line.opp;
  }
  return out;
}

// Matchups among one night's team lines: a pairs with b when a scored what b
// allowed and b scored what a allowed, and neither has another such partner.
export function pairGames(teamLines) {
  const candidates = (a) => teamLines.filter((b) => b !== a && b.points === a.opp && b.opp === a.points);
  const games = [], used = new Set();
  for (const a of teamLines) {
    if (used.has(a.item_id)) continue;
    const ca = candidates(a);
    if (ca.length !== 1) continue;
    const b = ca[0];
    if (candidates(b).length !== 1 || used.has(b.item_id) || a.points === b.points) continue;
    used.add(a.item_id); used.add(b.item_id);
    games.push(a.points > b.points ? { winner: a, loser: b } : { winner: b, loser: a });
  }
  return games.sort((x, y) => cmpStr(x.winner.item_id, y.winner.item_id));
}

// Every single game between each source's previous run and `day`.
export function lastNight(rows, day) {
  const cmp = compare(rows, day);
  const players = [], teams = [];
  let multi = 0;
  for (const [old, cur] of cmp.pairs) {
    const line = gameLine(old, cur);
    if (!line) {
      if (cur.kind === "player" && (cur.games || 0) - (old.games || 0) >= 2) multi++;
      continue;
    }
    (cur.kind === "player" ? players : teams).push(line);
  }
  for (const cur of cmp.appeared) {
    if (cur.kind !== "player") continue;
    const line = gameLine(null, cur);
    if (line) players.push(line);
  }
  players.sort((a, b) => b.points - a.points || cmpStr(a.item_id, b.item_id));
  teams.sort((a, b) => cmpStr(a.item_id, b.item_id));
  return { day, previous: cmp.previous, players, teams, games: pairGames(teams), multi,
           top: topPerformers(players), bests: nightBests(players) };
}

// Rows of one item, oldest first.
export function itemRows(rows, itemId) {
  return rows.filter((r) => r.item_id === itemId).sort((a, b) => cmpStr(a.date, b.date));
}

// An item's tracked games: one line per pair of its consecutive rows with
// exactly one game in between, newest first. spans: pairs with 2+ games
// (missed runs), which can't be split into games.
export function gameLog(rows, itemId) {
  const mine = itemRows(rows, itemId);
  const lines = [], spans = [];
  for (let i = 1; i < mine.length; i++) {
    const old = mine[i - 1], cur = mine[i];
    const line = gameLine(old, cur);
    if (line) lines.push(line);
    else if ((cur.games || 0) - (old.games || 0) >= 2) spans.push({ from: old.date, to: cur.date, games: cur.games - old.games });
  }
  // For teams, find each game's opponent among that night's team lines.
  if (mine.length && mine[0].kind === "team" && lines.length) {
    const teamRows = rows.filter((r) => r.kind === "team");
    for (const line of lines) {
      const night = lastNight(teamRows, line.date);
      const g = night.games.find((x) => x.winner.item_id === itemId || x.loser.item_id === itemId);
      if (g) line.opponent = g.winner.item_id === itemId ? g.loser.team : g.winner.team;
    }
  }
  return { lines: lines.reverse(), spans, first: mine[0]?.date ?? null, firstGames: mine[0]?.games ?? null };
}

// ------------------------------------------------------------------ recent form: last 5 games vs before
// For each player on `day` averaging at least FORM_MIN_MINUTES: the base is his
// latest earlier row with at most (games now − 5) games. Recent = (totals now −
// totals at base) ÷ games in between; before = totals at base ÷ games at base
// (at least FORM_MIN_BEFORE). change = recent points per game − before.
export const FORM_GAMES = 5;
export const FORM_MIN_BEFORE = 5;
export const FORM_MIN_MINUTES = 20;
export function form(rows, day) {
  const history = new Map();
  for (const r of rows) {
    if (r.kind !== "player" || r.date >= day) continue;
    if (!history.has(r.item_id)) history.set(r.item_id, []);
    history.get(r.item_id).push(r);
  }
  const out = [];
  for (const cur of rows) {
    if (cur.date !== day || cur.kind !== "player" || cur.games == null || (cur.minutes ?? 0) < FORM_MIN_MINUTES) continue;
    const past = (history.get(cur.item_id) || []).filter((r) => r.games != null && r.games <= cur.games - FORM_GAMES);
    if (!past.length) continue;
    const base = past.reduce((a, b) => (b.date > a.date ? b : a));
    if (base.games < FORM_MIN_BEFORE) continue;
    const span = cur.games - base.games;
    const cols = ["points_total", "rebounds_total", "assists_total", "minutes_total", "fga", "fta"];
    if (!cols.every((c) => cur[c] != null && base[c] != null)) continue;
    const d = Object.fromEntries(cols.map((c) => [c, cur[c] - base[c]]));
    const recentPts = d.points_total / span, beforePts = base.points_total / base.games;
    const recentShots = 2 * (d.fga + 0.44 * d.fta), beforeShots = 2 * (base.fga + 0.44 * base.fta);
    out.push({
      item_id: cur.item_id, item: cur.item, team: cur.team, position: cur.position, span, base_date: base.date,
      recent: { points: round1(recentPts), rebounds: round1(d.rebounds_total / span), assists: round1(d.assists_total / span),
                minutes: round1(d.minutes_total / span), ts_pct: recentShots ? round1((100 * d.points_total) / recentShots) : null },
      before: { points: round1(beforePts), rebounds: round1(base.rebounds_total / base.games),
                assists: round1(base.assists_total / base.games), minutes: round1(base.minutes_total / base.games),
                ts_pct: beforeShots ? round1((100 * base.points_total) / beforeShots) : null },
      change: round1(recentPts - beforePts),
    });
  }
  return out.sort((a, b) => b.change - a.change || cmpStr(a.item_id, b.item_id));
}

// ------------------------------------------------------------------ percentiles among rotation players
// Rotation players on a day: at least half their team's games and 15 minutes a game.
export function rotation(dayRows, tg = teamGames(dayRows)) {
  return dayRows.filter((r) => r.kind === "player" && (r.minutes ?? 0) >= 15
    && (r.games || 0) >= 0.5 * (tg[r.team] || r.games || 0));
}
// Share of the pool below `value` (ties count half), 0–100; flipped when lower is better.
export function percentile(pool, stat, value, lowerIsBetter = false) {
  const vals = pool.map((r) => r[stat]).filter((v) => v != null);
  if (value == null || !vals.length) return null;
  let below = 0, equal = 0;
  for (const v of vals) {
    if (v === value) equal++;
    else if (lowerIsBetter ? v > value : v < value) below++;
  }
  return Math.round((100 * (below + 0.5 * equal)) / vals.length);
}
// Rank (1 = best) of every item in a list by a stat; equal values share a rank.
export function ranks(list, stat, lowerIsBetter = false) {
  const vals = list.filter((r) => r[stat] != null);
  const out = {};
  for (const r of vals) out[r.item_id] = 1 + vals.filter((o) => (lowerIsBetter ? o[stat] < r[stat] : o[stat] > r[stat])).length;
  return out;
}

// Season totals projected to 82 team games at the current rate (per team
// game); a team's wins from its record: W ÷ (W + L) × 82.
export function onPace(row, tg) {
  const g = tg[row.team];
  if (!g) return null;
  const pace = (v) => (v == null ? null : Math.round((v / g) * SEASON_GAMES));
  const played = row.wins != null && row.losses != null ? row.wins + row.losses : 0;
  return { points: pace(row.points_total), rebounds: pace(row.rebounds_total), assists: pace(row.assists_total),
           fg3m: pace(row.fg3m), wins: played ? Math.round((row.wins / played) * SEASON_GAMES) : null };
}

// ------------------------------------------------------------------ standings
// Teams on a day with standings columns, by conference then seed.
export function standings(dayRows) {
  const teams = dayRows.filter((r) => r.kind === "team" && r.conference && r.seed != null);
  const out = {};
  for (const t of teams) (out[t.conference] ||= []).push(t);
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.seed - b.seed || cmpStr(a.item_id, b.item_id));
  return out;
}

// ------------------------------------------------------------------ race frames: the top n each day
export function raceFrames(rows, stat = "points", n = 10) {
  return [...byDate(rows)].sort((x, y) => cmpStr(x[0], y[0])).map(([date, list]) => ({
    date, top: leaders(list, stat, n).map((r) => ({ item_id: r.item_id, item: r.item, team: r.team, value: r[stat] })),
  })).filter((f) => f.top.length);
}
