// PCE breakdown: draws the nested table and the category panel from the settings.
// Every number comes from the pipeline's files; the browser only chooses, sorts and formats.
import * as Plot from "@observablehq/plot";
import { register } from "./csv.js";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./breakdown-view.js";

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

const fmtRate = (v) => (v === null || v === undefined ? "–" : rate(v));
const fmtShare = (v) => (v === null || v === undefined ? "–" : v.toFixed(Math.abs(v) < 1 ? 2 : 1).replace("-", "−"));
const unit = () => (state.bar === "difference" ? "points" : "pp");

function head(months) {
  const cells = [el("th", { scope: "col", text: "Category" }), el("th", { scope: "col", class: "wide", text: "Share, %" }),
    el("th", { scope: "col", text: view.RATES[state.rate] }), el("th", { scope: "col", class: "wide", text: "Normal" })];
  // oldest to newest, left to right; phones keep the three newest
  if (months) data.months.forEach((m, i) => cells.push(el("th", { scope: "col", class: `month${i < data.months.length - 3 ? " wide" : ""}`, text: month(m).replace(" 20", " ") })));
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
  const width = Math.min(50, (Math.abs(value) / scale) * 50);
  const tone = state.bar === "contribution" ? "plain" : value >= 0 ? "up" : "down";
  const track = el("span", { class: "bar-track", "aria-hidden": "true" });
  track.append(el("span", { class: `bar-fill ${tone}`, style: `${value >= 0 ? "left" : "right"}: 50%; width: ${width}%` }));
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
  const values = rows.filter((r) => r.level > 0 || state.layout === "ranked").map((r) => Math.abs(view.barValue(r.row, state) ?? 0));
  const scale = Math.max(...values, 1e-9);
  const months = state.view === "months";
  const band = view.band(data, state.rate);
  byId("breakdown-legend").hidden = !months;
  byId("breakdown-band").textContent = band.text;
  byId("breakdown-title").textContent = `${view.STARTS[state.from]}: ${view.RATES[state.rate]}, share of spending and ${months ? "recent months" : view.BARS[state.bar].toLowerCase()}`;
  byId("breakdown-subtitle").textContent = `Percent${months ? "" : state.bar === "difference" ? "; difference in points" : "; contributions in percentage points of PCE"}. ${state.layout === "ranked" ? "Lowest-level categories, ranked. " : ""}${month(data.as_of)}.`;
  head(months);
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
    const tr = el("tr", { "data-id": row.id, class: `${state.row === row.id ? "chosen " : ""}level-${state.layout === "ranked" ? "flat" : Math.min(level, 3)}` }, th,
      el("td", { class: "wide", text: fmtShare(row.share) }), el("td", { text: fmtRate(view.rateValue(row, state)) }), el("td", { class: "wide muted", text: fmtRate(row.normals[state.rate]) }));
    if (months) {
      const values_ = recent?.rows[row.id]?.[state.rate] ?? data.months.map(() => null);
      values_.forEach((v, i) => tr.append(el("td", { class: `month tone-${view.tone(v, row.normals[state.rate], band.width) || "near"}${i < values_.length - 3 ? " wide" : ""}`, text: recent ? fmtRate(v) : "…" })));
    } else tr.append(bar(view.barValue(row, state), scale));
    return tr;
  });
  byId("breakdown-table").tBodies[0].replaceChildren(...body);
  // by month opens at the newest month, on the right
  const scroller = document.querySelector(".breakdown-scroll");
  if (months) scroller.scrollLeft = scroller.scrollWidth;
  byId("breakdown-count").textContent = `${rows.length} ${rows.length === 1 ? "row" : "rows"} shown${state.query ? ` for “${state.query}”` : ""}.`;
  byId("breakdown-reading").textContent = view.reading(data, idx, state).join(" ");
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
  byId("detail-trail").textContent = view.trail(idx, row.id).slice(0, -1).join(" › ") || "Total";
  const facts = [
    [view.RATES[state.rate], `${fmtRate(view.rateValue(row, state))}%`],
    [`Normal, ${data.normal_years.join("–")}, ${view.RATES[state.rate]}`, `${fmtRate(row.normals[state.rate])}%`],
    ["Share of PCE spending", `${fmtShare(row.share)}%`],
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
    ? `BEA Table ${data.tables.prices}, line ${row.line}${row.bea && row.bea !== row.name ? ` (“${row.bea}”)` : ""}; spending from Table ${data.tables.spending}.`
    : "Our calculation: core services (Table 2.4.4U, line 376) without housing (line 153), by spending share.";
  const waiting = [needHistory(row.id), other ? needHistory(other.id) : null].filter(Boolean);
  if (waiting.length) {
    byId("detail-readout").textContent = "Loading…";
    Promise.all(waiting).then(drawPanel, () => (byId("detail-readout").textContent = "Could not load the history."));
    return;
  }
  const model = view.panel(row, history.get(row.id), state, range, other, other ? history.get(other.id) : null);
  chartPanel(model);
}

function chartPanel(model) {
  const holder = byId("detail-chart");
  const width = Math.max(240, Math.floor(holder.clientWidth));
  const toDate = (m) => new Date(`${m}-01T00:00:00Z`);
  const pts = model.points.map((p) => ({ ...p, date: toDate(p.month) }));
  const cmp = model.compare ? model.compare.points.map((p) => ({ ...p, date: toDate(p.month) })) : [];
  const values = [...pts, ...cmp].map((p) => p.value).concat(model.normal ?? []).filter((v) => v !== null);
  const domain = [Math.min(0, ...values), Math.max(0, ...values)];
  const pad = (domain[1] - domain[0]) * 0.05;
  domain[0] -= domain[0] < 0 ? pad : 0;
  domain[1] += pad;
  const dates = [toDate(model.from), toDate(pts.at(-1)?.month ?? model.from)];
  const tick = (d) => String(Number(d.toFixed(model.kind === "columns" ? 2 : 1))).replace("-", "−");
  const byMonth = new Map(cmp.map((p) => [p.month, p.value]));
  const say = (p) => `${month(p.month)}: ${model.label} ${fmtRate(p.value)}%${model.compare ? `; ${model.compare.name} ${fmtRate(byMonth.get(p.month))}%` : ""}`;
  const latest = pts.at(-1);
  // the panel is narrow: tick labels sit left of the plot, and dates are short
  const years = (dates[1] - dates[0]) / 31557600000;
  const xAxis = Plot.axisX({ ticks: years < 3 ? "6 months" : years < 9 ? "1 year" : "5 years", tickSize: 0, fill: "var(--muted)", fontSize: 13,
    tickFormat: years < 3 ? (d) => `${month(d.toISOString().slice(0, 7)).slice(0, 3)} ${String(d.getUTCFullYear()).slice(2)}` : "%Y" });
  const marks = [
    Plot.gridY({ ticks: 4, stroke: "var(--grid)", strokeOpacity: 1 }), fig.baseline(),
    Plot.axisY({ ticks: 4, tickSize: 0, tickFormat: tick, fill: "var(--muted)", fontSize: 13, label: null }),
    xAxis,
    Plot.ruleY([0], { stroke: "var(--line)" }),
    model.kind === "columns"
      ? Plot.rectY(pts, { x1: (p) => p.date, x2: (p) => new Date(Date.UTC(p.date.getUTCFullYear(), p.date.getUTCMonth(), 26)), y: "value", fill: "var(--s1)" })
      : Plot.lineY(pts, { x: "date", y: "value", stroke: "var(--s1)", strokeWidth: 2 }),
    model.compare ? Plot.lineY(cmp, { x: "date", y: "value", stroke: "var(--s3)", strokeWidth: 1.25, strokeDasharray: "1.5 3" }) : null,
    model.normal === null ? null : Plot.ruleY([model.normal], { stroke: "var(--s2)", strokeDasharray: "5 4", strokeWidth: 1.5 }),
    Plot.ruleX(pts, Plot.pointerX({ x: "date", stroke: "var(--line)" })),
  ];
  const chart = Plot.plot({ width, height: 220, marginLeft: 36, marginRight: 8, marginTop: 16, marginBottom: 28, style: fig.chartStyle,
    ariaLabel: `${model.title}, monthly; the numbers are in the CSV file`, x: { type: "utc", domain: dates, label: null }, y: { domain, label: null }, marks });
  const readout = byId("detail-readout");
  readout.textContent = latest ? say(latest) : "No published value in this period.";
  chart.addEventListener("input", () => (readout.textContent = chart.value ? say(chart.value) : latest ? say(latest) : ""));
  holder.replaceChildren(chart);
  const key = [
    el("span", { class: "key-item" }, el("span", { class: `key-line ${model.kind === "columns" ? "key-col" : ""}` }), ` ${model.label}`),
    model.normal === null ? "" : el("span", { class: "key-item" }, el("span", { class: "key-line key-normal" }), ` normal, ${fmtRate(model.normal)}%`),
    model.compare ? el("span", { class: "key-item" }, el("span", { class: "key-line key-compare" }), ` ${model.compare.name}`) : "",
  ];
  byId("detail-key").replaceChildren(...key);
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
