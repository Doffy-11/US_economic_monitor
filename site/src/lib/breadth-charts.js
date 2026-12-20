// Draws the breadth charts: stacked monthly shares, and the share above over time.
import * as Plot from "@observablehq/plot";
import { counts, gaps, name, percent, rows } from "./breadth.js";
import { month } from "./format.js";
import { rangeButtons, setParam, start } from "./ranges.js";
import { el, onWidth, spread } from "./svg.js";

const page = JSON.parse(document.getElementById("breadth-data").textContent);
const last = Object.values(page.measures).map((m) => m.as_of).sort().at(-1);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const next = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };
let scope = new URLSearchParams(location.search).get("scope") === "ex" ? "core_ex_shelter" : "core";

function frame(panel, dates, marks, label) {
  const years = (dates[1] - dates[0]) / 31557600000;
  return Plot.plot({
    width: Math.max(260, Math.floor(panel.clientWidth)), height: 250, marginLeft: 46, marginRight: 128, marginTop: 12, marginBottom: 28, style, ariaLabel: label,
    x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
    y: { domain: [0, 100], label: null, ticks: 5, tickSize: 0, tickFormat: (d) => `${d}%` },
    marks,
  });
}

/** Text in the right margin; `swatch` draws the colour or line the text refers to. */
const margin = (spots) => (index, { y }, values, { width, marginRight }) => {
  const layer = el("g", { "text-anchor": "start" });
  for (const s of spread(spots.map((p) => ({ ...p, at: y(p.value) })))) {
    const x = width - marginRight + 10;
    if (s.swatch) layer.append(el("rect", { x, y: s.at - 5, width: 10, height: 10, fill: s.swatch }));
    if (s.line) layer.append(el("line", { x1: x, x2: x + 10, y1: s.at, y2: s.at, stroke: s.line, "stroke-width": s.width }));
    layer.append(el("text", { x: x + (s.swatch || s.line ? 16 : 0), y: s.at, dy: "0.35em", fill: "var(--ink)", "font-weight": s.bold ? 600 : 400 }, s.text));
  }
  return layer;
};

function attach(panel, figure, rest, say) {
  const readout = panel.querySelector(".readout");
  readout.textContent = say(rest);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? rest)));
  panel.querySelector(".plot").replaceChildren(figure);
}

const solo = (r, i, all, key) => r[key] !== null && (all[i - 1]?.[key] ?? null) === null && (all[i + 1]?.[key] ?? null) === null;

function draw(range) {
  for (const b of document.querySelectorAll("#breadth-scope button")) b.setAttribute("aria-pressed", String(b.value === scope));
  const from = start(range, last);
  const measures = Object.entries(page.measures).filter(([, m]) => m.scope === scope);
  const first = measures.map(([, m]) => rows(m).find((r) => r.month >= from).month).sort()[0];
  const dates = [toDate(first), next(toDate(last))];
  for (const kind of ["buckets", "above"]) {
    const note = document.getElementById(`breadth-${kind}-counts`);
    note.textContent = measures.map(([, m]) => [counts(m, kind), gaps(m, from, kind)].filter(Boolean).join(" ")).join(" ");
  }
  for (const panel of document.querySelectorAll("[data-breadth]")) {
    const [id, m] = measures.find(([, x]) => x.family === panel.dataset.family);
    panel.querySelector("h4").textContent = name(m);
    const shown = rows(m).filter((r) => r.month >= from).map((r) => ({ ...r, date: toDate(r.month), end: next(toDate(r.month)) }));
    const latest = shown.find((r) => r.month === m.as_of);
    const mid = (r) => new Date((+r.date + +r.end) / 2);
    const pointer = Plot.ruleX(shown, Plot.pointerX({ x: mid, stroke: "var(--ink)", strokeOpacity: 0.6 }));
    if (panel.dataset.breadth === "buckets") {
      const cells = shown.filter((r) => r.shares[0] !== null).flatMap((r) => {
        let base = 0;
        return r.shares.map((share, i) => ({ x1: r.date, x2: r.end, y1: base, y2: (base = i === r.shares.length - 1 ? 100 : base + share), fill: `var(--bucket-${i})` }));
      });
      let base = 0;
      const spots = latest.shares.map((share, i) => {
        base += share;
        return { value: base - share / 2, text: `${page.buckets[i]}: ${percent(share)}`, swatch: `var(--bucket-${i})` };
      });
      const figure = frame(panel, dates, [
        Plot.rect(cells, { x1: "x1", x2: "x2", y1: "y1", y2: "y2", fill: "fill", inset: 0, shapeRendering: "crispEdges" }),
        pointer, margin(spots),
      ], `${name(m)}: shares of spending by 12-month inflation rate; the numbers are in the CSV file`);
      attach(panel, figure, latest, (r) => `${month(r.month)}: ${r.shares[0] === null ? "no 12-month rate published" : page.buckets.map((b, i) => `${b}: ${percent(r.shares[i])}`).join(", ")}`);
    } else {
      const lines = [
        { key: "above", label: "Spending", stroke: "var(--core)", width: 2.25 },
        { key: "count", label: "Categories", stroke: "var(--ink-2)", width: 1.25 },
      ];
      const marks = [Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }), pointer];
      for (const l of lines) {
        marks.push(Plot.lineY(shown, { x: mid, y: (r) => r[l.key] ?? NaN, stroke: l.stroke, strokeWidth: l.width, strokeLinejoin: "round", strokeLinecap: "round" }));
        marks.push(Plot.dot(shown.filter((r, i, all) => solo(r, i, all, l.key)), { x: mid, y: l.key, r: 1.5, fill: l.stroke }));
      }
      const ends = lines.filter((l) => latest[l.key] !== null);
      marks.push(Plot.dot(ends.map((l) => ({ ...l, value: latest[l.key] })), { x: () => mid(latest), y: "value", r: 3.5, fill: "stroke", stroke: "var(--paper)", strokeWidth: 2 }));
      marks.push(margin(ends.map((l) => ({ value: latest[l.key], text: `${l.label} ${percent(latest[l.key])}`, line: l.stroke, width: l.width + 0.5, bold: l.key === "above" }))));
      const figure = frame(panel, dates, marks, `${name(m)}: share of spending, and of categories, with a 3-month rate above the 12-month rate; the numbers are in the CSV file`);
      figure.querySelectorAll("[fill='stroke']").forEach((n) => n.remove());
      attach(panel, figure, latest, (r) => `${month(r.month)}: ${r.above === null ? "not available" : `spending ${percent(r.above)}, categories ${percent(r.count)}`}`);
    }
  }
}

const redraw = rangeButtons("breadth-ranges", "breadth", draw);
for (const button of document.querySelectorAll("#breadth-scope button")) {
  button.addEventListener("click", () => {
    scope = button.value;
    setParam("scope", scope === "core" ? "core" : "ex", "core");
    redraw();
  });
}
onWidth(document.querySelector("#breadth .panels"), redraw);
