// POTN page (potn.html): the Player of the Night of every game night since
// opening night, from data/nights.json (tracker/nights.py). The player of the
// night is the night's best line by EFF, the NBA's efficiency rating. The page
// has who has won it most, the leader of each month, every night's winning
// EFF as a chart, and the full list, newest first, filtered by month or team.
import {
  h, initChrome, loadNights, errorBox, emptyState, fmtDay, fmtWeekday, plural, avatar, teamLogo, nameLink, icon,
} from "./common.js";
import { hbars, columns, tableView } from "./charts.js";
import { cmpStr } from "./stats.js";

initChrome("potn.html");
const app = document.getElementById("app");
const EFF_TEXT = "EFF is the NBA's efficiency rating: points + rebounds + assists + steals + blocks − missed shots − turnovers.";
const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const monthName = (m) => MONTH.format(new Date(`${m}-01T00:00:00Z`));

try {
  render(await loadNights());
} catch (err) {
  console.error(err);
  app.replaceChildren(errorBox(err));
}

function render(nights) {
  // one entry per game night: the winner's line, the runner-up, the game
  const wins = nights.filter((n) => n.potn).map((n) => ({
    night: n.night, line: n.potn, runner: n.top[1] || null, games: n.games.length,
    game: n.games.find((g) => g.id === n.potn.game) || null,
  }));
  if (!wins.length) { app.replaceChildren(head(null), emptyState("No game nights yet.")); return; }
  const board = tally(wins);
  const top = wins.reduce((a, b) => (b.line.eff > a.line.eff ? b : a));

  app.replaceChildren(
    head(wins),
    latestSection(wins[wins.length - 1], board),
    h("div", { class: "tiles section" },
      tile("Game nights", wins.length, `since ${fmtDay(wins[0].night)}`),
      tile("Different winners", board.length, `${plural(board.filter((b) => b.count > 1).length, "player")} more than once`),
      tile("Most nights", board[0].count, board[0].item),
      tile("Best EFF", top.line.eff, `${top.line.item}, ${fmtDay(top.night)}`)),
    boardSection(board),
    monthsSection(wins),
    chartSection(wins, top),
    listSection(wins));
}

function head(wins) {
  return h("div", { class: "page-head" },
    h("div", {},
      h("div", { class: "eyebrow", text: "Player of the Night" }),
      h("h1", { text: "POTN history" }),
      h("p", { class: "lede", text: `Every game night's best performance${wins ? ` since opening night (${fmtWeekday(wins[0].night)})` : ""}, `
        + "picked by EFF from ESPN's box scores. One a night, updated every morning." })));
}

function tile(label, value, sub) {
  return h("div", { class: "card tile" }, h("div", { class: "label", text: label }),
    h("div", { class: "value", text: value }), sub ? h("div", { class: "sub", text: sub }) : null);
}

// players by POTN nights, then their best EFF, then name
function tally(wins) {
  const by = new Map();
  for (const w of wins) {
    const t = by.get(w.line.item_id) || { item_id: w.line.item_id, item: w.line.item, team: w.line.team, count: 0, best: null, nights: [] };
    t.count++;
    t.team = w.line.team;   // the latest team
    t.nights.push(w.night);
    if (!t.best || w.line.eff > t.best.line.eff) t.best = w;
    by.set(t.item_id, t);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || b.best.line.eff - a.best.line.eff || cmpStr(a.item, b.item));
}

// "@ SAC · W 113–105"
function gameText(w) {
  const g = w.line, game = w.game;
  const mine = game && (g.home ? game.home : game.away), theirs = game && (g.home ? game.away : game.home);
  const score = mine && mine.score != null ? ` ${mine.score}–${theirs.score}` : "";
  return `${g.home ? "vs" : "@"} ${g.opp} · ${g.win ? "W" : "L"}${score}`;
}
function statLine(g) {
  return [`${g.points} PTS`, `${g.rebounds} REB`, `${g.assists} AST`,
    g.steals ? `${g.steals} STL` : null, g.blocks ? `${g.blocks} BLK` : null].filter(Boolean).join(" · ");
}

function section(title, text, ...kids) {
  return h("section", { class: "section" },
    h("div", { class: "section-head" }, h("h2", { text: title }), text ? h("p", { text }) : null), ...kids);
}

function latestSection(w, board) {
  const g = w.line;
  const count = board.find((b) => b.item_id === g.item_id).count;
  return section(`Latest · ${fmtWeekday(w.night)}`, null,
    h("article", { class: "card potn" },
      h("div", { class: "potn-badge" }, icon("star"), `Player of the night · ${fmtWeekday(w.night)}`),
      avatar(g, { size: 112, hat: true }),
      h("div", { class: "potn-body" },
        h("div", { class: "potn-name" }, nameLink(g)),
        h("div", { class: "perf-team" }, teamLogo(g.team, 18), `${g.team} ${gameText(w)} · ${g.minutes} min`),
        h("div", { class: "pn-stats" }, ...[["points", "PTS"], ["rebounds", "REB"], ["assists", "AST"], ["steals", "STL"], ["blocks", "BLK"]]
          .map(([k, l]) => h("div", { class: "pn-stat" }, h("b", { text: g[k] }), h("span", { text: l })))),
        h("div", { class: "perf-shoot", text: `${g.fgm}-${g.fga} FG · ${g.fg3m}-${g.fg3a} 3P · ${g.ftm}-${g.fta} FT · `
          + `${count === 1 ? "first time" : `${ordinalWord(count)} time`} as player of the night this season` }),
        w.runner ? h("div", { class: "perf-shoot", text: `Runner-up: ${w.runner.item} (${w.runner.team}), EFF ${w.runner.eff}` }) : null,
        g.tags.length ? h("div", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag gold", text: t }))) : null),
      h("div", { class: "potn-eff", title: EFF_TEXT }, h("b", { text: g.eff }), h("span", { text: "EFF" }))),
    h("p", { class: "note" }, "See the whole night on ", h("a", { href: `index.html?night=${w.night}`, text: "Today" }), "."));
}

function ordinalWord(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function boardSection(board) {
  const podium = board.slice(0, 3).map((b, i) => h("article", { class: `card podium-card${i === 0 ? " first" : ""}` },
    h("div", { class: "pc-rank", text: `#${i + 1}` }),
    avatar(b, { size: 72, hat: true }),
    h("div", { class: "pc-body" },
      h("div", { class: "perf-name" }, nameLink(b)),
      h("div", { class: "perf-team" }, teamLogo(b.team, 18), b.team),
      h("div", { class: "pc-count" }, h("b", { text: b.count }), h("span", { text: b.count === 1 ? " night" : " nights" })),
      h("div", { class: "perf-shoot", text: `Best: EFF ${b.best.line.eff}, ${fmtDay(b.best.night)} (${b.best.line.points} pts)` }))));
  const chart = h("div", { class: "card chart" });
  const shown = board.slice(0, 12);
  hbars(chart, {
    items: shown.map((b) => ({ label: b.item, value: b.count, note: `${b.team} · best EFF ${b.best.line.eff}`,
      extra: [{ label: "nights", value: b.nights.map(fmtDay).join(", ") }] })),
    digits: 0, name: "nights as POTN",
  });
  return section("Most nights as Player of the Night",
    `${plural(board.length, "player")} have won it at least once. Ties go to the higher best EFF.`,
    h("div", { class: "podium" }, podium),
    h("h3", { class: "sub-head", text: `Top ${shown.length}` }),
    chart,
    h("div", { class: "card", style: "margin-top:12px" }, tableView(
      [{ key: "rank", label: "#", num: true, digits: 0 }, { key: "item", label: "Player" }, { key: "team", label: "Team" },
       { key: "count", label: "Nights", num: true, digits: 0 }, { key: "best", label: "Best EFF", num: true, digits: 0 },
       { key: "when", label: "Nights won" }],
      board.map((b, i) => ({ rank: i + 1, item: b.item, team: b.team, count: b.count, best: b.best.line.eff,
        when: b.nights.map(fmtDay).join(", ") })),
      `Everyone who has won it (${board.length})`)));
}

function monthsSection(wins) {
  const months = [...new Set(wins.map((w) => w.night.slice(0, 7)))].sort().reverse();
  const cards = months.map((m) => {
    const inMonth = wins.filter((w) => w.night.startsWith(m));
    const board = tally(inMonth);
    const lead = board[0];
    return h("article", { class: "card month-card" },
      h("div", { class: "mc-head" }, h("span", { class: "best-cat", text: monthName(m) }),
        h("span", { class: "muted small", text: plural(inMonth.length, "night") })),
      h("div", { class: "best-who" },
        avatar(lead, { size: 56, hat: true }),
        h("div", { class: "best-name" }, nameLink(lead),
          h("small", { text: `${lead.team} · ${plural(lead.count, "night")} · best EFF ${lead.best.line.eff}` }))),
      h("ol", { class: "mc-list", start: 2 }, board.slice(1, 4).map((b) => h("li", {},
        nameLink(b), h("span", { class: "muted small", text: ` ${b.team} · ${plural(b.count, "night")}` })))));
  });
  return section("Month by month", "Who was Player of the Night most often each month (ties go to the higher best EFF).",
    h("div", { class: "months" }, cards));
}

function chartSection(wins, top) {
  const chart = h("div", { class: "card chart" });
  columns(chart, {
    days: wins.map((w) => ({ date: w.night, value: w.line.eff,
      extra: [{ label: w.line.item, value: `${w.line.team}` }, { label: "line", value: statLine(w.line) }] })),
    name: "EFF", digits: 0, height: 240, highlight: (d) => d.date === top.night,
    ariaLabel: "The player of the night's EFF on every game night",
  });
  return section("Winning EFF, night by night",
    `How big each night's best game was. The highest, ${top.line.item}'s ${top.line.eff} on ${fmtWeekday(top.night)}, is highlighted.`,
    chart);
}

function listSection(wins) {
  const months = [...new Set(wins.map((w) => w.night.slice(0, 7)))].sort().reverse();
  const teams = [...new Set(wins.map((w) => w.line.team))].sort();
  const monthSel = h("select", { "aria-label": "Month" }, h("option", { value: "", text: "All months" }),
    months.map((m) => h("option", { value: m, text: monthName(m) })));
  const teamSel = h("select", { "aria-label": "Team" }, h("option", { value: "", text: "All teams" }),
    teams.map((t) => h("option", { value: t, text: t })));
  const list = h("ol", { class: "potn-list" });
  const count = h("span", { class: "result-count" });

  function paint() {
    const shown = wins.filter((w) => (!monthSel.value || w.night.startsWith(monthSel.value))
      && (!teamSel.value || w.line.team === teamSel.value)).reverse();
    count.textContent = plural(shown.length, "night");
    list.replaceChildren(...(shown.length ? shown.map(row) : [emptyState("No nights match.")]));
  }
  monthSel.addEventListener("change", paint);
  teamSel.addEventListener("change", paint);
  paint();
  return section("Every Player of the Night", "Newest first. Each date opens that night on Today.",
    h("div", { class: "controls" }, h("label", { class: "field" }, "Month", monthSel), h("label", { class: "field" }, "Team", teamSel), count),
    list);
}

function row(w) {
  const g = w.line;
  return h("li", { class: "card potn-row" },
    h("a", { class: "pr-date", href: `index.html?night=${w.night}` },
      h("b", { text: fmtDay(w.night) }), h("span", { text: fmtWeekday(w.night).split(",")[0] })),
    avatar(g, { size: 48 }),
    h("div", { class: "pr-who" },
      h("div", { class: "pr-name" }, nameLink(g)),
      h("div", { class: "perf-team" }, teamLogo(g.team, 16), `${g.team} ${gameText(w)}`)),
    h("div", { class: "pr-line" },
      h("div", { text: statLine(g) }),
      h("div", { class: "muted small", text: `${g.fgm}-${g.fga} FG · ${g.minutes} min${w.runner ? ` · runner-up ${w.runner.item} (${w.runner.eff})` : ""}` }),
      g.tags.length ? h("div", { class: "tags" }, g.tags.map((t) => h("span", { class: "tag", text: t }))) : null),
    h("div", { class: "pr-eff", title: EFF_TEXT }, h("b", { text: g.eff }), h("span", { text: "EFF" })));
}
