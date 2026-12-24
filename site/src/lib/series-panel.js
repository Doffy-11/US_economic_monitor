// The category panel's chart, shared by By category and Compare inflation measures: one
// monthly series at the chosen rate (columns for m/m, a line for the others), a thin 2% reference
// line labeled at its end (on m/m, at the monthly pace of 2% a year), and an optional thinner
// series to compare with (dotted gray). A vertical line follows the pointer or the arrow keys and
// the readout gives month, value and unit; the legend shows only when comparing.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month as monthName, rate, scale, whole } from "./format.js";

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
  const month = model.when ?? monthName; // "Q3 2026" where the periods are quarters
  fmtRate = model.write ?? ((v) => rate(v, model.digits ?? (model.kind === "columns" ? 2 : 1)));
  const unit_ = model.unit ?? "%"; // a level can be an index or percentage points
  const width = Math.max(240, Math.floor(holder.clientWidth));
  const toDate = (m) => new Date(`${m}-01T00:00:00Z`);
  const pts = model.points.map((p) => ({ ...p, date: toDate(p.month) }));
  const cmp = model.compare ? model.compare.points.map((p) => ({ ...p, date: toDate(p.month) })) : [];
  const values = [...pts, ...cmp]
    .map((p) => p.value)
    .concat(model.reference ?? [])
    .filter((v) => v !== null);
  // a level far from zero, such as a participation rate, has its own scale
  const domain = model.level ? scale(values) : [Math.min(0, ...values), Math.max(0, ...values)];
  const pad = (domain[1] - domain[0]) * 0.05;
  domain[0] -= domain[0] < 0 ? pad : 0;
  domain[1] += pad;
  const dates = [toDate(model.from), toDate(pts.at(-1)?.month ?? model.from)];
  const tick = (d) =>
    Math.abs(d) >= 1000
      ? whole(d)
      : String(Number(d.toFixed(model.kind === "columns" ? 2 : 1))).replace("-", "−");
  const byMonth = new Map(cmp.map((p) => [p.month, p.value]));
  const state = (p) => {
    const s = p.value !== null && model.status?.(p.month);
    return s ? `, ${s}` : "";
  }; // "to date", "preliminary"
  const say = (p) =>
    `${month(p.month)}: ${model.label} ${p.value === null ? "not available" : `${fmtRate(p.value)}${unit_}${state(p)}`}${model.compare ? `; ${model.compare.name} ${byMonth.get(p.month) == null ? "not available" : `${fmtRate(byMonth.get(p.month))}%`}` : ""}`;
  // the panel is narrow: tick labels sit left of the plot, and dates are short
  const years = (dates[1] - dates[0]) / 31557600000;
  const xAxis = Plot.axisX({
    ticks: years < 3 ? "6 months" : years < 9 ? "1 year" : "5 years",
    tickSize: 0,
    fill: "var(--muted)",
    fontSize: fig.TEXT,
    tickFormat:
      years < 3
        ? (d) =>
            `${monthName(d.toISOString().slice(0, 7)).slice(0, 3)} ${String(d.getUTCFullYear()).slice(2)}`
        : "%Y",
  });
  const marks = [
    Plot.gridY({ ticks: 4, stroke: "var(--grid)", strokeOpacity: 1 }),
    fig.baseline(),
    Plot.axisY({
      ticks: 4,
      tickSize: 0,
      tickFormat: tick,
      fill: "var(--muted)",
      fontSize: fig.TEXT,
      label: null,
    }),
    xAxis,
    domain[0] <= 0 ? Plot.ruleY([0], { stroke: "var(--line)" }) : null,
    model.kind === "columns"
      ? Plot.rectY(pts, {
          x1: (p) => p.date,
          x2: (p) => new Date(Date.UTC(p.date.getUTCFullYear(), p.date.getUTCMonth(), 26)),
          y: "value",
          fill: "var(--s1)",
        })
      : Plot.lineY(pts, { x: "date", y: "value", stroke: "var(--s1)", strokeWidth: model.dots ? 1.25 : 2 }),
    model.dots ? Plot.dot(pts, { x: "date", y: "value", r: 2.5, fill: "var(--s1)" }) : null,
    model.compare
      ? Plot.lineY(cmp, {
          x: "date",
          y: "value",
          stroke: "var(--s3)",
          strokeWidth: 1.25,
          strokeDasharray: "1.5 3",
        })
      : null,
    ...(model.reference === null || model.reference === undefined
      ? []
      : [
          Plot.ruleY([model.reference], { stroke: "var(--ref)", strokeWidth: 1 }),
          // labeled in the right margin, clear of the columns and the line's end
          Plot.text([model.reference], {
            y: (d) => d,
            frameAnchor: "right",
            textAnchor: "start",
            dx: 6,
            text: () => model.referenceLabel,
            fill: "var(--muted)",
            fontSize: fig.TEXT,
          }),
        ]),
  ];
  const right = model.referenceLabel ? 12 + 7.5 * model.referenceLabel.length : 8;
  const chart = Plot.plot({
    width,
    height: 220,
    marginLeft: Math.max(...values.map(Math.abs)) >= 1000 ? 56 : 36,
    marginRight: right,
    marginTop: 16,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: `${model.kind === "columns" ? "Column" : "Line"} chart: ${model.title}`,
    x: { type: "utc", domain: dates, label: null },
    y: { domain, label: null },
    marks,
  });
  holder.replaceChildren(
    pts.length ? chart : el("p", { class: "state-empty", text: "No data for this period." }),
  );
  // the readout line above the chart: month, value and unit under the pointer or the arrow keys
  let readout = holder.parentElement.querySelector(".chart-readout");
  if (!readout) {
    readout = el("p", { class: "chart-readout", "aria-live": "polite" });
    holder.before(readout);
  }
  readout.textContent = pts.length ? say(pts.at(-1)) : "";
  if (pts.length) {
    fig.crosshair(chart, pts, say, readout);
    const unit = model.kind === "columns" && !model.write ? "m/m" : model.label;
    fig.describe(
      holder,
      chart,
      `${model.kind === "columns" ? "Column" : "Line"} chart of ${model.title.endsWith(unit) ? model.title : `${model.title}, ${unit}`}, ${model.when ? "quarterly" : model.dots ? "at its own dates" : "monthly"}, from ${month(pts[0].month)} to ${month(pts.at(-1).month)}${model.reference === null || model.reference === undefined ? "" : `, with a gray line at ${model.referenceLabel}`}${model.compare ? `, compared with ${model.compare.name}` : ""}. In ${month(pts.at(-1).month)}, ${fmtRate(pts.at(-1).value)}${unit_}.`,
      [
        model.when ? "Quarter" : "Month",
        `${model.label}, ${unit_.trim()}`,
        ...(model.compare ? [`${model.compare.name}, %`] : []),
      ],
      pts.map((p) => [
        month(p.month),
        p.value === null ? "–" : `${fmtRate(p.value)}${state(p)}`,
        ...(model.compare ? [byMonth.get(p.month) == null ? "–" : fmtRate(byMonth.get(p.month))] : []),
      ]),
    );
  }
  keyNode.replaceChildren(
    ...(model.compare
      ? [
          el(
            "span",
            { class: "key-item" },
            el("span", { class: `key-line ${model.kind === "columns" ? "key-col" : ""}` }),
            ` ${model.label}`,
          ),
          el(
            "span",
            { class: "key-item" },
            el("span", { class: "key-line key-compare" }),
            ` ${model.compare.name}`,
          ),
        ]
      : []),
  );
}
