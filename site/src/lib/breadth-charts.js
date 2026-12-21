// Draws the breadth charts for the chosen index and scope: shares above each threshold, and the
// share with a 3-month rate above the 12-month rate. The switches are kept in the address.
import * as Plot from "@observablehq/plot";
import { counts, customShares, gaps, largest, moveRows, name, percent, rows, titles } from "./breadth.js";
import * as fig from "./figure.js";
import { month } from "./format.js";
import { rangeButtons, within } from "./ranges.js";
import { register } from "./csv.js";
import { breadthAbove, breadthFaster } from "./tables.js";
import * as url from "./url.js";
import { el, onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("breadth-data").textContent);
const T = page.thresholds;
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const next = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
const mid = (r) => new Date((+r.date + +next(r.date)) / 2);
const [LOW, HIGH, STEP] = page.custom_range;
const allowed = (v) => /^\d+(\.\d+)?$/.test(v ?? "") && Number(v) >= LOW && Number(v) <= HIGH && Math.abs((Number(v) - LOW) / STEP - Math.round((Number(v) - LOW) / STEP)) < 1e-9;
// PCE first: finer categories and a denominator that does not change (docs/METHODS.md).
const state = {
  family: url.get("breadth-index", ["cpi", "pce"], "pce"),
  scope: url.get("breadth-scope", ["core", "ex"], "core") === "ex" ? "core_ex_shelter" : "core",
  custom: (() => { const v = url.get("breadth-custom", allowed, null); return v === null ? null : Number(v); })(),
};

/* ---- The reader's threshold: its shares are loaded the first time it is used ---- */

let customFile = null;
let loading = null;
function loadCustom() {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/breadth-custom.json`.replace("//", "/"))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((data) => (customFile = data));
  return loading;
}
const byId = (id) => document.getElementById(id);

function chart(holder, data, lines, label, refs = [0, 100]) {
  const width = Math.max(260, Math.floor(holder.clientWidth));
  const latest = data.findLast((r) => lines.some((l) => r[l.key] !== null));
  const items = lines.map((l, i) => ({ ...l, ...fig.SERIES[i] }));
  const points = items.flatMap((s) => data.filter((r) => r[s.key] !== null).map((r) => [mid(r), r[s.key]]));
  const dates = [data[0].date, next(data.at(-1).date)];
  // One line needs no legend: its value goes at its end.
  const ends = items.length > 1
    ? fig.legend(items, points, items.map((s) => [mid(latest), latest[s.key]]))
    : (index, { y }, values, d) => el("text", { x: d.width - d.marginRight + 8, y: y(latest[items[0].key]), dy: "0.35em", fill: "var(--ink)", "text-anchor": "start", "font-size": 12 }, percent(latest[items[0].key]));
  const figure = Plot.plot({
    width, height: 280, marginLeft: 46, marginRight: items.length > 1 ? 90 : 44, marginTop: 30, marginBottom: 28, style: fig.style, ariaLabel: label,
    x: { type: "utc", domain: dates, label: null },
    y: { domain: [0, 100], label: null },
    marks: [
      fig.timeAxis(dates, month), fig.yAxis("Share of core spending (%)", (d) => d), fig.axisLines(),
      fig.reference(refs),
      Plot.ruleX(data, Plot.pointerX({ x: mid, stroke: "var(--rule)" })),
      ...items.map((s) => fig.line(data, { x: mid, y: (r) => r[s.key] ?? NaN }, s)),
      ends,
    ],
  });
  holder.querySelector(".plot").replaceChildren(figure);
  const readout = holder.querySelector(".readout");
  const say = (r) => `${month(r.month)}: ${lines.map((l) => `${l.label} ${percent(r[l.key])}`).join(", ")}`;
  readout.textContent = say(latest);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
}

const bounds = () => {
  const m = page.measures[`${state.family}_${state.scope}`];
  return { first: m.months[0][0], last: m.as_of };
};

function draw(span) {
  for (const b of document.querySelectorAll("#breadth-switch button")) b.setAttribute("aria-pressed", String(state[b.name] === b.value));
  const key = `${state.family}_${state.scope}`;
  const m = page.measures[key];
  const custom = state.custom !== null && customFile ? customShares(customFile, key, state.custom) : null;
  const data = rows(m, T).filter((r) => within(span)(r.month)).map((r) => ({
    ...r, date: toDate(r.month), ...Object.fromEntries(T.map((t, i) => [`t${i}`, r.shares[i]])),
    ...(custom ? { custom: custom[r.month] ?? null } : {}),
  }));
  for (const node of document.querySelectorAll(".breadth-name")) node.textContent = name(m);
  register("breadth-above", () => breadthAbove(m, T, span, custom ? { threshold: state.custom, values: custom } : null));
  register("breadth-faster", () => breadthFaster(m, T, span));
  const aboveLines = T.map((t, i) => ({ key: `t${i}`, label: `above ${t}%` }));
  if (custom) aboveLines.push({ key: "custom", label: `above ${state.custom}%` });
  chart(byId("breadth-above"), data, aboveLines, `${name(m)}: share of core spending with 12-month inflation above each threshold; the numbers are in the CSV file`);
  chart(byId("breadth-faster"), data, [{ key: "above", label: "3-month above 12-month" }], `${name(m)}: share of core spending with a 3-month rate above its 12-month rate; the numbers are in the CSV file`, [0, 50, 100]);
  byId("breadth-above-title").textContent = titles(T, custom ? state.custom : null).above;
  byId("breadth-largest").textContent = largest(m, m.top);
  const moves = moveRows(m, span.from, span.to);
  const box = byId("breadth-moves");
  box.hidden = !moves.length;
  box.querySelector("summary").textContent = `Moves over ${page.move_points} points in the period shown (${moves.length})`;
  byId("breadth-moves-caption").textContent = `${name(m)}: months in which the share above a threshold moved more than ${page.move_points} points from the previous month with a value. Category: the one that explains more than half of the move.`;
  box.querySelector("tbody").replaceChildren(...moves.map((cells) => {
    const tr = document.createElement("tr");
    cells.forEach((cell, i) => {
      const node = document.createElement(i ? "td" : "th");
      if (!i) node.scope = "row";
      node.textContent = cell;
      tr.append(node);
    });
    return tr;
  }));
  byId("breadth-above-counts").textContent = [counts(m, "above"), gaps(m, T, span.from, "above", span.to)].filter(Boolean).join(" ");
  byId("breadth-faster-counts").textContent = [counts(m, "faster"), gaps(m, T, span.from, "faster", span.to)].filter(Boolean).join(" ");
  byId("breadth-rent").hidden = m.family !== "cpi" || !m.rent_share;
  // the unweighted share, in the detail table
  const body = byId("breadth-count-table").tBodies[0];
  body.replaceChildren(...rows(m, T).slice(-13).reverse().map((r) => {
    const tr = document.createElement("tr");
    for (const [i, cell] of [month(r.month), percent(r.above), percent(r.count)].entries()) {
      const node = document.createElement(i ? "td" : "th");
      if (!i) node.scope = "row";
      node.textContent = cell;
      tr.append(node);
    }
    return tr;
  }));
  byId("breadth-count-caption").textContent = `${name(m)}: share with a 3-month rate above the 12-month rate, latest 13 months, weighted by spending and counting each category once.`;
}

const redraw = rangeButtons("breadth-ranges", "breadth-range", draw, bounds);
for (const button of document.querySelectorAll("#breadth-switch button")) {
  button.addEventListener("click", () => {
    state[button.name] = button.value;
    url.set("breadth-index", state.family, "pce");
    url.set("breadth-scope", state.scope === "core" ? "core" : "ex", "core");
    redraw();
  });
}
const slider = byId("breadth-custom");
const shown = byId("breadth-custom-value");
function setCustom(value) {
  state.custom = value;
  url.set("breadth-custom", value === null ? null : String(value), null);
  shown.textContent = value === null ? "not set; move the handle to add a line" : customFile ? `${value}%` : `${value}% (loading)`;
  if (value === null) return redraw();
  loadCustom().then(() => {
    shown.textContent = `${state.custom}%`;
    redraw();
  }, () => (shown.textContent = "could not load the data"));
}
slider.addEventListener("input", () => setCustom(Number(slider.value)));
byId("breadth-custom-reset").addEventListener("click", () => {
  slider.value = LOW;
  setCustom(null);
});
if (state.custom !== null) {
  slider.value = state.custom;
  setCustom(state.custom);
}

onWidth(byId("breadth-above"), redraw);
