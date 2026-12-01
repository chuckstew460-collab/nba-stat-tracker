// Today page: last night's games (rebuilt from the change in season totals),
// the league leaders, who is hot and cold, the standings, the biggest moves
// since the previous run, the run's status, and every item's latest values.
import {
  h, icon, initChrome, loadHistory, loadStatus, errorBox, emptyState, fmt, fmtDay, fmtWeekday,
  fmtRunTime, relTime, fmtStat, fmtSigned, fmtValue, delta, plural, starButton, store,
  avatar, teamLogo, nameLink, christmasCountdown, christmasTree, daysBetween,
} from "./common.js";
import { tableView } from "./charts.js";
import {
  STATS, STAT, LEADER_STATS, MOVE_LIMIT, MOVE_MIN_GAMES, FORM_GAMES, FORM_MIN_MINUTES, FORM_MIN_BEFORE,
  compare, moves, changes, leaders, teamGames, minimumText, datesOf, cmpStr, lastNight, form, standings,
} from "./stats.js";

initChrome("index.html");
const app = document.getElementById("app");

try {
  const [status, rows] = await Promise.all([loadStatus(), loadHistory()]);
  render(status, rows);
} catch (err) {
  console.error(err);
  app.replaceChildren(errorBox(err));
}

function render(status, rows) {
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
  const night = lastNight(rows, day);
  const hot = form(rows, day);

  // Santa hats: last night's top 3 scorers, each category's leader, the hottest player.
  const hats = new Set(night.players.slice(0, 3).map((g) => g.item_id));
  for (const stat of LEADER_STATS) { const top = leaders(today, stat, 1)[0]; if (top) hats.add(top.item_id); }
  if (hot[0] && hot[0].change > 0) hats.add(hot[0].item_id);

  app.replaceChildren(
    head(status, day),
    lastNightSection(night, prevDates, hats),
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

// ------------------------------------------------------------------ last night
function lastNightTitle(prevDates, day) {
  if (prevDates.length === 1 && daysBetween(prevDates[0], day) === 1) return "Last night";
  return prevDates.length ? `Games since ${prevDates.map(fmtDay).join(", ")}` : "Last night";
}

function lineText(g) {
  return [`${g.rebounds} REB`, `${g.assists} AST`, g.steals ? `${g.steals} STL` : null, g.blocks ? `${g.blocks} BLK` : null]
    .filter(Boolean).join(" · ");
}
function shooting(g) {
  return `${g.fgm}-${g.fga} FG · ${g.fg3m}-${g.fg3a} 3P · ${g.ftm}-${g.fta} FT`;
}

function lastNightSection(night, prevDates, hats) {
  const title = lastNightTitle(prevDates, night.day);
  const sec = (...kids) => h("section", { class: "section" }, ...kids);
  if (!prevDates.length) {
    return sec(sectionHead(title), h("div", { class: "card" }, emptyState("First run: games show up from the second run on.")));
  }
  const players = night.players;
  if (!players.length) {
    return sec(sectionHead(title), h("div", { class: "card" }, emptyState(`Nobody played since the previous run (${prevDates.map(fmtDay).join(", ")}).`)));
  }
  const paired = new Set(night.games.flatMap((g) => [g.winner.item_id, g.loser.item_id]));
  const single = night.teams.filter((t) => !paired.has(t.item_id));
  const gameCount = night.games.length + Math.ceil(single.length / 2);
  const intro = `${plural(players.length, "player")}${night.teams.length ? ` in ${plural(gameCount, "game")}` : ""}. `
    + "Each box score is a player's season totals now minus at the previous run, when he played exactly one game in between.";

  // scores
  const scoreCards = [...night.games].sort((a, b) => (a.winner.points - a.loser.points) - (b.winner.points - b.loser.points))
    .map((g) => h("div", { class: "score card" },
      [g.winner, g.loser].map((t, i) => h("a", { class: `score-team${i === 0 ? " won" : ""}`, href: `profile.html?id=${t.item_id}` },
        teamLogo(t.team, 26), h("span", { class: "abbr", text: t.team }), h("span", { class: "pts", text: t.points }))),
      h("div", { class: "score-note", text: g.winner.points - g.loser.points <= 5 ? `Close one: ${g.winner.points - g.loser.points}` : `By ${g.winner.points - g.loser.points}` })));
  for (const t of single) {
    scoreCards.push(h("div", { class: "score card" },
      h("a", { class: `score-team${t.win ? " won" : ""}`, href: `profile.html?id=${t.item_id}` },
        teamLogo(t.team, 26), h("span", { class: "abbr", text: t.team }), h("span", { class: "pts", text: `${t.points}–${t.opp}` })),
      h("div", { class: "score-note", text: `${t.win ? "Won" : "Lost"}; opponent not matched` })));
  }

  // top performances
  const top = players.slice(0, 6).map((g, i) => h("article", { class: `card perf${i < 3 ? " podium" : ""}` },
    h("div", { class: "perf-rank", text: `#${i + 1}` }),
    avatar(g, { size: 72, hat: hats.has(g.item_id) }),
    h("div", { class: "perf-body" },
      h("div", { class: "perf-name" }, nameLink(g)),
      h("div", { class: "perf-team" }, teamLogo(g.team, 18), `${g.team} · ${g.minutes} min`),
      h("div", { class: "perf-line" }, h("strong", { class: "perf-pts", text: g.points }), h("span", { text: " PTS" })),
      h("div", { class: "perf-sub", text: lineText(g) }),
      h("div", { class: "perf-shoot", text: shooting(g) }),
      g.tags.length ? h("div", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t }))) : null)));

  const marked = players.filter((g) => g.tags.length);
  const milestones = marked.length
    ? h("div", { class: "card milestones" }, h("h3", { text: `Milestones (${marked.length})` }),
        h("ul", {}, marked.map((g) => h("li", {},
          nameLink(g), h("span", { class: "muted small", text: ` ${g.team} · ${g.points} PTS, ${g.rebounds} REB, ${g.assists} AST` }),
          h("span", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t })))))))
    : null;

  const table = tableView(
    [{ key: "item", label: "Player" }, { key: "team", label: "Team" }, { key: "minutes", label: "MIN", num: true, digits: 0 },
     { key: "points", label: "PTS", num: true, digits: 0 }, { key: "rebounds", label: "REB", num: true, digits: 0 },
     { key: "assists", label: "AST", num: true, digits: 0 }, { key: "steals", label: "STL", num: true, digits: 0 },
     { key: "blocks", label: "BLK", num: true, digits: 0 }, { key: "turnovers", label: "TOV", num: true, digits: 0 },
     { key: "fg", label: "FG" }, { key: "fg3", label: "3P" }, { key: "ft", label: "FT" }],
    players.map((g) => ({ ...g, fg: `${g.fgm}-${g.fga}`, fg3: `${g.fg3m}-${g.fg3a}`, ft: `${g.ftm}-${g.fta}` })),
    `Every box score (${players.length})`);

  return sec(
    sectionHead(title, intro),
    scoreCards.length ? h("div", { class: "scores" }, scoreCards) : null,
    h("div", { class: "perfs" }, top),
    milestones,
    night.multi ? h("p", { class: "note", text: `${plural(night.multi, "player")} played more than one game since the previous run; those games can't be told apart, so they aren't listed.` }) : null,
    h("div", { class: "card", style: "margin-top:12px" }, table));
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
        avatar(first, { size: 48, hat: hats.has(first.item_id) }),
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
