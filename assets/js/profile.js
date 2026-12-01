// Profile page (profile.html?id=player-3945274 or ?id=team-LAL): one player or
// team. Players: season line, where he ranks at his position, recent form,
// on-pace totals and every tracked game. Teams: record and ratings, league
// ranks, every result this season (from ESPN's box scores, data/nights.json)
// and the roster.
import {
  h, initChrome, loadHistory, loadNights, loadNight, errorBox, emptyState, fmt, fmtDay, fmtStat, fmtSigned, fmtValue, plural,
  starButton, avatar, teamLogo, nameLink, profileHref,
} from "./common.js";
import { columns, tableView, percentileBars, ordinal } from "./charts.js";
import {
  STAT, LEADER_STATS, datesOf, leaders, teamGames, gameLog, form, rotation, percentile, ranks, onPace, cmpStr,
} from "./stats.js";

initChrome("");
const app = document.getElementById("app");
const id = new URLSearchParams(location.search).get("id") || "";

try {
  const [rows, nights] = await Promise.all([loadHistory(), loadNights().catch((err) => { console.error(err); return []; })]);
  render(rows, nights);
} catch (err) {
  console.error(err);
  app.replaceChildren(errorBox(err));
}

function render(rows, nights) {
  const dates = datesOf(rows);
  const day = dates[dates.length - 1];
  const mine = rows.filter((r) => r.item_id === id);
  if (!mine.length) {
    app.replaceChildren(h("div", { class: "page-head" }, h("div", {},
      h("div", { class: "eyebrow", text: "Profile" }), h("h1", { text: "Not found" }),
      h("p", { class: "lede" }, "No player or team has the id ", h("code", { text: id || "(none)" }), " in the history. ",
        h("a", { href: "browse.html", text: "Browse every player and team" }), "."))));
    return;
  }
  const latest = mine.reduce((a, b) => (b.date > a.date ? b : a));
  const dayRows = rows.filter((r) => r.date === latest.date);
  document.title = `${latest.item} · NBA Stat Tracker`;
  if (latest.kind === "team") renderTeam(rows, latest, dayRows, day, nights);
  else renderPlayer(rows, latest, dayRows, day, nights);
}

// Function declarations (hoisted): render() runs at load, above these lines.
function tile(label, value, sub, extra) {
  return h("div", { class: "card tile" },
    h("div", { class: "label", text: label }), h("div", { class: "value", text: value }),
    sub ? h("div", { class: "sub" }, sub) : null, extra || null);
}

function section(title, text, ...kids) {
  return h("section", { class: "section" },
    h("div", { class: "section-head" }, h("h2", { text: title }), text ? h("p", { text }) : null), ...kids);
}

// ------------------------------------------------------------------ player
function renderPlayer(rows, r, dayRows, day, nights) {
  const tg = teamGames(dayRows);
  const stale = r.date !== day;
  const led = LEADER_STATS.filter((s) => leaders(dayRows, s, 1, tg)[0]?.item_id === r.item_id);
  const lastPlayed = [...nights].reverse().find((n) => n.games.length);
  const topNight = !!lastPlayed && lastPlayed.top.slice(0, 3).some((g) => g.item_id === r.item_id);
  const potn = nights.filter((n) => n.potn && n.potn.item_id === r.item_id).length;
  const f = form(rows, r.date).find((x) => x.item_id === r.item_id) || null;
  const log = gameLog(rows, r.item_id);
  const pace = onPace(r, tg);
  const teamRow = dayRows.find((t) => t.kind === "team" && t.team === r.team);

  const head = h("div", { class: "page-head profile-head" },
    avatar(r, { size: 132, hat: led.length > 0 || topNight }),
    h("div", { class: "ph-text" },
      h("div", { class: "eyebrow", text: `${{ G: "Guard", F: "Forward", C: "Center" }[r.position] || "Player"} · stats through ${fmtDay(r.date)}` }),
      h("h1", { text: r.item }),
      h("div", { class: "ph-meta" },
        teamLogo(r.team, 24),
        teamRow ? nameLink(teamRow, teamRow.item) : h("span", { text: r.team }),
        h("span", { class: "muted", text: `· ${plural(r.games, "game")} · ${fmtStat(r.minutes)} min a game` })),
      led.length || potn ? h("div", { class: "tags" }, led.map((s) => h("span", { class: "tag gold", text: `Leads the NBA: ${STAT[s].label}` })),
        potn ? h("a", { class: "tag gold", href: "potn.html", text: `Player of the Night ×${potn}` }) : null) : null,
      h("div", { class: "ph-actions" }, starButton(r),
        h("a", { class: "btn", href: `compare.html?a=${encodeURIComponent(r.item_id)}`, text: "Compare with…" }),
        h("a", { class: "btn", href: `trends.html`, text: "Trends" })),
      stale ? h("p", { class: "note", text: `ESPN hasn't listed him since ${fmtDay(r.date)}.` }) : null));

  const delta5 = (key) => (f && f.recent[key] != null && f.before[key] != null
    ? h("span", { class: `form-chg small ${f.recent[key] >= f.before[key] ? "up" : "down"}` },
        `Last ${f.span}: ${fmtStat(f.recent[key])}`) : null);
  const tiles = h("div", { class: "tiles" },
    tile("Points", fmtStat(r.points), "per game", delta5("points")),
    tile("Rebounds", fmtStat(r.rebounds), "per game", delta5("rebounds")),
    tile("Assists", fmtStat(r.assists), "per game", delta5("assists")),
    tile("True shooting", `${fmtStat(r.ts_pct)}%`, `${fmtStat(r.efg_pct)}% eFG`, delta5("ts_pct")),
    tile("Stocks", `${fmtStat(r.steals)} · ${fmtStat(r.blocks)}`, "steals · blocks per game"),
    tile("Per 36 minutes", fmtStat(r.pts36), `${fmtStat(r.reb36)} reb · ${fmtStat(r.ast36)} ast`));

  const paceLine = pace && pace.points != null
    ? h("p", { class: "pace-line" }, "On pace for ", h("strong", { text: `${fmt(pace.points)} points` }), ", ",
        h("strong", { text: `${fmt(pace.rebounds)} rebounds` }), ", ", h("strong", { text: `${fmt(pace.assists)} assists` }),
        " and ", h("strong", { text: `${fmt(pace.fg3m)} threes` }),
        h("span", { class: "muted", text: ` (his season totals ÷ his team's ${tg[r.team]} games × 82).` }))
    : null;

  // percentiles among rotation players at his position
  const pool = rotation(dayRows, tg).filter((p) => p.position === r.position);
  const pstats = ["points", "rebounds", "assists", "steals", "blocks", "ts_pct", "fg3_pct", "ast_to", "turnovers"];
  const inPool = pool.some((p) => p.item_id === r.item_id);
  const bars = percentileBars(pstats.map((s) => ({
    label: STAT[s].lowerIsBetter ? `${STAT[s].label} (fewer is better)` : STAT[s].label,
    value: fmtValue(s, r[s]) + (STAT[s].pct ? "%" : ""),
    pct: percentile(pool, s, r[s], STAT[s].lowerIsBetter),
  })));
  const posName = { G: "guards", F: "forwards", C: "centers" }[r.position] || "players";
  const ranksSec = section("Where he ranks",
    `Percentile among ${pool.length} rotation ${posName} (half their team's games or more, 15+ minutes a game): 90th means better than 90% of them.`
      + (inPool ? "" : " He isn't in that group himself yet, so this places his numbers against it."),
    h("div", { class: "card pad" }, bars));

  const formSec = f ? section(`Last ${f.span} games`, `Since ${fmtDay(f.base_date)}, against his ${fmtStat(f.before.points)} points a game before that.`,
    h("div", { class: "card" }, h("div", { class: "scroll" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, h("th", { text: "" }), ["PTS", "REB", "AST", "MIN", "TS%"].map((t) => h("th", { class: "n", text: t })))),
      h("tbody", {},
        [["Last " + f.span, f.recent], ["Before", f.before]].map(([lbl, v]) => h("tr", {}, h("td", { class: "name", text: lbl }),
          ["points", "rebounds", "assists", "minutes", "ts_pct"].map((k) => h("td", { class: "n", text: fmtStat(v[k]) })))),
        h("tr", {}, h("td", { class: "name", text: "Change" }), ["points", "rebounds", "assists", "minutes", "ts_pct"].map((k) =>
          h("td", { class: `n ${f.recent[k] - f.before[k] >= 0 ? "change-up" : "change-down"}`,
                    text: f.recent[k] == null || f.before[k] == null ? "–" : fmtSigned(Math.round((f.recent[k] - f.before[k]) * 10) / 10) }))))))))
    : null;

  // game log: his line in every game this season, from the box scores of the
  // nights his team(s) played (loaded after the page is drawn)
  const logSec = section("Game log", "Every game he has played this season, newest first, from ESPN's box scores.",
    h("p", { class: "loading", text: "Loading his games…" }));
  const teamsOf = new Set(rows.filter((x) => x.item_id === r.item_id).map((x) => x.team));
  const played = nights.filter((n) => n.games.some((g) => g.final && (teamsOf.has(g.home.team) || teamsOf.has(g.away.team))));
  fillGameLog(logSec, r, played, log);

  app.replaceChildren(...[head, tiles, paceLine, ranksSec, formSec, logSec].filter(Boolean));
}

async function fillGameLog(sec, r, played, log) {
  const body = sec.querySelector(".loading");
  let lines = [];
  try {
    const all = await Promise.all(played.map((n) => loadNight(n.night).then((ls) => [n, ls])));
    for (const [n, ls] of all) {
      const g = ls.find((x) => x.item_id === r.item_id);
      if (!g) continue;
      const game = n.games.find((x) => x.id === g.game);
      const mine = g.home ? game.home : game.away, theirs = g.home ? game.away : game.home;
      lines.push({ ...g, date: n.night, score: `${mine.score}–${theirs.score}`, potn: n.potn?.item_id === r.item_id });
    }
  } catch (err) {
    console.error(err);
    lines = null;
  }
  if (!lines) {               // the box scores didn't load: the snapshot log instead
    body.replaceWith(snapshotLog(log));
    return;
  }
  lines.reverse();
  if (!lines.length) { body.replaceWith(emptyState("No games this season yet.")); return; }
  const high = (k) => lines.reduce((a, b) => (b[k] > a[k] ? b : a));
  const highs = h("div", { class: "tiles" }, ["points", "rebounds", "assists"].map((k) => {
    const best = high(k);
    return tile(`Season high: ${STAT[k].label.split(" ")[0].toLowerCase()}`, String(best[k]),
      `${fmtDay(best.date)} ${best.home ? "vs" : "@"} ${best.opp} · ${best.points} pts, ${best.rebounds} reb, ${best.assists} ast`);
  }), tile("Player of the Night", String(lines.filter((g) => g.potn).length), "nights this season"));
  const chart = h("div", {});
  const top = Math.max(...lines.map((g) => g.points));
  columns(chart, { days: [...lines].reverse().map((g) => ({ date: g.date, value: g.points,
    extra: [{ value: `${g.home ? "vs" : "@"} ${g.opp} · ${g.win ? "W" : "L"} ${g.score}`, label: "" },
            { value: `${g.rebounds} reb · ${g.assists} ast`, label: "" }, { value: `${g.fgm}-${g.fga}`, label: "FG" }] })),
    name: "points", digits: 0, highlight: (d) => d.value === top, ariaLabel: "Points in each game this season" });
  const wins = lines.filter((g) => g.win).length;
  sec.querySelector(".section-head p").textContent =
    `${plural(lines.length, "game")} this season (${wins}–${lines.length - wins}), newest first, from ESPN's box scores. Each date opens that night on Today.`;
  body.replaceWith(h("div", {}, highs,
    h("div", { class: "card", style: "margin-top:12px" }, h("div", { class: "f-chart" }, chart),
      h("div", { class: "scroll" }, boxLogTable(lines)))));
}

function boxLogTable(lines) {
  return h("table", { class: "data" },
    h("thead", {}, h("tr", {}, h("th", { text: "Date" }), h("th", { text: "Opp" }), h("th", { text: "Result" }),
      ["MIN", "PTS", "REB", "AST", "STL", "BLK", "TOV", "FG", "3P", "FT", "+/-", "EFF"].map((t) => h("th", { class: "n", text: t })), h("th", { text: "" }))),
    h("tbody", {}, lines.map((g) => h("tr", {},
      h("td", {}, h("a", { class: "name-link", href: `index.html?night=${g.date}`, text: fmtDay(g.date) })),
      h("td", {}, h("span", { class: "team-cell" }, h("span", { class: "muted", text: g.home ? "vs" : "@" }), teamLogo(g.opp, 16), g.opp)),
      h("td", { class: g.win ? "change-up" : "change-down", text: `${g.win ? "W" : "L"} ${g.score}` }),
      [g.minutes, g.points, g.rebounds, g.assists, g.steals, g.blocks, g.turnovers].map((v, i) => h("td", { class: `n${i === 1 ? " strong" : ""}`, text: v })),
      h("td", { class: "n", text: `${g.fgm}-${g.fga}` }), h("td", { class: "n", text: `${g.fg3m}-${g.fg3a}` }), h("td", { class: "n", text: `${g.ftm}-${g.fta}` }),
      h("td", { class: "n", text: `${g.plus_minus > 0 ? "+" : ""}${g.plus_minus}` }), h("td", { class: "n", text: g.eff }),
      h("td", {}, g.potn || g.tags.length ? h("span", { class: "tags" }, g.potn ? h("span", { class: "tag gold", text: "Player of the night" }) : null,
        g.tags.map((t) => h("span", { class: "tag", text: t }))) : null)))));
}

// The older log, rebuilt from the change in season totals between daily runs.
function snapshotLog(log) {
  const lines = log.lines;
  return lines.length ? h("div", { class: "card" }, h("div", { class: "scroll" }, gameTable(lines))) : emptyState("No single game tracked yet.");
}

function gameTable(lines) {
  return h("table", { class: "data" },
    h("thead", {}, h("tr", {}, h("th", { text: "Between runs", title: "The game was played between these two daily runs" }),
      ["MIN", "PTS", "REB", "AST", "STL", "BLK", "TOV", "FG", "3P", "FT"].map((t) => h("th", { class: "n", text: t })), h("th", { text: "" }))),
    h("tbody", {}, lines.map((g) => h("tr", {},
      h("td", { text: g.prev ? `${fmtDay(g.prev)} → ${fmtDay(g.date)}` : `debut, by ${fmtDay(g.date)}` }),
      [g.minutes, g.points, g.rebounds, g.assists, g.steals, g.blocks, g.turnovers].map((v, i) => h("td", { class: `n${i === 1 ? " strong" : ""}`, text: v })),
      h("td", { class: "n", text: `${g.fgm}-${g.fga}` }), h("td", { class: "n", text: `${g.fg3m}-${g.fg3a}` }), h("td", { class: "n", text: `${g.ftm}-${g.fta}` }),
      h("td", {}, g.tags.length ? h("span", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t }))) : null)))));
}

// ------------------------------------------------------------------ team
function renderTeam(rows, t, dayRows, day, nights) {
  const teams = dayRows.filter((r) => r.kind === "team");
  const tg = teamGames(dayRows);
  const pace = onPace(t, tg);
  const rk = (stat) => ranks(teams, stat, STAT[stat].lowerIsBetter)[t.item_id];
  const record = t.wins != null ? `${t.wins}–${t.losses}` : null;
  const conf = t.conference === "East" ? "Eastern Conference" : t.conference === "West" ? "Western Conference" : "";

  const head = h("div", { class: "page-head profile-head" },
    avatar(t, { size: 120 }),
    h("div", { class: "ph-text" },
      h("div", { class: "eyebrow", text: `Team · stats through ${fmtDay(t.date)}` }),
      h("h1", { text: t.item }),
      h("div", { class: "ph-meta" },
        record ? h("strong", { class: "record", text: record }) : null,
        t.seed != null ? h("span", { text: `#${t.seed} in the ${conf}` }) : null,
        t.streak ? h("span", { class: t.streak > 0 ? "change-up" : "change-down", text: `Streak ${fmtValue("streak", t.streak)}` }) : null,
        t.games_behind ? h("span", { class: "muted", text: `${fmtValue("games_behind", t.games_behind)} games back` }) : null,
        record ? null : h("span", { class: "muted", text: `${plural(t.games, "game")} played` })),
      h("div", { class: "ph-actions" }, starButton(t),
        h("a", { class: "btn", href: `compare.html?a=${encodeURIComponent(t.item_id)}`, text: "Compare with…" }))));

  const rankText = (stat) => { const r = rk(stat); return r ? `${ordinal(r)} of ${teams.length}` : ""; };
  const tiles = h("div", { class: "tiles" },
    tile("Points scored", fmtStat(t.points), `per game · ${rankText("points")}`),
    tile("Points allowed", fmtStat(t.opp_points), `per game · ${rankText("opp_points")}`),
    tile("Point margin", fmtSigned(t.margin), `per game · ${rankText("margin")}`),
    tile("Offensive rating", fmtStat(t.ortg), `per 100 possessions · ${rankText("ortg")}`),
    tile("Defensive rating", fmtStat(t.drtg), `allowed per 100 · ${rankText("drtg")}`),
    tile("Net rating", fmtSigned(t.net_rtg), rankText("net_rtg")),
    tile("Pace", fmtStat(t.pace), `possessions a game · ${rankText("pace")}`));

  const paceLine = pace && pace.wins != null
    ? h("p", { class: "pace-line" }, "On pace for ", h("strong", { text: `${pace.wins} wins` }),
        h("span", { class: "muted", text: ` (win % ${fmtValue("win_pct", t.win_pct)} × 82 games).` }))
    : null;

  // results: every finished game this season from the box scores, newest first
  const lines = [];
  for (const n of nights) {
    for (const g of n.games) {
      if (!g.final || (g.home.team !== t.team && g.away.team !== t.team)) continue;
      const home = g.home.team === t.team;
      const mine = home ? g.home : g.away, theirs = home ? g.away : g.home;
      lines.push({ date: n.night, opponent: theirs.team, home, points: mine.score, opp: theirs.score, win: mine.win, status: g.status });
    }
  }
  lines.reverse();
  const strip = h("div", { class: "results" }, [...lines].reverse().map((g) => h("span", {
    class: `res ${g.win ? "w" : "l"}`, title: `${fmtDay(g.date)}: ${g.win ? "won" : "lost"} ${g.points}–${g.opp} ${g.home ? "vs" : "@"} ${g.opponent}`,
    text: g.win ? "W" : "L" })));
  const resultsTable = h("table", { class: "data" },
    h("thead", {}, h("tr", {}, h("th", { text: "Date" }), h("th", { text: "Opponent" }), h("th", { text: "Result" }), h("th", { class: "n", text: "Score" }), h("th", { class: "n", text: "Margin" }))),
    h("tbody", {}, lines.map((g) => h("tr", {},
      h("td", {}, h("a", { class: "name-link", href: `index.html?night=${g.date}`, text: fmtDay(g.date) })),
      h("td", {}, h("span", { class: "team-cell" }, h("span", { class: "muted", text: g.home ? "vs" : "@" }), teamLogo(g.opponent, 18),
        h("a", { class: "name-link", href: profileHref(`team-${g.opponent}`), text: g.opponent }))),
      h("td", { class: g.win ? "change-up" : "change-down", text: `${g.win ? "Won" : "Lost"}${g.status && g.status !== "Final" ? ` (${g.status.replace("Final/", "")})` : ""}` }),
      h("td", { class: "n", text: `${g.points}–${g.opp}` }),
      h("td", { class: "n", text: fmtSigned(g.points - g.opp, 0) })))));
  const wins = lines.filter((g) => g.win).length;
  const resultsSec = section("Results", lines.length
    ? `${wins}–${lines.length - wins} in ${plural(lines.length, "game")} since opening night, newest first, from ESPN's box scores. Each date opens that night on Today.`
    : "No games yet.",
    lines.length ? h("div", { class: "card pad" }, strip) : null,
    lines.length ? h("div", { class: "card", style: "margin-top:12px" }, h("div", { class: "scroll" }, resultsTable)) : null);

  // league ranks
  const rankStats = ["points", "opp_points", "margin", "ortg", "drtg", "net_rtg", "pace", "fg_pct", "fg3_pct", "ts_pct", "opp_fg3_pct", "rebounds", "assists", "turnovers"];
  const rankBars = percentileBars(rankStats.map((s) => {
    const r = rk(s);
    return { label: STAT[s].label, value: fmtValue(s, t[s]) + (STAT[s].pct ? "%" : ""),
             pct: r ? Math.round((100 * (teams.length - r)) / Math.max(1, teams.length - 1)) : null,
             tag: r ? ordinal(r) : "–", says: r ? `${ordinal(r)} of ${teams.length}` : "no rank" };
  }));
  const ranksSec = section("League ranks", `Rank among the ${teams.length} teams, 1st = best (for points allowed, turnovers and defensive rating, fewest is best). A full bar is 1st, an empty one last.`,
    h("div", { class: "card pad" }, rankBars),
    h("div", { class: "card", style: "margin-top:12px" }, tableView([{ key: "label", label: "Stat" }, { key: "value", label: "Value" }, { key: "rank", label: "Rank" }],
      rankStats.map((s) => ({ label: STAT[s].label, value: fmtValue(s, t[s]), rank: rk(s) ? `${ordinal(rk(s))} of ${teams.length}` : "–" })), "Show the ranks")));

  // roster
  const roster = dayRows.filter((r) => r.kind === "player" && r.team === t.team)
    .sort((a, b) => (b.points ?? -1) - (a.points ?? -1) || cmpStr(a.item_id, b.item_id));
  const rosterSec = section("Roster", `${plural(roster.length, "player")} who have played for the ${t.item} this season, by points per game.`,
    h("div", { class: "card" }, h("div", { class: "scroll" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, h("th", { text: "Player" }), h("th", { text: "Pos" }),
        ["games", "minutes", "points", "rebounds", "assists", "ts_pct", "fg3_pct"].map((c) => h("th", { class: "n", title: STAT[c].label, text: STAT[c].short })))),
      h("tbody", {}, roster.map((p) => h("tr", {},
        h("td", { class: "name" }, h("span", { class: "team-cell" }, avatar(p, { size: 28 }), nameLink(p))),
        h("td", { text: p.position }),
        ["games", "minutes", "points", "rebounds", "assists", "ts_pct", "fg3_pct"].map((c) => h("td", { class: "n", text: fmtValue(c, p[c]) })))))))));

  app.replaceChildren(...[head, tiles, paceLine, resultsSec, ranksSec, rosterSec].filter(Boolean));
}
