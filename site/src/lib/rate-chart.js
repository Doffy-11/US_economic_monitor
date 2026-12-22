// The one large chart of the rate pages: a selected rate and y/y as lines against the goal,
// or m/m alone as bars (it is not annualized, so it never shares a scale with y/y).
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";

const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const tick = (d) => rate(d).replace(/\.0$/, "");

/**
 * rows: [{month, main, year}] inside the period; span: {from, to}; options:
 * {alone, mainLabel, label (for screen readers), goal, when(row) -> "Nov 2026"}
 */
export function rateChart(holder, readout, rows, span, { alone, mainLabel, label, goal, when = (r) => month(r.month), gaps = {} }) {
  // Gridlines with labels inside the plot, so the plot starts at the text's left edge; the axis
  // unit is in the subtitle (docs/DESIGN.md).
  const look = { style: fig.chartStyle, left: 0, axis: (format) => fig.grid(format), lines: () => fig.baseline(), labels: (format) => fig.gridLabels(format) };
  const width = Math.max(280, Math.floor(holder.clientWidth));
  const data = rows.map((r) => ({ ...r, date: toDate(r.month) }));
  // months never published, labeled where they fall in the period shown
  const gapMarks = () => fig.unpublished(gaps, (k) => k >= span.from && k <= span.to, (k) => new Date(`${k}-15T00:00:00Z`), month);
  const dates = [toDate(span.from), toDate(span.to)];
  let figure;
  let say;
  let latest;
  if (alone) {
    const pace = ((1 + goal / 100) ** (1 / 12) - 1) * 100;
    const values = data.map((r) => r.main).filter((v) => v !== null);
    const domain = [Math.min(0, Math.floor(Math.min(...values) * 10) / 10), Math.max(pace, Math.ceil(Math.max(...values) * 10) / 10)];
    say = (r) => `${when(r)}: m/m ${rate(r.main, 2)}%`;
    latest = data.findLast((r) => r.main !== null) ?? data.at(-1);
    figure = Plot.plot({
      width, height: 380, marginLeft: look.left, marginRight: 60, marginTop: 16, marginBottom: 28, style: look.style, ariaLabel: label,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis13(dates, month), look.axis((d) => String(Number(d.toFixed(2))).replace("-", "−")), look.lines(),
        Plot.rectY(data, { x1: (r) => r.date, x2: (r) => toDate(`${r.month}-28`), y: (r) => r.main ?? NaN, fill: "var(--s1)", inset: 0.5 }),
        Plot.ruleY([0], { stroke: "var(--axis-line)" }),
        Plot.ruleY([pace], { stroke: "var(--ref)" }),
        Plot.text([pace], { y: (d) => d, x: dates[1], text: () => `${goal}% pace`, textAnchor: "start", dx: 6, fill: "var(--ink-2)", fontSize: fig.TEXT }),
        ...gapMarks(),
        look.labels((d) => String(Number(d.toFixed(2))).replace("-", "−")),
      ],
    });
  } else {
    const items = [{ ...fig.SERIES[0], key: "year", label: "y/y" }, { ...fig.SERIES[1], key: "main", label: mainLabel }];
    const values = data.flatMap((r) => [r.main, r.year]).filter((v) => v !== null);
    const domain = [Math.min(0, Math.floor(Math.min(...values))), Math.max(goal, Math.ceil(Math.max(...values)))];
    latest = data.findLast((r) => r.main !== null || r.year !== null) ?? data.at(-1);
    const points = items.flatMap((s) => data.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
    say = (r) => `${when(r)}: ${items.map((s) => `${s.label} ${rate(r[s.key])}%`).join(", ")}`;
    figure = Plot.plot({
      width, height: 380, marginLeft: look.left, marginRight: 76, marginTop: 16, marginBottom: 28, style: look.style, ariaLabel: label,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis13(dates, month), look.axis(tick), look.lines(),
        fig.reference([goal]),
        // the 2% line is always labeled, in the right margin
        Plot.text([goal], { y: (d) => d, x: dates[1], text: () => `${goal}%`, textAnchor: "start", dx: 6, dy: 8, fill: "var(--ink-2)", fontSize: fig.TEXT }),
        domain[0] < 0 ? fig.reference([0]) : null,
        ...items.map((s) => fig.line(data, { x: "date", y: (r) => r[s.key] ?? NaN }, s)),
        fig.legend(items, points, items.map((s) => [latest.date, latest[s.key] ?? NaN]), fig.TEXT, 8, true),
        ...gapMarks(),
        look.labels(tick),
      ],
    });
  }
  holder.replaceChildren(figure);
  // a vertical line follows the pointer or the arrow keys; the readout gives month, values, unit
  readout.textContent = latest ? say(latest) : "";
  const shown = data.filter((r) => (alone ? r.main !== null : r.main !== null || r.year !== null));
  fig.crosshair(figure, shown, say, readout);
  const cols = alone ? [["main", "m/m"]] : [["year", "y/y"], ["main", mainLabel]];
  fig.describe(holder, figure,
    `${alone ? "Column" : "Line"} chart: ${label}, from ${when(data[0])} to ${when(data.at(-1))}, with a gray line at ${alone ? `the monthly pace of ${goal}% a year` : `${goal}%`}.${latest ? ` Latest, ${say(latest)}.` : ""}`,
    ["Period", ...cols.map(([, l]) => `${l}, %`)], data.map((r) => [when(r), ...cols.map(([k]) => (r[k] === null ? "–" : rate(r[k], alone ? 2 : 1)))]));
}

/** Fill a table body with rows of cells; the first cell is a row header. */
export function fillRows(tbody, rows) {
  tbody.replaceChildren(...rows.map((cells) => {
    const tr = document.createElement("tr");
    cells.forEach((cell, i) => {
      const node = document.createElement(i ? "td" : "th");
      if (!i) node.scope = "row";
      node.textContent = cell;
      tr.append(node);
    });
    return tr;
  }));
}
