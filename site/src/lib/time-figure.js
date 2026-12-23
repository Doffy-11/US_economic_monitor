// One monthly chart with everything around it: title, unit line, legend, readout, crosshair,
// numbers table and CSV. Used by Inflation by goods, housing and services; Inflation by supply and demand; Inflation expectations.
import * as fig from "./figure.js";
import { drawLines } from "./builder-chart.js";
import { register } from "./csv.js";
import { month, rate, signed } from "./format.js";
import { drawStack, PARTS } from "./stack-chart.js";

const node = (tag, props = {}, ...kids) => {
  const out = Object.assign(document.createElement(tag), props);
  out.append(...kids);
  return out;
};

/**
 * Draw into the figure `id` (TimeFigure.astro). `spec`:
 *  - kind: "stack" or "lines"; title; unit ("Percent"); csv: {name, columns, source}
 *  - names: one per value (as in the readout and the CSV); short: the names at the line ends
 *  - rows: [{month, values, line}] in the period shown, oldest first; line: the name of the total
 *  - digits; signedValues; suffix ("%", " pp"); looks: a style per line; gaps: months never published
 */
export function show(id, spec) {
  const root = document.getElementById(id);
  const plot = root.querySelector(".plot");
  const width = Math.max(260, Math.floor(root.clientWidth));
  const { rows, names } = spec;
  // series start and end in different months: a period can hold none of this one's values
  const some = rows.some((r) => r.values.some((v) => v !== null && v !== undefined));
  for (const b of document.querySelectorAll(`[data-csv-view="${id}"]`)) {
    b.disabled = !some;
    if (some) b.removeAttribute("aria-describedby");
    else b.setAttribute("aria-describedby", plot.id || (plot.id = `${id}-plot`));
  }
  if (!some) {
    root.querySelector(".figure-title").textContent = spec.title;
    for (const part of [".figure-unit", ".chart-readout"]) root.querySelector(part).textContent = "";
    root.querySelector(".figure-legend").hidden = true;
    document.getElementById(`${plot.id}-numbers`)?.replaceChildren();
    document.getElementById(`${plot.id}-desc`)?.replaceChildren();
    plot.replaceChildren(node("p", { className: "state-empty", textContent: "No value published in this period. Choose other dates above." }));
    return;
  }
  const [first, last] = [rows[0].month, rows.at(-1).month];
  const val = (v) => (v === null || v === undefined ? "no value" : `${spec.signedValues ? signed(v, spec.digits) : rate(v, spec.digits)}${spec.suffix}`);
  const total = (v) => (v === null || v === undefined ? "no value" : `${rate(v, spec.digits)}%`);
  const say = (r) => `${month(r.month)}: ${[...(spec.line ? [`${spec.line} ${total(r.line)}`] : []), ...names.map((n, i) => `${spec.line ? n[0].toLowerCase() + n.slice(1) : n} ${val(r.values[i])}`)].join("; ")}${spec.also ? spec.also(r) : ""}`;
  root.querySelector(".figure-title").textContent = spec.title;
  root.querySelector(".figure-unit").textContent = `${spec.unit}, monthly, ${month(first)} to ${month(last)}.`;
  const legend = root.querySelector(".figure-legend");
  legend.hidden = spec.kind !== "stack";
  let drawn;
  if (spec.kind === "stack") {
    legend.replaceChildren(...names.map((n, i) => {
      const box = node("span", { className: "swatch" });
      box.style.background = PARTS[i];
      return node("span", { className: "legend-item" }, box, ` ${n}`);
    }), ...(spec.line ? [node("span", { className: "legend-item" }, node("span", { className: "swatch-line" }), ` ${spec.line}`)] : []));
    drawn = drawStack(rows, { width, parts: names, line: spec.line, label: spec.title, gaps: spec.gaps });
  } else {
    const lines = names.map((n, i) => ({ entry: { name: spec.short?.[i] ?? n }, rate: "val", rateLabel: "", slot: i, look: spec.looks?.[i], points: rows.map((r) => ({ month: r.month, value: r.values[i] ?? null })) }));
    drawn = drawLines({ unit: "pct", lines }, { from: first, to: last }, { width, most: 30, label: spec.title, gaps: spec.gaps });
    drawn.rows = drawn.rows.map((r, i) => ({ ...rows[i], date: r.date }));
  }
  plot.replaceChildren(drawn.figure);
  const readout = root.querySelector(".chart-readout");
  // months at the end with no value yet (series end in different months) are not the latest
  const latest = drawn.rows.findLast((r) => r.values.some((v) => v !== null && v !== undefined));
  fig.crosshair(drawn.figure, drawn.rows, say, readout, (r) => r.month, say(latest));
  const cell = (v) => (v === null || v === undefined ? "–" : spec.signedValues ? signed(v, spec.digits) : rate(v, spec.digits));
  fig.describe(plot, drawn.figure, `${spec.kind === "stack" ? "Stacked bar" : "Line"} chart: ${spec.title}, monthly from ${month(first)} to ${month(last)}. Latest, ${say(latest)}.`,
    ["Month", ...(spec.line ? [`${spec.line}, %`] : []), ...names, ...(spec.extra ? [spec.extra.name] : [])],
    rows.map((r) => [month(r.month), ...(spec.line ? [r.line === null ? "–" : rate(r.line, spec.digits)] : []), ...names.map((_, i) => cell(r.values[i])), ...(spec.extra ? [cell(spec.extra.of(r))] : [])]));
  register(id, () => ({
    name: spec.csv.name, columns: ["month", ...(spec.line ? [`${spec.line}, %`] : []), ...names.map((n) => `${n}, ${spec.csv.unit}`), ...(spec.extra ? [`${spec.extra.name}, ${spec.csv.unit}`] : []), "source"],
    rows: rows.map((r) => [r.month, ...(spec.line ? [r.line] : []), ...r.values, ...(spec.extra ? [spec.extra.of(r)] : []), spec.csv.source]),
  }));
}
