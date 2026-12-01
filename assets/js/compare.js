// Compare page (compare.html?a=<item_id>&b=<item_id>): two players, or two
// teams, side by side on the latest day. Each row's bars are scaled to the
// larger of the two values; the better value is marked (lower for stats where
// lower is better). Players also get league percentiles and recent form.
import {
  h, initChrome, loadHistory, errorBox, emptyState, fmtDay, fmtStat, fmtValue, plural,
  avatar, teamLogo, nameLink, store,
} from "./common.js";
import { versus, tableView, ordinal } from "./charts.js";
import {
  STAT, datesOf, leaders, teamGames, rotation, percentile, form, gameLog, cmpStr,
} from "./stats.js";

initChrome("compare.html");
const app = document.getElementById("app");

const PLAYER_STATS = ["points", "rebounds", "assists", "steals", "blocks", "turnovers", "minutes",
                      "fg_pct", "fg3_pct", "ft_pct", "ts_pct", "efg_pct", "fg3a_share", "ast_to", "pts36", "reb36", "ast36",
                      "games", "double_doubles"];
const TEAM_STATS = ["wins", "win_pct", "points", "opp_points", "margin", "ortg", "drtg", "net_rtg", "pace",
                    "fg_pct", "fg3_pct", "ts_pct", "opp_fg_pct", "opp_fg3_pct", "rebounds", "assists", "turnovers"];

try {
  render(await loadHistory());
} catch (err) {
  console.error(err);
  app.replaceChildren(errorBox(err));
}

function render(rows) {
  const dates = datesOf(rows);
  const day = dates[dates.length - 1];
  if (!day) { app.replaceChildren(emptyState("No data yet.")); return; }
  const latestOf = new Map();
  for (const r of rows) latestOf.set(r.item_id, r);   // rows are date-sorted: the last one wins
  const dayRows = rows.filter((r) => r.date === day);
  const tg = teamGames(dayRows);
  const pool = rotation(dayRows, tg);
  const hot = new Map(form(rows, day).map((f) => [f.item_id, f]));

  const params = new URLSearchParams(location.search);
  const saved = store("nst-compare") || {};
  let a = latestOf.get(params.get("a") || saved.a) || null;
  let b = latestOf.get(params.get("b") || saved.b) || null;
  if (a && b && a.kind !== b.kind) b = null;
  const topTwo = (kind) => (kind === "team"
    ? dayRows.filter((r) => r.kind === "team" && r.net_rtg != null).sort((x, y) => y.net_rtg - x.net_rtg || cmpStr(x.item_id, y.item_id))
    : leaders(dayRows, "points", 2, tg));
  if (!a) [a, b] = [topTwo(b ? b.kind : "player")[0] || null, b];
  if (!b) b = topTwo(a ? a.kind : "player").find((r) => r.item_id !== a?.item_id) || null;

  const label = (r) => (r.kind === "player" ? `${r.item} · ${r.team}` : r.item);
  const body = h("div", {});
  const pickers = h("div", { class: "vs-pickers" });

  function picker(slot) {
    const current = slot === "a" ? a : b;
    const kind = (a || b)?.kind || "player";
    const listId = `pick-${slot}`;
    const input = h("input", { type: "search", list: listId, placeholder: kind === "team" ? "Pick a team…" : "Pick a player…",
                               "aria-label": `${slot === "a" ? "First" : "Second"} ${kind}`, autocomplete: "off" });
    const options = [...latestOf.values()].filter((r) => r.kind === kind).sort((x, y) => cmpStr(x.item, y.item));
    const dl = h("datalist", { id: listId }, options.map((r) => h("option", { value: label(r) })));
    input.addEventListener("change", () => {
      const v = input.value.trim().toLowerCase();
      const hit = options.find((r) => label(r).toLowerCase() === v || r.item.toLowerCase() === v);
      if (!hit) return;
      if (slot === "a") a = hit; else b = hit;
      paint();
    });
    return h("div", { class: `card vs-pick ${slot}` },
      h("span", { class: "vs-key", style: `background:var(--${slot === "a" ? "s1" : "s2"})` }),
      current ? avatar(current, { size: 64 }) : null,
      h("div", { class: "vs-who" },
        current ? h("div", { class: "vs-name" }, nameLink(current)) : h("div", { class: "muted", text: "Nobody picked" }),
        current ? h("div", { class: "muted small" }, current.kind === "player" ? [teamLogo(current.team, 16), ` ${current.team} · ${current.position} · ${plural(current.games, "game")}`]
          : `${current.wins != null ? `${current.wins}–${current.losses} · ` : ""}${plural(current.games, "game")}`) : null,
        h("label", { class: "field" }, "Change", input), dl));
  }

  function paint() {
    store("nst-compare", { a: a?.item_id, b: b?.item_id });
    const q = new URLSearchParams();
    if (a) q.set("a", a.item_id);
    if (b) q.set("b", b.item_id);
    history.replaceState(null, "", `?${q}`);
    const kind = (a || b)?.kind || "player";
    const kindSeg = h("div", { class: "seg", role: "group", "aria-label": "Compare" },
      [["player", "Players"], ["team", "Teams"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": kind === k ? "true" : "false", text: t,
        onclick: () => { if (kind !== k) { [a, b] = topTwo(k); paint(); } } })));
    pickers.replaceChildren(picker("a"), h("div", { class: "vs-mid", text: "vs" }), picker("b"));
    if (!a || !b) { body.replaceChildren(emptyState("Pick two to compare.")); app.replaceChildren(headEl(kindSeg), pickers, body); return; }

    const stats = kind === "team" ? TEAM_STATS : PLAYER_STATS;
    const vrows = stats.map((s) => {
      const meta = STAT[s];
      const va = a[s], vb = b[s];
      let better = null;
      if (va != null && vb != null && va !== vb && s !== "games") better = (meta.lowerIsBetter ? va < vb : va > vb) ? "a" : "b";
      const unit = meta.pct ? "%" : "";
      return { label: meta.label, a: va, b: vb, aText: fmtValue(s, va) + (va != null ? unit : ""), bText: fmtValue(s, vb) + (vb != null ? unit : ""), better };
    });
    const winsA = vrows.filter((r) => r.better === "a").length, winsB = vrows.filter((r) => r.better === "b").length;
    const summary = h("p", { class: "vs-summary" }, h("strong", { text: a.item }), ` is better in ${winsA} of these, `,
      h("strong", { text: b.item }), ` in ${winsB}. `, h("span", { class: "muted", text: "Games played is shown but not counted." }));

    const parts = [
      h("section", { class: "section" },
        h("div", { class: "section-head" }, h("h2", { text: "Season, side by side" }),
          h("p", { text: `Stats through ${fmtDay(day)}. Each row's bars are scaled to the larger value; the better one is in bold.` })),
        h("div", { class: "card pad" },
          h("div", { class: "legend" },
            h("span", {}, h("span", { class: "key", style: "background:var(--s1)" }), a.item),
            h("span", {}, h("span", { class: "key", style: "background:var(--s2)" }), b.item)),
          summary, versus(vrows)),
        h("div", { class: "card", style: "margin-top:12px" }, tableView(
          [{ key: "label", label: "Stat" }, { key: "aText", label: a.item }, { key: "bText", label: b.item }], vrows))),
    ];

    if (kind === "player") {
      const pstats = ["points", "rebounds", "assists", "steals", "blocks", "ts_pct", "fg3_pct", "ast_to", "turnovers"];
      const pr = pstats.map((s) => ({ s, pa: percentile(pool, s, a[s], STAT[s].lowerIsBetter), pb: percentile(pool, s, b[s], STAT[s].lowerIsBetter) }));
      parts.push(h("section", { class: "section" },
        h("div", { class: "section-head" }, h("h2", { text: "League percentiles" }),
          h("p", { text: `Against all ${pool.length} rotation players (half their team's games or more, 15+ minutes). 90th = better than 90% of them.` })),
        h("div", { class: "card pad" }, versus(pr.map(({ s, pa, pb }) => ({
          label: STAT[s].lowerIsBetter ? `${STAT[s].label} (fewer is better)` : STAT[s].label, a: pa, b: pb,
          aText: pa == null ? "–" : ordinal(pa), bText: pb == null ? "–" : ordinal(pb),
          better: pa == null || pb == null || pa === pb ? null : pa > pb ? "a" : "b" }))))));

      const fa = hot.get(a.item_id), fb = hot.get(b.item_id);
      const formCell = (f) => (f ? `${fmtStat(f.recent.points)} in the last ${f.span} (${f.change >= 0 ? "+" : "−"}${fmtStat(Math.abs(f.change))} on before)` : "not enough tracked games");
      const lastGames = (r) => {
        const lines = gameLog(rows, r.item_id).lines.slice(0, 5);
        return lines.length ? h("ol", { class: "mini-log" }, lines.map((g) => h("li", {},
          h("span", { class: "muted", text: fmtDay(g.date) }), h("strong", { text: ` ${g.points} pts` }), ` · ${g.rebounds} reb · ${g.assists} ast · ${g.fgm}-${g.fga} FG`)))
          : emptyState("No tracked games yet.");
      };
      parts.push(h("section", { class: "section" },
        h("div", { class: "section-head" }, h("h2", { text: "Recent games" }), h("p", { text: "Form is points per game over the last 5 tracked games against the average before them." })),
        h("div", { class: "vs-grid" }, [a, b].map((r, i) => h("div", { class: "card pad" },
          h("h3", {}, h("span", { class: "vs-key inline", style: `background:var(--${i ? "s2" : "s1"})` }), r.item),
          h("p", { class: "muted small", text: `Form: ${formCell(i ? fb : fa)}` }),
          lastGames(r))))));
    }
    body.replaceChildren(...parts);
    app.replaceChildren(headEl(kindSeg), pickers, body);
  }
  paint();
}

function headEl(kindSeg) {
  return h("div", { class: "page-head" },
    h("div", {},
      h("div", { class: "eyebrow", text: "Compare" }),
      h("h1", { text: "Head to head" }),
      h("p", { class: "lede", text: "Two players or two teams, every stat side by side. Pick from the boxes, or use \"Compare with…\" on any profile." })),
    h("div", { class: "field" }, "Compare", kindSeg));
}
