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
export function rateChart(holder, readout, rows, span, { alone, mainLabel, label, goal, when = (r) => month(r.month) }) {
  const width = Math.max(280, Math.floor(holder.clientWidth));
  const data = rows.map((r) => ({ ...r, date: toDate(r.month) }));
  const dates = [toDate(span.from), toDate(span.to)];
  let figure;
  let say;
  let latest;
  if (alone) {
    const pace = ((1 + goal / 100) ** (1 / 12) - 1) * 100;
    const values = data.map((r) => r.main).filter((v) => v !== null);
    const domain = [Math.min(0, Math.floor(Math.min(...values) * 10) / 10), Math.max(pace, Math.ceil(Math.max(...values) * 10) / 10)];
    say = (r) => `${when(r)}: m/m ${rate(r.main)}%`;
    latest = data.findLast((r) => r.main !== null) ?? data.at(-1);
    figure = Plot.plot({
      width, height: 380, marginLeft: 44, marginRight: 60, marginTop: 30, marginBottom: 28, style: fig.style, ariaLabel: label,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis(dates, month), fig.yAxis("Percent", (d) => String(Number(d.toFixed(2))).replace("-", "−")), fig.axisLines(),
        Plot.rectY(data, { x1: (r) => r.date, x2: (r) => toDate(`${r.month}-28`), y: (r) => r.main ?? NaN, fill: "var(--s1)", inset: 0.5 }),
        Plot.ruleY([0], { stroke: "var(--axis-line)" }),
        Plot.ruleY([pace], { stroke: "var(--ref)" }),
        Plot.text([pace], { y: (d) => d, x: dates[1], text: () => `${goal}% pace`, textAnchor: "start", dx: 6, fill: "var(--ink-2)", fontSize: 12 }),
        Plot.ruleX(data, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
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
      width, height: 380, marginLeft: 44, marginRight: 76, marginTop: 30, marginBottom: 28, style: fig.style, ariaLabel: label,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis(dates, month), fig.yAxis("Percent", tick), fig.axisLines(),
        fig.reference([goal]),
        domain[0] < 0 ? fig.reference([0]) : null,
        Plot.ruleX(data, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...items.map((s) => fig.line(data, { x: "date", y: (r) => r[s.key] ?? NaN }, s)),
        fig.legend(items, points, items.map((s) => [latest.date, latest[s.key] ?? NaN])),
      ],
    });
  }
  readout.textContent = latest ? say(latest) : "";
  figure.addEventListener("input", () => (readout.textContent = figure.value ? say(figure.value) : latest ? say(latest) : ""));
  holder.replaceChildren(figure);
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
