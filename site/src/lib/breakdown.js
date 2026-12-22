// PCE breakdown: draws the nested table and the category panel from the settings.
// Every number comes from the pipeline's files; the browser only chooses, sorts and formats.
import { register } from "./csv.js";
import { month, rateOf } from "./format.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./breakdown-view.js";
import { drawSeries } from "./series-panel.js";

const data = JSON.parse(document.getElementById("breakdown-data").textContent);
const idx = view.index(data.rows);
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const byId = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
};

const state = Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
state.query = url.get("breakdown-q", (v) => typeof v === "string" && v.length <= 40, "");
state.row = url.get("breakdown-row", (v) => idx.byId.has(v), null);
state.range = url.get("breakdown-range", view.RANGES.map(([v]) => v), null); // null: the rate's default
let open = view.defaultOpen(idx, state.from);

// Larger data load on first use: recent months for "By month", one file per row for the panel.
const cache = new Map();
const load = (path) => {
  if (!cache.has(path)) cache.set(path, fetch(`${base}data/${path}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))));
  return cache.get(path);
};
let recent = null;
const history = new Map();

const fmtRate = (v) => rateOf(state.rate, v);
const fmtShare = (v) => (v === null || v === undefined ? "–" : v.toFixed(Math.abs(v) < 1 ? 2 : 1).replace("-", "−"));
const unit = () => "pp";

/** The months "By month" shows: the latest twelve at most. */
const shown = () => data.months.slice(-view.MAX_MONTHS);

function head(months) {
  // By month: no separate rate column, the newest month shows it
  // By month: no Share column (it could only be half in view) and no separate rate column
  const cells = [el("th", { scope: "col", class: "cat", text: "Category" })];
  if (!months) cells.push(el("th", { scope: "col", class: "wide", text: "Share, %" }), el("th", { scope: "col", text: view.RATES[state.rate] }));
  // oldest to newest, left to right; phones keep the three newest
  if (months) shown().forEach((m, i, all) => cells.push(el("th", { scope: "col", class: `month${i < all.length - 3 ? " wide" : ""}`, text: month(m).replace(" 20", " ") })));
  else cells.push(el("th", { scope: "col", class: "barcol", text: view.BARS[state.bar] }));
  byId("breakdown-table").tHead.replaceChildren(el("tr", {}, ...cells));
}

function bar(value, scale) {
  const td = el("td", { class: "barcol" });
  const cell = el("div", { class: "bar-cell" });
  td.append(cell);
  if (value === null || value === undefined) {
    cell.append(el("span", { class: "bar-num", text: "–" }));
    return td;
  }
  const box = view.barBox(value, scale);
  const tone = state.bar === "contribution" ? "plain" : value >= 0 ? "up" : "down";
  // the zero line shows only when some bars are negative
  const track = el("span", { class: "bar-track", "aria-hidden": "true", style: scale.zero > 0 ? `--zero: ${scale.zero * 100}%` : "" });
  if (scale.zero > 0) track.classList.add("has-negative");
  track.append(el("span", { class: `bar-fill ${tone}`, style: `left: ${box.left}%; width: ${box.width}%` }));
  cell.append(track, el("span", { class: "bar-num", text: view.points(value, view.digitsFor(state)) }));
  return td;
}

function saveSettings() {
  for (const [key, setting] of Object.entries(view.SETTINGS)) url.set(setting.name, state[key], setting.fallback);
  url.set("breakdown-q", state.query, "");
  url.set("breakdown-row", state.row ?? "", "");
  url.set("breakdown-range", state.range ?? "", "");
}

function draw() {
  saveSettings();
  sync();
  const rows = view.visible(data, idx, state, open, state.query);
  // one scale for every visible row, the start row included
  const scale = view.barScale(rows.map((r) => view.barValue(r.row, state)));
  const months = state.view === "months";
  const legend = view.legend(data, state.rate);
  byId("breakdown-legend").hidden = !months;
  byId("legend-above").textContent = legend.above;
  byId("legend-falling").textContent = legend.falling;
  byId("legend-between").textContent = legend.between;
  byId("breakdown-month-note").hidden = !months;
  // the bar setting has no meaning in "By month"
  byId("breakdown-settings").querySelector('[data-setting="bar"]').hidden = months;
  byId("breakdown-title").textContent = `${view.startName(idx, state.from)}: ${view.RATES[state.rate]}, share of spending and ${months ? "recent months" : view.BARS[state.bar].toLowerCase()}`;
  byId("breakdown-subtitle").textContent = `Percent${months ? "" : "; contributions in percentage points of PCE"}. ${state.layout === "ranked" ? "Lowest-level categories, ranked. " : ""}${month(data.as_of)}.`;
  head(months);
  byId("breakdown-table").classList.toggle("months", months);
  if (months && !recent) load("pce-breakdown-recent.json").then((d) => { recent = d; draw(); });
  const body = rows.map(({ row, level, hasKids, open: isOpen }) => {
    const th = el("th", { scope: "row", class: "cat" });
    const name = el("div", { class: "cat-inner", style: `--level: ${level}` });
    th.append(name);
    if (hasKids) {
      const twisty = el("button", { type: "button", class: "twisty", "aria-expanded": String(isOpen), "aria-label": `${isOpen ? "Close" : "Open"} ${row.name}` });
      twisty.textContent = isOpen ? "▾" : "▸";
      twisty.addEventListener("click", () => {
        if (open.has(row.id)) open.delete(row.id);
        else open.add(row.id);
        draw();
      });
      name.append(twisty);
    } else name.append(el("span", { class: "twisty-space" }));
    const pick = el("button", { type: "button", class: "pick", text: row.name, "aria-pressed": String(state.row === row.id) });
    pick.addEventListener("click", () => choose(row.id));
    name.append(pick);
    const tr = el("tr", { "data-id": row.id, class: `${state.row === row.id ? "chosen " : ""}level-${state.layout === "ranked" ? "flat" : Math.min(level, 3)}` }, th);
    if (!months) tr.append(el("td", { class: "wide", text: fmtShare(view.shareValue(row, state)) }));
    if (months) {
      const values_ = (recent?.rows[row.id]?.[state.rate] ?? data.months.map(() => null)).slice(-view.MAX_MONTHS);
      values_.forEach((v, i) => tr.append(el("td", { class: `month tone-${view.tone(v, data.reference[state.rate], state.rate) || "none"}${i < values_.length - 3 ? " wide" : ""}`, text: recent ? view.monthText(v, state.rate) : "…" })));
    } else tr.append(el("td", { text: fmtRate(view.rateValue(row, state)) }), bar(view.barValue(row, state), scale));
    return tr;
  });
  byId("breakdown-table").tBodies[0].replaceChildren(...body);
  // by month opens at the newest month, on the right
  const scroller = document.querySelector(".breakdown-scroll");
  if (months) scroller.scrollLeft = scroller.scrollWidth;
  byId("breakdown-count").textContent = `${rows.length} ${rows.length === 1 ? "row" : "rows"} shown${state.query ? ` for “${state.query}”` : ""}.`;
  register("breakdown-view", () => view.table(data, rows, state, { release: data.release }));
  if (state.row) drawPanel();
}

/* ---- The category panel: time series first, parts second, source last ---- */

const panelNode = byId("breakdown-detail");
const narrow = () => !window.matchMedia("(min-width: 88rem)").matches;

/** Make a row visible in the table: open the way to it, then show and highlight it. */
function reveal(id) {
  if (state.layout === "nested") {
    const start = state.from;
    let r = idx.byId.get(id);
    const way = [];
    while (r && r.parent !== null && r.id !== start) {
      way.push(r.parent);
      r = idx.byId.get(r.parent);
    }
    if (r?.id !== start) {
      state.from = "1";
      open = view.defaultOpen(idx, "1");
    }
    way.forEach((p) => open.add(p));
  }
}

function choose(id, fromPanel = false) {
  state.row = id;
  if (fromPanel) reveal(id);
  draw();
  panelNode.hidden = false;
  if (narrow()) {
    panelNode.classList.add("overlay");
    if (!fromPanel) byId("detail-close").focus();
  }
  if (fromPanel && !narrow()) document.querySelector(`tr[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
}

byId("detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  panelNode.hidden = true;
  panelNode.classList.remove("overlay");
  draw();
  document.querySelector(`tr[data-id="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panelNode.hidden && panelNode.classList.contains("overlay")) byId("detail-close").click();
});

function needHistory(id) {
  if (history.has(id)) return null;
  return load(`pce-breakdown/${id}.json`).then((h) => history.set(id, h));
}

function drawPanel() {
  const row = idx.byId.get(state.row);
  const other = view.compareWith(idx, row.id, state.compare);
  const range = state.range ?? view.defaultRange(state.rate);
  panelNode.hidden = false;
  byId("detail-title").textContent = `${row.name}`;
  // BEA's official name, when the page uses a plainer one
  byId("detail-bea").hidden = !row.bea || row.bea === row.name;
  byId("detail-bea").textContent = `BEA name: ${row.bea}`;
  byId("detail-trail").textContent = view.trail(idx, row.id).slice(0, -1).join(" › ") || "Total";
  const facts = [
    [view.RATES[state.rate], `${fmtRate(view.rateValue(row, state))}%`],
    [`Share of PCE spending, start of ${view.RATES[state.rate]} window`, `${fmtShare(view.shareValue(row, state))}%`],
    [view.BARS[state.bar], `${view.points(view.barValue(row, state), view.digitsFor(state))} ${unit()}`],
  ];
  byId("detail-facts").replaceChildren(...facts.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  for (const b of document.querySelectorAll("#detail-ranges button")) b.setAttribute("aria-pressed", String(b.value === range));
  byId("detail-compare").value = state.compare;
  // parts, by the table's bar setting
  const parts = view.parts(idx, row.id, state);
  byId("detail-parts-block").hidden = !parts.length;
  byId("detail-parts-title").textContent = `Largest parts, ${view.BARS[state.bar].toLowerCase()} (${view.RATES[state.rate]})`;
  byId("detail-parts").replaceChildren(...parts.map((p) => {
    const button = el("button", { type: "button", class: "pick", text: p.name });
    button.addEventListener("click", () => choose(p.id, true));
    return el("li", {}, button, el("span", { class: "part-num", text: `${view.points(view.barValue(p, state), view.digitsFor(state))} ${unit()}` }));
  }));
  byId("detail-source").textContent = row.line
    ? `BEA Table ${data.tables.prices}, line ${row.line}; spending from Table ${data.tables.spending}.`
    : "Our calculation: core services (Table 2.4.4U, line 376) without housing (line 153), by spending share.";
  const waiting = [needHistory(row.id), other ? needHistory(other.id) : null].filter(Boolean);
  if (waiting.length) {
    byId("detail-chart").textContent = "Loading…";
    Promise.all(waiting).then(drawPanel, () => (byId("detail-chart").textContent = "Could not load the history."));
    return;
  }
  const model = view.panel(data, row, history.get(row.id), state, range, other, other ? history.get(other.id) : null);
  drawSeries(byId("detail-chart"), byId("detail-key"), model);
}

for (const b of document.querySelectorAll("#detail-ranges button")) {
  b.addEventListener("click", () => {
    state.range = b.value === view.defaultRange(state.rate) ? null : b.value;
    saveSettings();
    drawPanel();
  });
}
byId("detail-compare").addEventListener("change", (e) => {
  state.compare = e.target.value;
  saveSettings();
  drawPanel();
});

/* ---- Settings ---- */

let shownFrom = state.from;
const sync = toolbar("breakdown-settings", state, () => {
  if (state.from !== shownFrom) open = view.defaultOpen(idx, (shownFrom = state.from));
  draw();
});
const search = byId("breakdown-search");
search.value = state.query;
search.addEventListener("input", () => {
  state.query = search.value;
  draw();
});
byId("breakdown-open-all").addEventListener("click", () => {
  open = view.allOpen(idx, state.from);
  draw();
});
byId("breakdown-close-all").addEventListener("click", () => {
  open = new Set();
  draw();
});
byId("breakdown-copy").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(location.href);
    e.target.textContent = "Link copied";
  } catch {
    e.target.textContent = "Copy failed: use the address bar";
  }
  setTimeout(() => (e.target.textContent = "Copy link"), 2000);
});
if (state.row && narrow()) panelNode.classList.add("overlay");
draw();
