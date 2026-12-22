// The category panel's chart, shared by the PCE breakdown and Alternative measures pages: one
// monthly series at the chosen rate (columns for m/m, a line for the others), a thin 2% reference
// line labeled at its end (on m/m, at the monthly pace of 2% a year), and an optional thinner
// series to compare with. Hover shows month and value in a tip; the legend shows only when
// comparing.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";

// m/m (drawn as columns) with two decimals, the other rates with one
let fmtRate = (v) => rate(v);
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

export function drawSeries(holder, keyNode, model) {
  fmtRate = (v) => rate(v, model.kind === "columns" ? 2 : 1);
  const width = Math.max(240, Math.floor(holder.clientWidth));
  const toDate = (m) => new Date(`${m}-01T00:00:00Z`);
  const pts = model.points.map((p) => ({ ...p, date: toDate(p.month) }));
  const cmp = model.compare ? model.compare.points.map((p) => ({ ...p, date: toDate(p.month) })) : [];
  const values = [...pts, ...cmp].map((p) => p.value).concat(model.reference ?? []).filter((v) => v !== null);
  const domain = [Math.min(0, ...values), Math.max(0, ...values)];
  const pad = (domain[1] - domain[0]) * 0.05;
  domain[0] -= domain[0] < 0 ? pad : 0;
  domain[1] += pad;
  const dates = [toDate(model.from), toDate(pts.at(-1)?.month ?? model.from)];
  const tick = (d) => String(Number(d.toFixed(model.kind === "columns" ? 2 : 1))).replace("-", "−");
  const byMonth = new Map(cmp.map((p) => [p.month, p.value]));
  const say = (p) => `${month(p.month)}: ${model.label} ${fmtRate(p.value)}%${model.compare ? `; ${model.compare.name} ${fmtRate(byMonth.get(p.month))}%` : ""}`;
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
    ...(model.reference === null || model.reference === undefined ? [] : [
      Plot.ruleY([model.reference], { stroke: "var(--ref)", strokeWidth: 1 }),
      // labeled in the right margin, clear of the columns and the line's end
      Plot.text([model.reference], { y: (d) => d, frameAnchor: "right", textAnchor: "start", dx: 6, text: () => model.referenceLabel, fill: "var(--muted)", fontSize: 13 }),
    ]),
    Plot.ruleX(pts, Plot.pointerX({ x: "date", stroke: "var(--line)" })),
    Plot.tip(pts, Plot.pointerX({ x: "date", y: "value", title: say, fontSize: 13, fill: "var(--surface)", stroke: "var(--line)" })),
  ];
  const right = model.referenceLabel ? 12 + 7.5 * model.referenceLabel.length : 8;
  const chart = Plot.plot({ width, height: 220, marginLeft: 36, marginRight: right, marginTop: 16, marginBottom: 28, style: fig.chartStyle,
    ariaLabel: `${model.title}, monthly; the numbers are in the CSV file`, x: { type: "utc", domain: dates, label: null }, y: { domain, label: null }, marks });
  holder.replaceChildren(pts.length ? chart : "No published value in this period.");
  keyNode.replaceChildren(...(model.compare ? [
    el("span", { class: "key-item" }, el("span", { class: `key-line ${model.kind === "columns" ? "key-col" : ""}` }), ` ${model.label}`),
    el("span", { class: "key-item" }, el("span", { class: "key-line key-compare" }), ` ${model.compare.name}`),
  ] : []));
}

