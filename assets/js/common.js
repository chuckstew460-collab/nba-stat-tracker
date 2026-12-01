// Shared by every page: the nav bar, theme, holiday decorations, data
// loading, CSV parsing, date and number formatting, headshots and logos, the
// shortlist, and the service worker.
import { toRows, STAT } from "./stats.js";

export const DATA = { history: "data/history.csv", status: "data/status.json", nights: "data/nights.json",
                      night: (day) => `data/nights/${day}.json` };
export const REPO_URL = "https://github.com/chuckstew460-collab/nba-stat-tracker";

const PAGES = [
  ["index.html", "Today"],
  ["browse.html", "Browse"],
  ["compare.html", "Compare"],
  ["trends.html", "Trends"],
  ["potn.html", "POTN"],
];

// ------------------------------------------------------------------ DOM helper
// Builds elements with textContent only, so names from the source can never
// inject markup.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/>',
  starOutline: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  check: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.5 12.3l3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  cross: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M8.5 8.5l7 7m0-7l-7 7" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  up: '<path d="M12 6l6 8H6z" fill="currentColor"/>',
  down: '<path d="M12 18l6-8H6z" fill="currentColor"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  x: '<path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  snowflake: '<path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5M9.5 4l2.5 2.5L14.5 4M9.5 20l2.5-2.5 2.5 2.5M4.2 10.6l3.4-.9-.9-3.4M19.8 13.4l-3.4.9.9 3.4M4.2 13.4l3.4.9-.9 3.4M19.8 10.6l-3.4-.9.9-3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z" fill="currentColor"/>',
};

export function icon(name, cls = "") {
  const wrap = document.createElement("span");
  wrap.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cls}">${ICONS[name]}</svg>`;
  return wrap.firstChild;
}

// ------------------------------------------------------------------ storage (never required)
export function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(key) ?? "null");
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* private window or blocked storage: carry on without it */ }
  return null;
}

// ------------------------------------------------------------------ theme
function effectiveTheme() {
  const set = document.documentElement.dataset.theme;
  if (set) return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export const isDark = () => effectiveTheme() === "dark";
function applyTheme(theme) {
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
applyTheme(store("nst-theme"));

// ------------------------------------------------------------------ holiday decorations
// Snow, string lights, trees and Santa hats. On by default from Nov 20 to
// Jan 6; the snowflake button in the nav turns them on or off for good.
// Each page's <head> applies the saved choice before first paint too.
const FESTIVE_KEY = "nst-festive";
export function festiveSeason(d = new Date()) {
  const m = d.getMonth(), day = d.getDate();
  return (m === 10 && day >= 20) || m === 11 || (m === 0 && day <= 6);
}
export const isFestive = () => document.documentElement.classList.contains("festive");
function applyFestive(on) { document.documentElement.classList.toggle("festive", Boolean(on)); }
applyFestive(store(FESTIVE_KEY) ?? festiveSeason());

const svgFrom = (markup) => {
  const wrap = document.createElement("span");
  wrap.innerHTML = markup.trim();
  return wrap.firstChild;
};

// A Santa hat that sits on a headshot (or the brand mark). Hidden unless festive.
export function santaHat(cls = "hat") {
  return svgFrom(`<svg class="${cls}" viewBox="0 0 64 50" aria-hidden="true">
    <path d="M8 38C10 21 18 7 32 5.5 44 4.5 53 10 55.5 21 50.5 16.5 44.5 16.5 41.5 20.5 39.5 26.5 44 33 49.5 38Z" fill="#d42f2f"/>
    <path d="M41.5 20.5C39.5 26.5 44 33 49.5 38H42C38 32 37.5 25.5 41.5 20.5Z" fill="#a51d21"/>
    <path d="M14 30C18 18 25 11 33 9" fill="none" stroke="#ef6b62" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
    <rect x="3.5" y="34" width="52" height="13" rx="6.5" fill="#fbfaf6" stroke="#ddd8cc" stroke-width="1.2"/>
    <circle cx="56" cy="23" r="6.5" fill="#fbfaf6" stroke="#ddd8cc" stroke-width="1.2"/>
  </svg>`);
}

// A green, crooked-tipped hat for the rebounds, steals and blocks leaders:
// the Christmas stealers.
export function grinchHat(cls = "hat") {
  return svgFrom(`<svg class="${cls} grinch" viewBox="0 0 64 50" aria-hidden="true">
    <path d="M8 38C9.5 22 17 9 30 6.5 40 4.5 47.5 7 51 12.5 53.5 17 52 23.5 47 26 46.5 30 47.5 34 50 38Z" fill="#4c9a2a"/>
    <path d="M47 26C46.5 30 47.5 34 50 38H43C41 33.5 41.5 29 44 25.5Z" fill="#2f6b1a"/>
    <path d="M14 30C17.5 19 23.5 12 31 9.5" fill="none" stroke="#86c25a" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>
    <path d="M51 12.5C55 13.5 58.5 17 59 22" fill="none" stroke="#4c9a2a" stroke-width="5" stroke-linecap="round"/>
    <rect x="3.5" y="34" width="52" height="13" rx="6.5" fill="#fbfaf6" stroke="#cfd8c2" stroke-width="1.2"/>
    <circle cx="58.5" cy="25.5" r="6" fill="#fbfaf6" stroke="#cfd8c2" stroke-width="1.2"/>
  </svg>`);
}

// A decorated tree: basketball ornaments, lights and a star.
export function christmasTree(cls = "xmas-tree") {
  return svgFrom(`<svg class="${cls}" viewBox="0 0 120 150" aria-hidden="true">
    <rect x="52" y="128" width="16" height="16" rx="2" fill="#7a4a2a"/>
    <path d="M60 14 98 62H82L108 98H86L114 132H6L34 98H12L38 62H22Z" fill="#1f7a45"/>
    <path d="M60 14 98 62H82L108 98H86L114 132H60Z" fill="#17643a"/>
    <path d="M30 70Q60 84 92 66M22 106Q62 122 100 102" fill="none" stroke="#f4d27a" stroke-width="2" stroke-linecap="round"/>
    <g class="orn"><circle cx="45" cy="80" r="7" fill="#e8772e"/><path d="M38 80h14M45 73v14M40 75.5q5 4.5 0 9M50 75.5q-5 4.5 0 9" stroke="#3b1d0c" stroke-width="1.1" fill="none"/></g>
    <g class="orn"><circle cx="78" cy="112" r="7" fill="#e8772e"/><path d="M71 112h14M78 105v14M73 107.5q5 4.5 0 9M83 107.5q-5 4.5 0 9" stroke="#3b1d0c" stroke-width="1.1" fill="none"/></g>
    <circle cx="74" cy="72" r="5" fill="#d42f2f"/><circle cx="36" cy="112" r="5" fill="#2a78d6"/>
    <circle cx="60" cy="46" r="4.5" fill="#d42f2f"/><circle cx="96" cy="120" r="4" fill="#f4d27a"/>
    <circle class="tw" cx="52" cy="62" r="2.4" fill="#fff6c9"/><circle class="tw" cx="86" cy="96" r="2.4" fill="#fff6c9"/>
    <circle class="tw" cx="26" cy="124" r="2.4" fill="#fff6c9"/><circle class="tw" cx="62" cy="100" r="2.4" fill="#fff6c9"/>
    <path class="star" d="M60 2l3.6 7.4 8.1 1.2-5.9 5.7 1.4 8.1L60 20.6l-7.2 3.8 1.4-8.1-5.9-5.7 8.1-1.2z" fill="#f5c542" stroke="#c98500" stroke-width="1"/>
  </svg>`);
}

// "N days to the Christmas Day games": from Nov 1 to Dec 25, festive only.
export function christmasCountdown(d = new Date()) {
  const y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear();
  const xmas = new Date(y, 11, 25);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((xmas - today) / 86400000);
  if (days < 0 || days > 55) return null;
  return h("span", { class: "countdown festive-only" }, christmasTree("tree-icon"),
    days === 0 ? "It's the NBA's Christmas Day slate!"
      : h("span", {}, h("strong", { text: `${days} day${days === 1 ? "" : "s"}` }), " to the NBA's Christmas Day games"));
}

// ------------------------------------------------------------------ nav bar, footer, PWA
export function initChrome(current) {
  const nav = document.getElementById("site-nav");
  nav.className = "nav";
  const brandMark = h("span", { class: "brand-mark" },
    h("img", { src: "assets/icons/favicon.svg", alt: "", width: 30, height: 30 }), santaHat("hat brand-hat"));
  nav.replaceChildren(
    h("div", { class: "nav-inner" },
      h("a", { class: "brand", href: "index.html" },
        brandMark,
        h("span", { class: "brand-name" }, "Stat Tracker", h("small", { text: "NBA · daily" }))),
      h("nav", { class: "nav-links", "aria-label": "Pages" },
        PAGES.map(([href, label]) =>
          h("a", { href, "aria-current": href === current ? "page" : null, text: label }))),
      h("div", { class: "nav-tools" },
        h("button", { class: "install-btn", id: "install-btn", hidden: true, type: "button", text: "Install app" }),
        h("button", { class: "icon-btn", id: "festive-btn", type: "button" }, icon("snowflake")),
        h("button", { class: "icon-btn", id: "theme-btn", type: "button" }))),
    h("div", { class: "lights festive-only", "aria-hidden": "true" },
      Array.from({ length: 64 }, () => h("i"))),
    h("div", { class: "offline-banner", id: "offline-banner", hidden: true,
               text: "You're offline. Showing the last data this device loaded." }));

  if (!document.querySelector(".snow")) {
    document.body.prepend(h("div", { class: "snow festive-only", "aria-hidden": "true" },
      h("div", { class: "layer l1" }), h("div", { class: "layer l2" }), h("div", { class: "layer l3" })));
  }
  const festiveBtn = document.getElementById("festive-btn");
  const paintFestiveBtn = () => {
    const on = isFestive();
    festiveBtn.setAttribute("aria-pressed", on ? "true" : "false");
    festiveBtn.setAttribute("aria-label", on ? "Turn holiday decorations off" : "Turn holiday decorations on");
    festiveBtn.title = festiveBtn.getAttribute("aria-label");
  };
  festiveBtn.addEventListener("click", () => {
    const next = !isFestive();
    applyFestive(next);
    store(FESTIVE_KEY, next);
    paintFestiveBtn();
    window.dispatchEvent(new Event("festivechange"));
  });
  paintFestiveBtn();

  const themeBtn = document.getElementById("theme-btn");
  const paintThemeBtn = () => {
    const dark = isDark();
    themeBtn.replaceChildren(icon(dark ? "sun" : "moon"));
    themeBtn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    themeBtn.title = themeBtn.getAttribute("aria-label");
  };
  themeBtn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    applyTheme(next);
    store("nst-theme", next);
    paintThemeBtn();
    window.dispatchEvent(new Event("themechange"));
  });
  paintThemeBtn();

  const foot = document.getElementById("site-foot");
  if (foot) {
    foot.replaceChildren(h("div", { class: "treeline festive-only", "aria-hidden": "true" }), h("div", { class: "inner" },
      h("span", { text: "Unofficial fan project. Stats from ESPN's public API, pulled once a day by GitHub Actions. "
        + "Headshots and logos load from ESPN." }),
      h("span", {},
        h("a", { href: REPO_URL, text: "Source & data" }), " · ",
        h("a", { href: `${REPO_URL}/issues`, text: "Daily issues" }))));
  }

  const banner = document.getElementById("offline-banner");
  const paintOnline = () => { banner.hidden = navigator.onLine; };
  addEventListener("online", paintOnline);
  addEventListener("offline", paintOnline);
  paintOnline();

  // Install button (Chromium fires beforeinstallprompt when the site is installable)
  const installBtn = document.getElementById("install-btn");
  let deferred = null;
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    installBtn.hidden = false;
  });
  installBtn.addEventListener("click", async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    installBtn.hidden = true;
  });
  addEventListener("appinstalled", () => { installBtn.hidden = true; });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("service worker", err));
  }
}

// ------------------------------------------------------------------ data
async function get(url) {
  // no-cache: always ask the network (the service worker answers from its
  // cache only when the network is unreachable).
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

export async function loadStatus() {
  return (await get(DATA.status)).json();
}

// Every night's box score summary (tracker/nights.py), oldest first.
export async function loadNights() {
  return (await (await get(DATA.nights)).json()).nights;
}

// Every player line of one night, best EFF first.
export async function loadNight(day) {
  return (await (await get(DATA.night(day))).json()).lines;
}

export async function loadHistory() {
  const text = await (await get(DATA.history)).text();
  const [header, ...lines] = parseCSV(text);
  const records = lines
    .filter((cells) => cells.length === header.length)
    .map((cells) => Object.fromEntries(header.map((col, i) => [col, cells[i]])));
  return toRows(records);
}

// RFC 4180 CSV: quoted fields may hold commas, doubled quotes and newlines.
export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ------------------------------------------------------------------ dates (UTC 'YYYY-MM-DD')
const DAY_MS = 86400000;
const asDate = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayFmtW = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
export const fmtDay = (d) => (d ? dayFmt.format(asDate(d)) : "");
export const fmtWeekday = (d) => (d ? dayFmtW.format(asDate(d)) : "");
export const daysBetween = (a, b) => Math.round((asDate(b) - asDate(a)) / DAY_MS);
export const addDays = (d, n) => new Date(asDate(d).getTime() + n * DAY_MS).toISOString().slice(0, 10);

export function fmtRunTime(iso) {
  const t = new Date(iso);
  const local = t.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric",
                                            hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  const utc = t.toLocaleString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
  return { local, utc: `${utc} UTC` };
}

export function relTime(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

// ------------------------------------------------------------------ numbers
const nf = new Intl.NumberFormat("en-US");
export const fmt = (n) => nf.format(n);
export function fmtStat(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return "–";
  return digits ? v.toFixed(digits) : nf.format(v);
}
export function fmtSigned(v, digits = 1) {
  if (v == null) return "–";
  if (v === 0) return digits ? (0).toFixed(digits) : "0";
  return `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(digits)}`;
}
export const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

// A small signed change with an arrow; `good` flips colors for stats where down is good.
export function delta(v, { digits = 1, lowerIsBetter = false, quiet = false } = {}) {
  if (v == null || v === 0) {
    return quiet ? h("span", { class: "delta flat", "aria-hidden": "true" }) : h("span", { class: "delta flat", text: "–" });
  }
  const up = v > 0;
  const good = lowerIsBetter ? !up : up;
  return h("span", { class: `delta ${good ? "good" : "bad"}`, title: `${fmtSigned(v, digits)} since the previous run` },
    icon(up ? "up" : "down"), Math.abs(v).toFixed(digits));
}

// Player name with team (players) or the team name (teams)
export const who = (r) => (r.kind === "player" && r.team ? `${r.item} · ${r.team}` : r.item);

// Any stat value as the pages show it (win % as .750, streaks as W3 / L2).
export function fmtValue(key, v) {
  const m = STAT[key];
  if (v == null || Number.isNaN(v)) return "–";
  if (key === "win_pct") return v.toFixed(3).replace(/^0(?=\.)/, "");
  if (key === "streak") return v > 0 ? `W${v}` : v < 0 ? `L${-v}` : "–";
  if (key === "games_behind") return v === 0 ? "–" : fmtStat(v, Number.isInteger(v) ? 0 : 1);
  if (m && m.signed) return fmtSigned(v, m.digits);
  return fmtStat(v, m ? m.digits : 1);
}

// ------------------------------------------------------------------ profile links, headshots, logos
export const profileHref = (id) => `profile.html?id=${encodeURIComponent(id)}`;
export function nameLink(r, text = r.item) {
  return h("a", { class: "name-link", href: profileHref(r.item_id), text });
}

// ESPN's image server: headshots by athlete id, logos by team abbreviation,
// resized on ESPN's side (a full headshot is ~200 KB; these are ~30 KB).
const ESPN_IMG = "https://a.espncdn.com/combiner/i?img=";
export const headshotUrl = (itemId) => `${ESPN_IMG}/i/headshots/nba/players/full/${itemId.replace(/^player-/, "")}.png&w=200&h=146`;
export const logoUrl = (abbr) => `${ESPN_IMG}/i/teamlogos/nba/500/${String(abbr).toLowerCase()}.png&w=80&h=80`;
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// A round headshot (players) or logo (teams); hat: a Santa hat on top when festive.
// hat: false, true or "santa" (a Santa hat), or "grinch" (a green one).
export function avatar(r, { size = 56, hat = false } = {}) {
  const isTeam = r.kind === "team";
  const ph = h("span", { class: `ph${isTeam ? " team" : ""}` });
  const img = h("img", { src: isTeam ? logoUrl(r.team) : headshotUrl(r.item_id), alt: "", loading: "lazy",
                         decoding: "async", crossorigin: "anonymous" });
  img.addEventListener("error", () => { ph.replaceChildren(h("span", { class: "initials", text: isTeam ? r.team : initials(r.item) })); });
  ph.append(img);
  return h("span", { class: `avatar${hat ? " has-hat" : ""}`, style: `--size:${size}px` }, ph,
    hat === "grinch" ? grinchHat() : hat ? santaHat() : null);
}

// A small team logo with the abbreviation as its fallback.
export function teamLogo(abbr, size = 22) {
  if (!abbr) return null;
  const wrap = h("span", { class: "logo", style: `--size:${size}px`, title: abbr });
  const img = h("img", { src: logoUrl(abbr), alt: "", loading: "lazy", decoding: "async", crossorigin: "anonymous" });
  img.addEventListener("error", () => { wrap.replaceChildren(h("span", { class: "abbr", text: abbr })); });
  wrap.append(img);
  return wrap;
}

// ------------------------------------------------------------------ shortlist (this browser only)
const SHORTLIST_KEY = "nst-shortlist";
export const shortlist = {
  all() { return store(SHORTLIST_KEY) || {}; },
  has(id) { return Boolean(this.all()[id]); },
  ids() { return Object.keys(this.all()); },
  toggle(row) {
    const list = this.all();
    if (list[row.item_id]) delete list[row.item_id];
    else list[row.item_id] = { item: row.item, team: row.team, kind: row.kind, starred: new Date().toISOString() };
    store(SHORTLIST_KEY, list);
    window.dispatchEvent(new Event("shortlistchange"));
    return Boolean(list[row.item_id]);
  },
  clear() { store(SHORTLIST_KEY, null); window.dispatchEvent(new Event("shortlistchange")); },
};

export function starButton(row, onChange) {
  const btn = h("button", { class: "star-btn", type: "button" });
  const paint = () => {
    const on = shortlist.has(row.item_id);
    btn.replaceChildren(icon(on ? "star" : "starOutline"));
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", `${on ? "Remove" : "Add"} ${row.item} ${on ? "from" : "to"} the shortlist`);
    btn.title = on ? "On your shortlist" : "Add to shortlist";
  };
  btn.addEventListener("click", () => { shortlist.toggle(row); paint(); onChange && onChange(); });
  paint();
  return btn;
}

export function errorBox(err) {
  return h("div", { class: "error-box", role: "alert" },
    h("strong", { text: "The data could not be loaded. " }),
    h("span", { text: navigator.onLine
      ? `(${err.message}) Try reloading the page.`
      : "You're offline and this device has not loaded the data before." }));
}

export function emptyState(text) {
  return h("div", { class: "empty", text });
}
