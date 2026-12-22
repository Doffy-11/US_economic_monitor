// Shared figure conventions (docs/DESIGN.md): series colours with line styles, reference lines,
// axes and the in-plot legend.
import * as Plot from "@observablehq/plot";
import { el } from "./svg.js";

export const style = { background: "none", color: "var(--ink-2)", fontSize: "11px" };

// Colour and line style together, so each series also reads in grayscale.
export const SERIES = [
  { stroke: "var(--s1)", dash: null, width: 2.25 },
  { stroke: "var(--s2)", dash: "7 4", width: 2.25 },
  { stroke: "var(--s3)", dash: "1.5 3.5", width: 2.5 },
  { stroke: "var(--s4)", dash: "9 3 2 3", width: 2.25 },
  { stroke: "var(--s5)", dash: null, width: 1.25 },
];

/** The line, plus a dot for any month with no neighbour (a line cannot draw one point). */
export function line(data, options, series) {
  const y = typeof options.y === "function" ? options.y : (d) => d[options.y];
  const known = (d) => d !== undefined && Number.isFinite(y(d));
  const lonely = data.filter((d, i) => known(d) && !known(data[i - 1]) && !known(data[i + 1]));
  return [
    Plot.lineY(data, { ...options, stroke: series.stroke, strokeWidth: series.width, strokeDasharray: series.dash ?? undefined, strokeLinejoin: "round", strokeLinecap: "butt" }),
    Plot.dot(lonely, { x: options.x, y, r: 2.5, fill: series.stroke }),
  ];
}

/** Solid medium-gray reference lines (0, the 2% goal, 100). */
export const reference = (values) => Plot.ruleY(values, { stroke: "var(--ref)", strokeWidth: 1 });

/** Thin axis lines on the left and bottom of the plot area. */
export const axisLines = () => (index, scales, values, d) => {
  const g = el("g", { stroke: "var(--axis-line)", "stroke-width": 1 });
  const [l, r, t, b] = [d.marginLeft, d.width - d.marginRight, d.marginTop, d.height - d.marginBottom];
  g.append(el("line", { x1: l, x2: l, y1: t, y2: b }), el("line", { x1: l, x2: r, y1: b, y2: b }));
  return g;
};

/** y axis with a bold label above it and small gray tick labels. */
export const yAxis = (label, tickFormat, ticks = 5) =>
  Plot.axisY({ label, labelAnchor: "top", labelArrow: "none", labelOffset: 0, ticks, tickSize: 0, tickFormat, fill: "var(--ink-2)", fontSize: 11 });

/* ---- Design system (docs/DESIGN.md, 2026-12-22): gridlines, tick labels inside the plot ---- */

export const polishedStyle = { background: "none", color: "var(--muted)", fontSize: "13px", fontFamily: "var(--sans)" };

/** Light horizontal gridlines with their labels sitting on the line at the plot's left edge. */
export const grid = (tickFormat, ticks = 5) => Plot.gridY({ ticks, stroke: "var(--grid)", strokeOpacity: 1, strokeWidth: 1 });

/** Their labels, drawn after the data with a halo in the surface colour so lines never cover them. */
export const gridLabels = (tickFormat, ticks = 5) =>
  Plot.axisY({ ticks, tickSize: 0, tickFormat, anchor: "left", textAnchor: "start", dx: 2, dy: -8, label: null, fill: "var(--muted)", fontSize: 13, tickPadding: 0,
    textStroke: "var(--surface)", textStrokeWidth: 4, textStrokeOpacity: 1 });

/** A thin baseline under the plot. */
export const baseline = () => (index, scales, values, d) =>
  el("line", { x1: d.marginLeft, x2: d.width - d.marginRight, y1: d.height - d.marginBottom, y2: d.height - d.marginBottom, stroke: "var(--line)", "stroke-width": 1 });

/** x axis for months: years on long spans, months on short ones. */
export function timeAxis(dates, month, fontSize = 11) {
  const years = (dates[1] - dates[0]) / 31557600000;
  return Plot.axisX({
    ticks: years < 2 ? "4 months" : years < 9 ? "1 year" : "5 years",
    tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y",
    tickSize: 0, fill: "var(--ink-2)", fontSize,
  });
}
export const timeAxis13 = (dates, month) => timeAxis(dates, month, 13);

/**
 * Legend inside the plot, top-left, no box. If it would cover a data point, draw labels at
 * the line ends instead (`ends` gives each series' last point).
 */
/** `endsOnly`: always label the lines at their ends (the design system's direct labels). */
export function legend(items, points, ends, fontSize = 12, inset = 8, endsOnly = false) {
  return (index, { x, y }, values, d) => {
    const g = el("g", { "font-size": fontSize, "text-anchor": "start" });
    const left = d.marginLeft + inset;
    const top = d.marginTop + 4;
    const height = items.length * 17;
    const width = 30 + Math.max(...items.map((i) => i.label.length)) * 6.6;
    const covers = points.some(([px, py]) => {
      const [cx, cy] = [x(px), y(py)];
      return cx >= left - 4 && cx <= left + width + 4 && cy >= top - 4 && cy <= top + height + 4;
    });
    if (!covers && !endsOnly) {
      items.forEach((item, i) => {
        const cy = top + i * 17 + 7;
        g.append(el("line", { x1: left, x2: left + 22, y1: cy, y2: cy, stroke: item.stroke, "stroke-width": item.width, "stroke-dasharray": item.dash ?? "none" }));
        g.append(el("text", { x: left + 28, y: cy, dy: "0.35em", fill: "var(--ink)" }, item.label));
      });
      return g;
    }
    // Fallback: labels at the line ends, pushed apart where they would touch.
    const spots = ends.map((e, i) => ({ ...items[i], at: y(e[1]), px: x(e[0]) })).filter((s) => Number.isFinite(s.at)).sort((a, b) => a.at - b.at);
    for (let pass = 0; pass < 20; pass++) {
      for (let i = 1; i < spots.length; i++) {
        const gap = 14 - (spots[i].at - spots[i - 1].at);
        if (gap > 0) { spots[i - 1].at -= gap / 2; spots[i].at += gap / 2; }
      }
    }
    const right = d.width - d.marginRight;
    for (const s of spots) {
      // A line that stops short of the right edge is labelled where it stops.
      const short = s.px < right - 12;
      g.append(el("text", { x: short ? s.px - 4 : right + 6, y: short ? y(ends[items.indexOf(items.find((i) => i.label === s.label))][1]) - 10 : s.at, dy: "0.35em", "text-anchor": short ? "end" : "start", fill: "var(--ink)" }, s.label));
    }
    return g;
  };
}
