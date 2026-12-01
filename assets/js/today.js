// Today page: last night's games from ESPN's box scores (final scores, the
// player of the night, the top performers and the night's bests, for any
// night of the season); the league leaders, who is hot and cold, the standings, the
// biggest moves since the previous run, the run's status, and every item's
// latest values.
import {
  h, icon, initChrome, loadHistory, loadStatus, loadNights, loadNight, errorBox, emptyState, fmt, fmtDay, fmtWeekday,
  fmtRunTime, relTime, fmtStat, fmtSigned, fmtValue, delta, plural, starButton, store,
  avatar, teamLogo, nameLink, christmasCountdown, christmasTree, addDays,
} from "./common.js";
import { tableView } from "./charts.js";
import {
  STATS, STAT, LEADER_STATS, MOVE_LIMIT, MOVE_MIN_GAMES, FORM_GAMES, FORM_MIN_MINUTES, FORM_MIN_BEFORE,
  compare, moves, changes, leaders, teamGames, minimumText, datesOf, cmpStr, form, standings,
} from "./stats.js";

initChrome("index.html");
const app = document.getElementById("app");
// (declared before the top-level await below runs render)
const EFF_TEXT = "EFF is the NBA's efficiency rating: points + rebounds + assists + steals + blocks − missed shots − turnovers.";
// The stats whose leaders wear the green (Grinch) hat instead of Santa's: the stealers.
const GRINCH_STATS = new Set(["rebounds", "steals", "blocks"]);

try {
  const [status, rows, nights] = await Promise.all([loadStatus(), loadHistory(),
    loadNights().catch((err) => { console.error(err); return []; })]);
  render(status, rows, nights);
} catch (err) {
  console.error(err);
  app.replaceChildren(errorBox(err));
}

function render(status, rows, nights) {
  const dates = datesOf(rows);
  const day = dates[dates.length - 1];
  if (!day) {
    app.replaceChildren(head(status), emptyState("No data yet: the first run has not saved any rows."));
    return;
  }
  const today = rows.filter((r) => r.date === day);
  const cmp = compare(rows, day);
  const ch = changes(cmp);
  const prevDates = [...new Set(Object.values(cmp.previous).filter(Boolean))].sort();
  const lastPlayed = [...nights].reverse().find((n) => n.games.length);
  const hot = form(rows, day);

  // Santa hats: each category's leader, the hottest player, and the night's
  // top 3 performers (the night section adds the top 3 of whichever night it shows).
  const base = new Set();
  for (const stat of LEADER_STATS) { const top = leaders(today, stat, 1)[0]; if (top) base.add(top.item_id); }
  if (hot[0] && hot[0].change > 0) base.add(hot[0].item_id);
  const hats = new Set([...base, ...(lastPlayed ? lastPlayed.top.slice(0, 3).map((g) => g.item_id) : [])]);

  app.replaceChildren(
    head(status, day),
    lastNightSection(nights, status.run_date, base),
    leadersSection(today, ch, day, prevDates, hats),
    formSection(hot, day, hats),
    standingsSection(today),
    movesSection(cmp, prevDates),
    runSection(status, today),
    listsSection(cmp),
    allItemsSection(today, ch, prevDates),
  );
}

// ------------------------------------------------------------------ header
function head(status, day) {
  const t = fmtRunTime(status.run_time);
  const stale = day && status.run_date !== day;
  return h("div", { class: "page-head hero" },
    h("div", {},
      h("div", { class: "eyebrow", text: day ? `Today · ${fmtWeekday(day)}` : "Today" }),
      h("h1", { text: "Today in the NBA" }),
      h("p", { class: "lede", text: "Last night's games, the league leaders, who's hot, and the standings: every NBA player "
        + "and team, pulled from ESPN once a day." }),
      h("div", { class: "runline" },
        h("span", {}, "Last run ", h("strong", { text: t.local }), ` (${t.utc}) · ${relTime(status.run_time)}`),
        christmasCountdown()),
      stale ? h("p", { class: "note", text: `The latest run (${status.run_date}) saved no rows; showing ${day}.` }) : null),
    christmasTree("xmas-tree hero-tree festive-only"));
}

function sectionHead(title, text) {
  return h("div", { class: "section-head" }, h("h2", { text: title }), text ? h("p", { text }) : null);
}

// ------------------------------------------------------------------ last night: box scores from ESPN
// Each night (a US date) comes from data/nights.json (tracker/nights.py):
// the final scores, the player of the night and top performers by EFF, the
// night's best in six stats, and the milestones. The full box score list of
// a night loads from data/nights/<night>.json when it is opened. The picker
// steps through every night with games; ?night=YYYY-MM-DD links to one.
function lineText(g) {
  return [`${g.rebounds} REB`, `${g.assists} AST`, g.steals ? `${g.steals} STL` : null, g.blocks ? `${g.blocks} BLK` : null]
    .filter(Boolean).join(" · ");
}
function shooting(g) {
  return `${g.fgm}-${g.fga} FG · ${g.fg3m}-${g.fg3a} 3P · ${g.ftm}-${g.fta} FT`;
}
// "@ SAC · W 113–105": where the game was, the result and the score
function gameText(g, games) {
  const game = games.get(g.game);
  const mine = game && (g.home ? game.home : game.away), theirs = game && (g.home ? game.away : game.home);
  const score = mine && mine.score != null ? ` ${mine.score}–${theirs.score}` : "";
  return `${g.home ? "vs" : "@"} ${g.opp} · ${g.win ? "W" : "L"}${score}`;
}

function lastNightSection(nights, runDate, baseHats) {
  const played = nights.filter((n) => n.games.length);
  const section = h("section", { class: "section", id: "last-night" });
  if (!played.length) {
    section.append(sectionHead("Last night"), h("div", { class: "card" }, emptyState("No box scores yet.")));
    return section;
  }
  const latest = played[played.length - 1].night;
  const expected = addDays(runDate, -1);
  const asked = new URLSearchParams(location.search).get("night");
  let current = played.some((n) => n.night === asked) ? asked : latest;

  function pick(day) {
    current = day;
    const q = new URLSearchParams(location.search);
    if (day === latest) q.delete("night"); else q.set("night", day);
    history.replaceState(null, "", `${location.pathname}${q.toString() ? `?${q}` : ""}${location.hash}`);
    paint();
  }

  function paint() {
    const night = played.find((n) => n.night === current);
    const date = fmtWeekday(night.night);
    const isLast = night.night === expected;
    const games = new Map(night.games.map((g) => [g.id, g]));
    const hats = new Set([...baseHats, ...night.top.slice(0, 3).map((g) => g.item_id)]);

    // a note when the night before the latest run is not the one shown
    let note = null;
    if (current === latest && !isLast) {
      const exp = nights.find((n) => n.night === expected);
      note = exp && !exp.games.length
        ? `No NBA games were played on ${fmtWeekday(expected)}; showing ${date}.`
        : !exp && expected > latest ? `${fmtWeekday(expected)}'s box scores aren't in yet; showing ${date}.` : null;
    }

    const head = h("div", { class: "section-head night-head" },
      h("div", {},
        h("div", { class: "eyebrow", text: isLast ? "Last night" : "Game night" }),
        h("h2", { text: date }),
        h("p", { text: `${plural(night.games.length, "game")}, ${plural(night.players, "player")}. Box scores from ESPN. `
          + "Top performers are ranked by EFF, the NBA's efficiency rating." })),
      nightPicker(played, current, latest, pick));

    const scoreCards = night.games.map((g) => scoreCard(g));
    const [mvp, ...rest] = night.top;
    const milestones = night.milestones.length
      ? h("div", { class: "card milestones" }, h("h3", { text: `Milestones · ${date} (${night.milestones.length})` }),
          h("ul", {}, night.milestones.map((g) => h("li", {},
            nameLink(g), h("span", { class: "muted small", text: ` ${g.team} ${gameText(g, games)} · ${g.points} PTS, ${g.rebounds} REB, ${g.assists} AST` }),
            h("span", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t })))))))
      : null;

    section.replaceChildren(...[
      head,
      note ? h("p", { class: "note night-note", text: note }) : null,
      h("h3", { class: "sub-head", text: `Final scores · ${date}` }),
      h("div", { class: "scores" }, scoreCards),
      mvp ? h("h3", { class: "sub-head", text: `Top performers · ${date}` }) : null,
      mvp ? playerOfTheNight(mvp, date, games, hats) : null,
      rest.length ? h("div", { class: "perfs" }, rest.slice(0, 6).map((g, i) => perfCard(g, i + 2, games, hats))) : null,
      night.bests.length ? h("h3", { class: "sub-head", text: `Best of the night · ${date}` }) : null,
      night.bests.length ? h("div", { class: "bests" }, night.bests.map((b) => bestCard(b, hats))) : null,
      milestones,
      h("p", { class: "note", text: EFF_TEXT }),
      h("div", { class: "card", style: "margin-top:12px" }, boxScoreTable(night, games)),
    ].filter(Boolean));
  }

  paint();
  return section;
}

function scoreCard(g) {
  const row = (side, at) => h("a", { class: `score-team${side.win ? " won" : ""}`, href: `profile.html?id=team-${side.team}` },
    teamLogo(side.team, 26),
    h("span", { class: "abbr" }, at ? h("span", { class: "at", text: "@ " }) : null, side.team,
      side.record ? h("small", { text: ` ${side.record}` }) : null),
    h("span", { class: "pts", text: g.final && side.score != null ? side.score : "" }));
  const margin = g.final ? Math.abs(g.home.score - g.away.score) : null;
  const status = g.final ? `${g.status}${margin <= 5 ? ` · close one: ${margin}` : ` · by ${margin}`}` : g.status;
  return h("div", { class: "score card" }, row(g.away, false), row(g.home, true), h("div", { class: "score-note", text: status }));
}

function nightPicker(nights, current, latest, onPick) {
  const list = [...nights].reverse();   // newest first
  const i = list.findIndex((n) => n.night === current);
  const select = h("select", { "aria-label": "Pick a game night" },
    list.map((n) => h("option", { value: n.night, selected: n.night === current,
      text: `${fmtWeekday(n.night)}${n.night === latest ? " (latest)" : ""}` })));
  select.addEventListener("change", () => onPick(select.value));
  const step = (text, label, target) => h("button", { type: "button", class: "btn", "aria-label": label, title: label,
    disabled: !target, onclick: () => onPick(target) }, text);
  return h("div", { class: "night-picker field" }, "Game night",
    h("div", { class: "np-row" }, step("‹", "Earlier night", list[i + 1]?.night), select, step("›", "Later night", list[i - 1]?.night)));
}

function playerOfTheNight(g, date, games, hats) {
  const box = (v, k) => h("div", { class: "pn-stat" }, h("b", { text: v }), h("span", { text: k }));
  return h("article", { class: "card potn", "aria-label": `Player of the night, ${date}` },
    h("div", { class: "potn-badge" }, icon("star"), `Player of the night · ${date}`),
    avatar(g, { size: 112, hat: hats.has(g.item_id) }),
    h("div", { class: "potn-body" },
      h("div", { class: "potn-name" }, nameLink(g)),
      h("div", { class: "perf-team" }, teamLogo(g.team, 18), `${g.team} ${gameText(g, games)} · ${g.minutes} min`),
      h("div", { class: "pn-stats" }, box(g.points, "PTS"), box(g.rebounds, "REB"), box(g.assists, "AST"),
        box(g.steals, "STL"), box(g.blocks, "BLK")),
      h("div", { class: "perf-shoot", text: `${shooting(g)} · ${g.turnovers} TOV · ${g.plus_minus > 0 ? "+" : ""}${g.plus_minus} +/-` }),
      g.tags.length ? h("div", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag gold", text: t }))) : null),
    h("div", { class: "potn-eff", title: EFF_TEXT }, h("b", { text: g.eff }), h("span", { text: "EFF" })));
}

function perfCard(g, rank, games, hats) {
  return h("article", { class: `card perf${rank <= 3 ? " podium" : ""}` },
    h("div", { class: "perf-rank", text: `#${rank}` }),
    avatar(g, { size: 72, hat: hats.has(g.item_id) }),
    h("div", { class: "perf-body" },
      h("div", { class: "perf-name" }, nameLink(g)),
      h("div", { class: "perf-team" }, teamLogo(g.team, 18), `${g.team} ${gameText(g, games)}`),
      h("div", { class: "perf-line" }, h("strong", { class: "perf-pts", text: g.points }), h("span", { text: " PTS" }),
        h("span", { class: "eff-badge", title: EFF_TEXT, text: `EFF ${g.eff}` })),
      h("div", { class: "perf-sub", text: lineText(g) }),
      h("div", { class: "perf-shoot", text: `${shooting(g)} · ${g.minutes} min` }),
      g.tags.length ? h("div", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t }))) : null));
}

function bestCard(b) {
  const [first, ...tied] = b.lines;
  const hat = GRINCH_STATS.has(b.stat) ? "grinch" : "santa";
  return h("article", { class: "card best", "aria-label": `Most ${b.label.toLowerCase()}` },
    h("div", { class: "best-head" }, h("span", { class: "best-cat", text: b.label }), h("b", { class: "best-val", text: b.value })),
    h("div", { class: "best-who" },
      avatar(first, { size: 40, hat }),
      h("div", { class: "best-name" }, nameLink(first),
        h("small", { text: tied.length
          ? `${first.team} · tied with ${tied.slice(0, 2).map((g) => g.item).join(", ")}${tied.length > 2 ? ` +${tied.length - 2}` : ""}`
          : `${first.team} vs ${first.opp}` }))));
}

// The night's every player line, loaded when the table is first opened.
function boxScoreTable(night, games) {
  const cols = [{ key: "rank", label: "#", num: true, digits: 0 }, { key: "item", label: "Player" }, { key: "team", label: "Team" },
    { key: "game", label: "Game" }, { key: "eff", label: "EFF", num: true, digits: 0 }, { key: "minutes", label: "MIN", num: true, digits: 0 },
    { key: "points", label: "PTS", num: true, digits: 0 }, { key: "rebounds", label: "REB", num: true, digits: 0 },
    { key: "assists", label: "AST", num: true, digits: 0 }, { key: "steals", label: "STL", num: true, digits: 0 },
    { key: "blocks", label: "BLK", num: true, digits: 0 }, { key: "turnovers", label: "TOV", num: true, digits: 0 },
    { key: "fg", label: "FG" }, { key: "fg3", label: "3P" }, { key: "ft", label: "FT" }, { key: "pm", label: "+/-" }];
  const box = h("details", { class: "table-view" },
    h("summary", { text: `Every box score, ${fmtWeekday(night.night)} (${night.players} players, best EFF first)` }));
  let loaded = false;
  box.addEventListener("toggle", async () => {
    if (!box.open || loaded) return;
    loaded = true;
    const wait = h("p", { class: "loading", text: "Loading…" });
    box.append(wait);
    try {
      const lines = await loadNight(night.night);
      const rows = lines.map((g, i) => ({ ...g, rank: i + 1, game: gameText(g, games), fg: `${g.fgm}-${g.fga}`,
        fg3: `${g.fg3m}-${g.fg3a}`, ft: `${g.ftm}-${g.fta}`, pm: `${g.plus_minus > 0 ? "+" : ""}${g.plus_minus}` }));
      wait.replaceWith(tableView(cols, rows).querySelector(".scroll"));
    } catch (err) {
      wait.replaceWith(errorBox(err));
      loaded = false;
    }
  });
  return box;
}

// ------------------------------------------------------------------ leaders
function leadersSection(today, ch, day, prevDates, hats) {
  const tg = teamGames(today);
  const games = Object.values(tg);
  const typical = games.length ? Math.round(games.reduce((a, b) => a + b, 0) / games.length) : 0;
  const cards = LEADER_STATS.map((stat) => {
    const meta = STAT[stat];
    const top = leaders(today, stat, 5, tg);
    const qualified = leaders(today, stat, 0, tg).length;
    if (!top.length) return h("div", { class: "card leader" }, h("div", { class: "lc-head" }, h("span", { class: "lc-cat", text: meta.label })), emptyState("No qualified player yet."));
    const [first, ...rest] = top;
    const d = (r) => (ch[r.item_id] ? ch[r.item_id][stat] : null);
    return h("article", { class: "card leader", "aria-label": `${meta.label} leaders` },
      h("div", { class: "lc-head" },
        h("span", { class: "lc-cat", text: meta.label }),
        h("span", { class: "lc-min", text: `${qualified} qualified` })),
      h("div", { class: "lc-top" },
        avatar(first, { size: 48, hat: GRINCH_STATS.has(stat) ? "grinch" : hats.has(first.item_id) }),
        h("div", { class: "lc-who" },
          h("div", { class: "lc-name" }, nameLink(first)),
          h("div", { class: "lc-team", title: `${first.position} · ${first.games} games` }, teamLogo(first.team, 16), `${first.team} · ${first.games} G`)),
        h("div", { class: "lc-value" }, fmtStat(first[stat], meta.digits), delta(d(first), { quiet: true }))),
      h("ol", { start: 2 }, rest.map((r, i) => h("li", {},
        h("span", { class: "rk", text: i + 2 }),
        h("span", { class: "nm" }, nameLink(r), h("small", { text: r.team })),
        h("span", { class: "v", text: fmtStat(r[stat], meta.digits) }),
        delta(d(r), { quiet: true })))));
  });
  const note = prevDates.length
    ? `Arrows show the change since the previous run (${prevDates.map(fmtDay).join(", ")}).`
    : "Arrows appear after the second run.";
  return h("section", { class: "section" },
    sectionHead(`Leaders on ${fmtDay(day)}`, `To qualify after about ${typical} team games: per-game stats need ${minimumText("points", typical)}; `
      + `FG% ${minimumText("fg_pct", typical)}, 3P% ${minimumText("fg3_pct", typical)}, FT% ${minimumText("ft_pct", typical)}. ${note}`),
    h("div", { class: "leaders" }, cards));
}

// ------------------------------------------------------------------ hot and cold
function formSection(list, day, hats) {
  const sec = (...kids) => h("section", { class: "section" },
    sectionHead("Who's hot, who's not", `Points per game in each player's last ${FORM_GAMES} games against his average before them. `
      + `Players averaging at least ${FORM_MIN_MINUTES} minutes with ${FORM_MIN_BEFORE}+ games before the stretch.`), ...kids);
  if (!list.length) return sec(h("div", { class: "card" }, emptyState(`Form shows up once the history covers ${FORM_GAMES} games for a player.`)));
  const hot = list.filter((f) => f.change > 0).slice(0, 8);
  const cold = list.filter((f) => f.change < 0).slice(-8).reverse();
  const row = (f) => h("li", { class: "form-row" },
    avatar({ kind: "player", item_id: f.item_id, item: f.item }, { size: 40, hat: hats.has(f.item_id) }),
    h("div", { class: "form-who" }, nameLink(f), h("small", { class: "muted", text: `${f.team} · last ${f.span}: ${fmtStat(f.recent.points)} · before: ${fmtStat(f.before.points)}` })),
    h("span", { class: `form-chg ${f.change > 0 ? "up" : "down"}` }, icon(f.change > 0 ? "up" : "down"), fmtStat(Math.abs(f.change))));
  const card = (title, items, cls, empty) => h("div", { class: `card form-card ${cls}` },
    h("h3", { text: title }), items.length ? h("ol", {}, items.map(row)) : emptyState(empty));
  return sec(
    h("div", { class: "form-grid" },
      card("Heating up", hot, "hot", "Nobody is above his average."),
      card("Cooling off", cold, "cold", "Nobody is below his average.")),
    h("div", { class: "card", style: "margin-top:12px" }, tableView(
      [{ key: "item", label: "Player" }, { key: "team", label: "Team" }, { key: "span", label: "Games", num: true, digits: 0 },
       { key: "recent", label: "Recent PPG", num: true }, { key: "before", label: "Before", num: true },
       { key: "change", label: "Change", num: true, signed: true }, { key: "rts", label: "Recent TS%", num: true },
       { key: "bts", label: "TS% before", num: true }],
      list.map((f) => ({ ...f, recent: f.recent.points, before: f.before.points, rts: f.recent.ts_pct, bts: f.before.ts_pct })),
      `Show all ${list.length} players`)));
}

// ------------------------------------------------------------------ standings
function standingsSection(today) {
  const conf = standings(today);
  const sec = (...kids) => h("section", { class: "section" },
    sectionHead("Standings", "Seeds 1–6 make the playoffs and 7–10 the play-in. +/− is the average point margin; NET is points scored minus allowed per 100 possessions."), ...kids);
  const keys = Object.keys(conf).sort(cmpStr);
  if (!keys.length) return sec(h("div", { class: "card" }, emptyState("Standings start with the next daily run, which adds ESPN's standings as a source.")));
  const cols = ["wins", "losses", "win_pct", "games_behind", "streak", "margin", "net_rtg"];
  const table = (name, teams) => h("div", { class: "card standings" },
    h("h3", { text: name === "East" ? "Eastern Conference" : name === "West" ? "Western Conference" : name }),
    h("div", { class: "scroll" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, h("th", { class: "n", text: "#" }), h("th", { text: "Team" }),
        cols.map((c) => h("th", { class: "n", title: STAT[c].label, text: STAT[c].short })))),
      h("tbody", {}, teams.map((t) => h("tr", { class: t.seed === 6 ? "cut playoff" : t.seed === 10 ? "cut playin" : null },
        h("td", { class: "n rank", text: t.seed }),
        h("td", { class: "name" }, h("span", { class: "team-cell" }, teamLogo(t.team, 20), nameLink(t, t.item))),
        cols.map((c) => h("td", { class: `n${c === "streak" ? (t.streak > 0 ? " change-up" : t.streak < 0 ? " change-down" : "") : ""}`,
                                  text: fmtValue(c, t[c]) }))))))));
  return sec(h("div", { class: "standings-grid" }, keys.map((k) => table(k, conf[k]))));
}

// ------------------------------------------------------------------ biggest moves
function movesSection(cmp, prevDates) {
  const state = { stat: store("nst-move-stat") || "points", kind: "" };
  const statSel = h("select", { id: "move-stat" }, STATS.map((s) => h("option", { value: s.key, text: s.label })));
  statSel.value = STAT[state.stat] ? state.stat : "points";
  const kinds = [["", "All"], ["player", "Players"], ["team", "Teams"]];
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Show" });
  const body = h("div", {});

  const paint = () => {
    const stat = statSel.value;
    const meta = STAT[stat];
    seg.replaceChildren(...kinds.map(([k, label]) => h("button", { type: "button", "aria-pressed": state.kind === k ? "true" : "false",
      text: label, onclick: () => { state.kind = k; paint(); } })));
    if (!prevDates.length) {
      body.replaceChildren(emptyState("First run: the biggest moves appear after the second run."));
      return;
    }
    const list = moves(cmp, stat, { kind: state.kind || null });
    if (!list.length) {
      body.replaceChildren(emptyState(`No item with at least ${MOVE_MIN_GAMES} games changed its ${meta.label.toLowerCase()} since the previous run.`));
      return;
    }
    body.replaceChildren(h("div", { class: "scroll" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {},
        h("th", { class: "n", text: "#" }), h("th", { text: "Item" }), h("th", { text: "Team" }),
        h("th", { class: "n", text: `Old ${meta.short}` }), h("th", { class: "n", text: `New ${meta.short}` }),
        h("th", { class: "n", text: "Move" }), h("th", { class: "n", text: "Games" }))),
      h("tbody", {}, list.map((m, i) => h("tr", {},
        h("td", { class: "n rank", text: i + 1 }),
        h("td", { class: "name" }, nameLink(m)),
        h("td", { text: m.kind === "team" ? "Team" : m.team }),
        h("td", { class: "n", text: fmtValue(stat, m.old) }),
        h("td", { class: "n", text: fmtValue(stat, m.new) }),
        h("td", { class: `n ${(meta.lowerIsBetter ? m.change < 0 : m.change > 0) ? "change-up" : "change-down"}`,
                  text: fmtSigned(m.change, meta.digits === 3 ? 3 : meta.digits) }),
        h("td", { class: "n", text: `${m.old_games} → ${m.new_games}` })))))));
  };
  statSel.addEventListener("change", () => { store("nst-move-stat", statSel.value); paint(); });
  paint();

  return h("section", { class: "section" },
    sectionHead("Biggest moves since the previous run", prevDates.length ? `Compared with ${prevDates.map(fmtDay).join(", ")}.` : ""),
    h("div", { class: "card" },
      h("div", { class: "controls pad", style: "margin:0" },
        h("label", { class: "field" }, "Stat", statSel),
        h("div", { class: "field" }, "Show", seg)),
      body,
      h("p", { class: "rule", text: `Move rule: the value now minus the value at the item's previous run. Items with fewer than `
        + `${MOVE_MIN_GAMES} games are left out, and so are moves of 0; the ${MOVE_LIMIT} largest by size are listed, `
        + `ties broken by item_id. The daily GitHub issue uses points per game, all items.` })));
}

// ------------------------------------------------------------------ the run: counts and sources
function tile(label, value, sub) {
  return h("div", { class: "card tile" },
    h("div", { class: "label", text: label }),
    h("div", { class: "value", text: value }),
    sub ? h("div", { class: "sub", text: sub }) : null);
}

function runSection(status, today) {
  const players = today.filter((r) => r.kind === "player").length;
  const teams = today.filter((r) => r.kind === "team").length;
  const ok = status.sources.filter((s) => s.ok).length;
  return h("section", { class: "section" },
    sectionHead("Today's run", "Each source is one request a day. A failed source writes no raw file and the run goes on."),
    h("div", { class: "tiles" },
      tile("Items in the latest run", fmt(status.items), `${fmt(players)} players · ${fmt(teams)} teams`),
      tile("New today", fmt(status.new_today), "appeared since the previous run"),
      tile("Gone today", fmt(status.gone_today), "no longer listed"),
      tile("Days with a successful run", fmt(status.days_with_success),
           status.first_run_date ? `since ${fmtDay(status.first_run_date)}` : ""),
      tile("Sources ok", `${ok}/${status.sources.length}`, ok === status.sources.length ? "all answered" : "see below")),
    h("div", { class: "sources", style: "margin-top:12px" }, status.sources.map((s) =>
      h("div", { class: `card source ${s.ok ? "ok" : "fail"}` },
        icon(s.ok ? "check" : "cross"),
        h("div", { class: "name" }, s.name, h("span", { class: "sr-only", text: s.ok ? " ok" : " failed" })),
        h("div", { class: "count", text: s.ok ? fmt(s.count) : "0" }),
        h("div", { class: "meta", text: s.ok ? `${s.format.toUpperCase()} · ${s.count} items · ok`
          : `Failed: ${s.error || "no answer"}` })))));
}

// ------------------------------------------------------------------ appeared / gone
function listsSection(cmp) {
  const list = (title, items, empty) => h("div", { class: "card" },
    h("h3", { text: `${title} (${items.length})` }),
    items.length
      ? h("ul", {}, items.map((r) => h("li", {}, nameLink(r),
          h("span", { class: "muted small", text: r.kind === "team" ? "team" : `${r.team} · ${r.position}` }))))
      : emptyState(empty));
  const first = !Object.values(cmp.previous).some(Boolean);
  return h("section", { class: "section" },
    sectionHead("Appeared and disappeared", "A player appears the first time ESPN lists him this season (usually his first game) and disappears if ESPN drops him."),
    h("div", { class: "lists" },
      list("Appeared", cmp.appeared, first ? "First run: nothing to compare with yet." : "Nobody new today."),
      list("Disappeared", cmp.gone, first ? "First run: nothing to compare with yet." : "Nobody left the list today.")));
}

// ------------------------------------------------------------------ every item, latest values
function allItemsSection(today, ch, prevDates) {
  const colsFor = { player: ["games", "minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers", "fg_pct", "fg3_pct", "ft_pct", "ts_pct"],
                    team: ["games", "wins", "losses", "points", "opp_points", "margin", "rebounds", "assists", "fg_pct", "fg3_pct", "ts_pct", "net_rtg"] };
  const state = { kind: "player", sort: "points" };
  const seg = h("div", { class: "seg", role: "group", "aria-label": "Show" });
  const sortSel = h("select", {});
  const count = h("span", { class: "result-count" });
  const holder = h("div", { class: "scroll tall" });

  const paint = () => {
    const cols = colsFor[state.kind];
    if (!cols.includes(state.sort)) state.sort = "points";
    sortSel.replaceChildren(...cols.map((c) => h("option", { value: c, text: STAT[c].label })));
    sortSel.value = state.sort;
    seg.replaceChildren(...[["player", "Players"], ["team", "Teams"]].map(([k, label]) =>
      h("button", { type: "button", "aria-pressed": state.kind === k ? "true" : "false", text: label,
                    onclick: () => { state.kind = k; paint(); } })));
    const stat = state.sort;
    const list = today.filter((r) => r.kind === state.kind)
      .sort((a, b) => (b[stat] ?? -Infinity) - (a[stat] ?? -Infinity) || cmpStr(a.item_id, b.item_id));
    count.textContent = `${plural(list.length, state.kind === "team" ? "team" : "player")} · sorted by ${STAT[stat].label.toLowerCase()}`;
    holder.replaceChildren(h("table", { class: "data" },
      h("thead", {}, h("tr", {},
        h("th", { "aria-label": "Shortlist" }), h("th", { text: state.kind === "team" ? "Team" : "Player" }),
        state.kind === "player" ? [h("th", { text: "Team" }), h("th", { text: "Pos" })] : null,
        cols.map((c) => h("th", { class: `n${c === stat ? " hl" : ""}`, title: STAT[c].label, text: STAT[c].short })))),
      h("tbody", {}, list.map((r) => h("tr", {},
        h("td", {}, starButton(r)),
        h("td", { class: "name" }, nameLink(r)),
        state.kind === "player" ? [h("td", {}, h("span", { class: "team-cell" }, teamLogo(r.team, 16), r.team)), h("td", { text: r.position })] : null,
        cols.map((c) => h("td", { class: `n${c === stat ? " hl" : ""}` },
          h("span", { class: "cell-stack" }, fmtValue(c, r[c]),
            prevDates.length && !STAT[c].derived ? delta(ch[r.item_id] ? ch[r.item_id][c] : null,
              { digits: STAT[c].digits || 0, lowerIsBetter: STAT[c].lowerIsBetter, quiet: true }) : null))))))));
  };
  sortSel.addEventListener("change", () => { state.sort = sortSel.value; paint(); });
  paint();

  return h("section", { class: "section" },
    sectionHead("Every player and team", prevDates.length ? "Latest values; the small arrows are the change since the previous run."
      : "Latest values. Changes appear after the second run."),
    h("div", { class: "card" },
      h("div", { class: "controls pad", style: "margin:0" },
        h("div", { class: "field" }, "Show", seg),
        h("label", { class: "field" }, "Sort by", sortSel), count),
      holder));
}
