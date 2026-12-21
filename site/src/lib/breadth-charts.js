// Draws the breadth charts for the chosen index and scope: shares above each threshold, and the
// share with a 3-month rate above the 12-month rate. The switches are kept in the address.
import * as Plot from "@observablehq/plot";
import { counts, gaps, name, percent, rows } from "./breadth.js";
import { month } from "./format.js";
import { rangeButtons, setParam, start } from "./ranges.js";
import { el, onWidth, spread } from "./svg.js";
import * as feds from "./feds.js";

const page = JSON.parse(document.getElementById("breadth-data").textContent);
const T = page.thresholds;
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const next = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
const mid = (r) => new Date((+r.date + +next(r.date)) / 2);
const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };
const query = new URLSearchParams(location.search);
const state = { family: query.get("index") === "pce" ? "pce" : "cpi", scope: query.get("scope") === "ex" ? "core_ex_shelter" : "core" };
const byId = (id) => document.getElementById(id);
// Darker steps of the core hue for higher thresholds (docs/DESIGN.md).
const SHADES = ["var(--step-1)", "var(--step-2)", "var(--step-3)"];

function chart(holder, rows_, lines, label) {
  const width = Math.max(260, Math.floor(holder.clientWidth));
  if (feds.on() && lines.length > 1) return fedsChart(holder, rows_, lines, label, width);
  const years = (rows_.at(-1).date - rows_[0].date) / 31557600000;
  const latest = rows_.findLast((r) => lines.some((l) => r[l.key] !== null));
  const ends = (index, { y }, values, { width: w, marginRight }) => {
    const layer = el("g", { "text-anchor": "start" });
    const spots = lines.filter((l) => latest[l.key] !== null).map((l) => ({ at: y(latest[l.key]), ...l, value: latest[l.key] }));
    for (const s of spread(spots)) {
      layer.append(el("line", { x1: w - marginRight + 8, x2: w - marginRight + 18, y1: s.at, y2: s.at, stroke: s.stroke, "stroke-width": 2.5 }));
      layer.append(el("text", { x: w - marginRight + 24, y: s.at, dy: "0.35em", fill: "var(--ink)" }, lines.length > 1 ? `${s.label}: ${percent(s.value)}` : percent(s.value)));
    }
    return layer;
  };
  const figure = Plot.plot({
    width, height: 260, marginLeft: 46, marginRight: 118, marginTop: 24, marginBottom: 28, style, ariaLabel: label,
    x: { type: "utc", domain: [rows_[0].date, next(rows_.at(-1).date)], label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "1 year" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
    y: { domain: [0, 100], label: "Share of core spending (%)", labelAnchor: "top", labelArrow: "none", ticks: 5, tickSize: 0 },
    marks: [
      Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }),
      Plot.ruleX(rows_, Plot.pointerX({ x: mid, stroke: "var(--rule)" })),
      ...lines.flatMap((l) => [
        Plot.lineY(rows_, { x: mid, y: (r) => r[l.key] ?? NaN, stroke: l.stroke, strokeWidth: 2.25, strokeLinejoin: "round", strokeLinecap: "round" }),
        // a month between two missing ones has no line: show it as a point
        Plot.dot(rows_.filter((r, i) => r[l.key] !== null && (rows_[i - 1]?.[l.key] ?? null) === null && (rows_[i + 1]?.[l.key] ?? null) === null), { x: mid, y: l.key, r: 1.5, fill: l.stroke }),
      ]),
      ends,
    ],
  });
  holder.querySelector(".plot").replaceChildren(figure);
  const readout = holder.querySelector(".readout");
  const say = (r) => `${month(r.month)}: ${lines.map((l) => `${l.label} ${percent(r[l.key])}`).join(", ")}`;
  readout.textContent = say(latest);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
}

function fedsChart(holder, rows_, lines, label, width) {
  const years = (rows_.at(-1).date - rows_[0].date) / 31557600000;
  const latest = rows_.findLast((r) => lines.some((l) => r[l.key] !== null));
  const items = lines.map((l, i) => ({ ...l, ...feds.SERIES[i] }));
  const pts = items.flatMap((s) => rows_.filter((r) => r[s.key] !== null).map((r) => [mid(r), r[s.key]]));
  const figure = Plot.plot({
    width, height: 280, marginLeft: 46, marginRight: 90, marginTop: 30, marginBottom: 28, style, ariaLabel: label,
    x: { type: "utc", domain: [rows_[0].date, next(rows_.at(-1).date)], label: null },
    y: { domain: [0, 100], label: null },
    marks: [
      Plot.axisX({ ticks: years < 2 ? "4 months" : years < 9 ? "1 year" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y", tickSize: 0, fill: "var(--ink-2)", fontSize: 11 }),
      feds.yAxis("Share of core spending (%)", (d) => d),
      feds.axisLines(),
      feds.reference([0, 100]),
      Plot.ruleX(rows_, Plot.pointerX({ x: mid, stroke: "var(--rule)" })),
      ...items.map((s) => feds.line(rows_, { x: mid, y: (r) => r[s.key] ?? NaN }, s)),
      feds.legend(items, pts, items.map((s) => [mid(latest), latest[s.key]])),
    ],
  });
  holder.querySelector(".plot").replaceChildren(figure);
  const readout = holder.querySelector(".readout");
  const say = (r) => `${month(r.month)}: ${lines.map((l) => `${l.label} ${percent(r[l.key])}`).join(", ")}`;
  readout.textContent = say(latest);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
}

function draw(range) {
  for (const b of document.querySelectorAll("#breadth-switch button")) b.setAttribute("aria-pressed", String(state[b.name] === b.value));
  const m = page.measures[`${state.family}_${state.scope}`];
  const from = start(range, m.as_of);
  const data = rows(m, T).filter((r) => r.month >= from).map((r) => ({ ...r, date: toDate(r.month), ...Object.fromEntries(T.map((t, i) => [`t${i}`, r.shares[i]])) }));
  for (const node of document.querySelectorAll(".breadth-name")) node.textContent = name(m);
  chart(byId("breadth-above"), data, T.map((t, i) => ({ key: `t${i}`, label: `above ${t}%`, stroke: SHADES[i] })), `${name(m)}: share of core spending with 12-month inflation above each threshold; the numbers are in the CSV file`);
  chart(byId("breadth-faster"), data, [{ key: "above", label: "3-month above 12-month", stroke: "var(--core)" }], `${name(m)}: share of core spending with a 3-month rate above its 12-month rate; the numbers are in the CSV file`);
  byId("breadth-above-counts").textContent = [counts(m, "above"), gaps(m, T, from, "above")].filter(Boolean).join(" ");
  byId("breadth-faster-counts").textContent = [counts(m, "faster"), gaps(m, T, from, "faster")].filter(Boolean).join(" ");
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

const redraw = rangeButtons("breadth-ranges", "breadth", draw);
for (const button of document.querySelectorAll("#breadth-switch button")) {
  button.addEventListener("click", () => {
    state[button.name] = button.value;
    setParam("index", state.family, "cpi");
    setParam("scope", state.scope === "core" ? "core" : "ex", "core");
    redraw();
  });
}
onWidth(byId("breadth-above"), redraw);
