// PCE breakdown: draws the nested table and the category panel from the settings.
// Every number comes from pce_breakdown.json; the browser only chooses, sorts and formats.
import * as Plot from "@observablehq/plot";
import { register } from "./csv.js";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./breakdown-view.js";

const data = JSON.parse(document.getElementById("breakdown-data").textContent);
const idx = view.index(data.rows);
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
let open = view.defaultOpen(idx, state.from);

// Monthly history and yearly rates load the first time "By month" or a row is chosen.
let detail = null;
let loading = null;
function loadDetail() {
  loading ??= fetch(`${import.meta.env.BASE_URL.replace(/\/?$/, "/")}data/pce-breakdown-detail.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((d) => (detail = d));
  return loading;
}

const fmtRate = (v) => (v === null || v === undefined ? "–" : rate(v));
const fmtShare = (v) => (v === null || v === undefined ? "–" : v.toFixed(Math.abs(v) < 1 ? 2 : 1).replace("-", "−"));

function head() {
  const months = state.view === "months";
  const cells = [el("th", { scope: "col", text: "Category" }), el("th", { scope: "col", class: "wide", text: "Share, %" }),
    el("th", { scope: "col", text: view.RATES[state.rate] }), el("th", { scope: "col", class: "wide", text: "Normal" })];
  // newest month first, so it is always in view; phones keep the three newest
  if (months) [...data.months].reverse().forEach((m, i) => cells.push(el("th", { scope: "col", class: `month${i >= 3 ? " wide" : ""}`, text: month(m).replace(" 20", " ") })));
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
  cell.append(track, el("span", { class: "bar-num", text: view.points(value) }));
  return td;
}

function draw() {
  for (const [key, setting] of Object.entries(view.SETTINGS)) url.set(setting.name, state[key], setting.fallback);
  url.set("breakdown-q", state.query, "");
  url.set("breakdown-row", state.row ?? "", "");
  sync();
  const rows = view.visible(data, idx, state, open, state.query);
  const values = rows.filter((r) => r.level > 0 || state.layout === "ranked").map((r) => Math.abs(view.barValue(r.row, state) ?? 0));
  const scale = Math.max(...values, 1e-9);
  const months = state.view === "months";
  byId("breakdown-legend").hidden = !months;
  for (const n of document.querySelectorAll("#breakdown-legend .near")) n.textContent = view.nearLabel(state.rate);
  byId("breakdown-title").textContent = `${view.STARTS[state.from]}: ${view.RATES[state.rate]}, share of spending and ${months ? "recent months" : view.BARS[state.bar].toLowerCase()}`;
  byId("breakdown-subtitle").textContent = `Percent${months ? "" : state.bar === "difference" ? "; difference in points" : "; contributions in percentage points of PCE"}. ${state.layout === "ranked" ? "Lowest-level categories, ranked. " : ""}${month(data.as_of)}.`;
  head();
  if (months && !detail) {
    loadDetail().then(draw);
  }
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
      const recent = [...(detail?.rows[row.id]?.recent[state.rate] ?? data.months.map(() => null))].reverse();
      recent.forEach((v, i) => tr.append(el("td", { class: `month tone-${view.tone(v, row.normals[state.rate], state.rate) || "near"}${i >= 3 ? " wide" : ""}`, text: detail ? fmtRate(v) : "…" })));
    } else tr.append(bar(view.barValue(row, state), scale));
    return tr;
  });
  byId("breakdown-table").tBodies[0].replaceChildren(...body);
  byId("breakdown-count").textContent = `${rows.length} ${rows.length === 1 ? "row" : "rows"} shown${state.query ? ` for “${state.query}”` : ""}.`;
  byId("breakdown-reading").textContent = view.reading(data, idx, state).join(" ");
  register("breakdown-view", () => view.table(data, rows, state));
  if (state.row) drawDetail();
}

/* ---- The category panel ---- */

const panel = byId("breakdown-detail");
const narrow = () => !window.matchMedia("(min-width: 88rem)").matches;

function choose(id) {
  state.row = id;
  draw();
  panel.hidden = false;
  if (narrow()) {
    panel.classList.add("overlay");
    byId("detail-close").focus();
  }
}

byId("detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  panel.hidden = true;
  panel.classList.remove("overlay");
  draw();
  document.querySelector(`tr[data-id="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panel.hidden && panel.classList.contains("overlay")) byId("detail-close").click();
});

function drawDetail() {
  const row = idx.byId.get(state.row);
  panel.hidden = false;
  byId("detail-title").textContent = row.name;
  byId("detail-trail").textContent = view.trail(idx, row.id).slice(0, -1).join(" › ") || "Total";
  const facts = [
    ["Share of PCE spending", `${fmtShare(row.share)}%`],
    [view.RATES[state.rate], `${fmtRate(view.rateValue(row, state))}%`],
    [`Normal, ${data.normal_years.join("–")}`, `${fmtRate(row.normals[state.rate])}%`],
    [view.BARS[state.bar], `${view.points(view.barValue(row, state))}${state.bar === "difference" ? " points" : " pp"}`],
  ];
  byId("detail-facts").replaceChildren(...facts.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  byId("detail-source").textContent = row.line
    ? `BEA Table ${data.tables.prices}, line ${row.line}${row.bea && row.bea !== row.name ? ` (“${row.bea}”)` : ""}.`
    : "Our calculation: core services (Table 2.4.4U, line 376) without housing (line 153), by spending share.";
  if (!detail) {
    byId("detail-readout").textContent = "Loading…";
    loadDetail().then(drawDetail);
    return;
  }
  const d = detail.rows[row.id];
  const years = d.yearly.map(([m, v]) => ({ m, v, date: new Date(`${m}-01T00:00:00Z`) }));
  const holder = byId("detail-chart");
  const width = Math.max(240, Math.floor(holder.clientWidth));
  const values = [...years.map((y) => y.v), row.normal].filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...values))), Math.max(1, Math.ceil(Math.max(...values)))];
  const say = (y) => `${y.m.endsWith("-12") ? y.m.slice(0, 4) : month(y.m)}: y/y ${fmtRate(y.v)}%; normal ${fmtRate(row.normal)}%`;
  const latest = years.at(-1);
  const chart = Plot.plot({
    width, height: 200, marginLeft: 0, marginRight: 64, marginTop: 16, marginBottom: 28, style: fig.chartStyle,
    ariaLabel: `${row.name}: y/y in December of each year, with its normal`,
    x: { type: "point", domain: years.map((y) => y.m), label: null, padding: 0.3 },
    y: { domain, label: null },
    marks: [
      fig.grid((t) => rate(t).replace(/\.0$/, ""), 4), fig.baseline(),
      Plot.axisX({ tickSize: 0, fill: "var(--muted)", fontSize: 13, tickFormat: (m, i) => (m.endsWith("-12") ? (i % 2 ? "" : m.slice(0, 4)) : month(m).slice(0, 3)) }),
      Plot.ruleY([0], { stroke: "var(--line)" }),
      row.normal === null ? null : Plot.ruleY([row.normal], { stroke: "var(--muted)", strokeDasharray: "4 3" }),
      row.normal === null ? null : Plot.text([row.normal], { y: (d) => d, frameAnchor: "right", dx: 60, text: () => "normal", fill: "var(--muted)", fontSize: 13, textAnchor: "end" }),
      Plot.lineY(years, { x: "m", y: (y) => y.v ?? NaN, stroke: "var(--s1)", strokeWidth: 2 }),
      Plot.dot(years, { x: "m", y: (y) => y.v ?? NaN, fill: "var(--s1)", r: 2.5 }),
      Plot.ruleX(years, Plot.pointerX({ x: "m", stroke: "var(--line)" })),
      fig.gridLabels((t) => rate(t).replace(/\.0$/, ""), 4),
    ],
  });
  const readout = byId("detail-readout");
  readout.textContent = say(latest);
  chart.addEventListener("input", () => (readout.textContent = say(chart.value ?? latest)));
  holder.replaceChildren(chart);
  byId("detail-months-title").textContent = `Recent months, ${view.RATES[state.rate]}`;
  const recent = d.recent[state.rate];
  byId("detail-months").tBodies[0].replaceChildren(...data.months.map((m, i) => i).reverse().map((i) =>
    el("tr", {}, el("th", { scope: "row", text: month(data.months[i]) }), el("td", { class: `month tone-${view.tone(recent[i], row.normals[state.rate], state.rate) || "near"}`, text: fmtRate(recent[i]) }))));
}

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
if (state.row && narrow()) panel.classList.add("overlay");
draw();
