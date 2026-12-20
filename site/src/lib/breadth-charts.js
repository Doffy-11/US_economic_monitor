// Draws the two breadth charts: stacked monthly shares, and one share over time.
import * as Plot from "@observablehq/plot";
import { percent, rows } from "./breadth.js";
import { month } from "./format.js";
import { rangeButtons, start } from "./ranges.js";
import { el, onWidth, spread } from "./svg.js";

const page = JSON.parse(document.getElementById("breadth-data").textContent);
const series = Object.fromEntries(Object.entries(page.measures).map(([id, m]) => [id, rows(m)]));
const last = Object.values(page.measures).map((m) => m.as_of).sort().at(-1);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const next = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };

function frame(panel, dates, marks, right, label) {
  const years = (dates[1] - dates[0]) / 31557600000;
  return Plot.plot({
    width: Math.max(260, Math.floor(panel.clientWidth)), height: 250, marginLeft: 46, marginRight: right, marginTop: 12, marginBottom: 28, style, ariaLabel: label,
    x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
    y: { domain: [0, 100], label: null, ticks: 5, tickSize: 0, tickFormat: (d) => `${d}%` },
    marks,
  });
}

/** Text in the right margin; `swatch` draws the colour the text refers to. */
const margin = (spots) => (index, { y }, values, { width, marginRight }) => {
  const layer = el("g", { "text-anchor": "start" });
  for (const s of spread(spots.map((p) => ({ ...p, at: y(p.value) })))) {
    const x = width - marginRight + 10;
    if (s.swatch) layer.append(el("rect", { x, y: s.at - 5, width: 10, height: 10, fill: s.swatch }));
    layer.append(el("text", { x: x + (s.swatch ? 16 : 0), y: s.at, dy: "0.35em", fill: "var(--ink)", "font-weight": s.bold ? 600 : 400 }, s.text));
  }
  return layer;
};

function attach(panel, figure, rest, say) {
  const readout = panel.querySelector(".readout");
  readout.textContent = say(rest);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? rest)));
  panel.querySelector(".plot").replaceChildren(figure);
}

function draw(range) {
  const from = start(range, last);
  const first = Object.values(series).map((s) => s.find((r) => r.month >= from).month).sort()[0];
  const dates = [toDate(first), next(toDate(last))];
  for (const panel of document.querySelectorAll("[data-breadth]")) {
    const id = panel.dataset.series;
    const shown = series[id].filter((r) => r.month >= from).map((r) => ({ ...r, date: toDate(r.month), end: next(toDate(r.month)) }));
    const latest = shown.find((r) => r.month === page.measures[id].as_of);
    const name = panel.querySelector("h4").textContent;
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
      ], 112, `${name}: shares of spending by 12-month inflation rate; the numbers are in the CSV file`);
      attach(panel, figure, latest, (r) => `${month(r.month)}: ${r.shares[0] === null ? "no 12-month rate published" : page.buckets.map((b, i) => `${b}: ${percent(r.shares[i])}`).join(", ")}`);
    } else {
      const figure = frame(panel, dates, [
        Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }), pointer,
        Plot.lineY(shown, { x: mid, y: (r) => r.above ?? NaN, stroke: "var(--core)", strokeWidth: 2.25, strokeLinejoin: "round", strokeLinecap: "round" }),
        // A month between two missing ones has no line to belong to: show it as a point.
        Plot.dot(shown.filter((r, i) => r.above !== null && (shown[i - 1]?.above ?? null) === null && (shown[i + 1]?.above ?? null) === null), { x: mid, y: "above", r: 1.5, fill: "var(--core)" }),
        latest.above === null ? null : Plot.dot([latest], { x: mid, y: "above", r: 4, fill: "var(--core)", stroke: "var(--paper)", strokeWidth: 2 }),
        latest.above === null ? null : margin([{ value: latest.above, text: percent(latest.above), bold: true }]),
      ], 112, `${name}: share of spending whose 3-month rate is above its 12-month rate; the numbers are in the CSV file`);
      attach(panel, figure, latest, (r) => `${month(r.month)}: ${r.above === null ? "not available" : percent(r.above)}`);
    }
  }
}

onWidth(document.querySelector("#breadth .panels"), rangeButtons("breadth-ranges", "breadth", draw));
