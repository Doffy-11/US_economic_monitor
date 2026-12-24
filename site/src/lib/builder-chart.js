// One chart of Build a chart: up to eight lines of one unit. Each line is named at its end
// (by its letter on narrow screens, where the list above the chart gives the name), and differs
// from the others by color, dash and weight, so it can be read without color.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import * as view from "./builder-view.js";
import { around, month, rate, scale, whole } from "./format.js";
import { el } from "./svg.js";

export const LETTERS = "ABCDEFGH";
const toDate = (m) => new Date(`${m}-01T00:00:00Z`);
/** A line's style: its slot's, or one given by the page (a category that keeps its color). */
const lookOf = (l) => l.look ?? fig.SERIES[l.slot];

/** Labels at the line ends, pushed apart; a line that stops early is labeled at the same margin. `beside`: a reference
 * line {value, label} named there too, where the lines cross it too often for its name to have room on the plot. */
function ends(lines, names, beside) {
  return (index, { x, y }, values, d) => {
    const g = el("g", { "font-size": fig.TEXT, "text-anchor": "start", class: "line-ends" });
    const right = d.width - d.marginRight;
    const spots = lines
      .map((l, i) => {
        const last = l.shown.findLast((p) => p.value !== null);
        return last
          ? {
              name: names[i],
              full: l.entry.name,
              look: lookOf(l),
              at: y(last.value),
              to: y(last.value),
              px: x(last.date),
            }
          : null;
      })
      .concat(
        beside
          ? {
              name: beside.label,
              full: beside.label,
              look: { stroke: "var(--ref)" },
              at: y(beside.value),
              to: y(beside.value),
              px: right,
              muted: true,
            }
          : [],
      )
      .filter(Boolean)
      .sort((a, b) => a.at - b.at);
    const step = 16;
    const [top, bottom] = [d.marginTop + 2, d.height - d.marginBottom - 4];
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 1; i < spots.length; i++) {
        const gap = step - (spots[i].at - spots[i - 1].at);
        if (gap > 0) {
          spots[i - 1].at -= gap / 2;
          spots[i].at += gap / 2;
        }
      }
      for (const s of spots) s.at = Math.max(top, Math.min(bottom, s.at));
    }
    for (const s of spots) {
      // a thin lead from the line's end to its name, in the line's own color
      g.append(
        el("path", {
          d: `M${Math.min(s.px, right) + 1},${s.to}L${right + 5},${s.to}L${right + 13},${s.at}`,
          fill: "none",
          stroke: s.look.stroke,
          "stroke-width": 1,
          "stroke-opacity": 0.7,
        }),
      );
      const t = el(
        "text",
        { x: right + 16, y: s.at, dy: "0.35em", fill: s.muted ? "var(--muted)" : "var(--ink)" },
        s.name,
      );
      if (!s.name.startsWith(s.full)) t.append(el("title", {}, s.full));
      g.append(t);
    }
    return g;
  };
}

/**
 * `chart`: {unit, lines: [{entry, rate, slot, points, unitLabel, rateLabel}]}; `span`: {from, to};
 * `o`: {width, letters (label by letter), reference, gaps, label}. Returns the Plot figure and the
 * rows for the readout and the numbers table.
 */
export function drawLines(chart, span, o) {
  const inside = (m) => m >= span.from && m <= span.to;
  const lines = chart.lines.map((l) => ({
    ...l,
    shown: l.points.filter((p) => inside(p.month)).map((p) => ({ ...p, date: toDate(p.month) })),
  }));
  const names = o.letters ? lines.map((l) => LETTERS[l.slot]) : view.labels(chart.lines);
  const values = lines.flatMap((l) => l.shown.map((p) => p.value)).filter((v) => v !== null);
  if (!values.length) return null;
  let [low, high] = [Math.min(...values), Math.max(...values)];
  if (chart.unit !== "idx") [low, high] = [Math.min(0, low), Math.max(0, high, o.reference?.value ?? 0)];
  // a level far from zero, such as a participation rate, is drawn around its values
  if (["level", "saving", "capacity", "plants", "joblevel", "homes", "homestock"].includes(chart.unit))
    [low, high] = scale([...values, ...(o.reference ? [o.reference.value] : [])]);
  if (chart.unit === "diffusion") [low, high] = around([...values, o.reference.value]);
  const beside = chart.unit === "diffusion" ? o.reference : null;
  const pad = (high - low || 1) * 0.06;
  const domain = [low < 0 || chart.unit === "idx" ? low - pad : low, high + pad];
  const dates = [toDate(span.from), toDate(span.to)];
  const tick = (d) =>
    ["jobs", "joblevel", "homes", "homestock"].includes(chart.unit)
      ? whole(d)
      : rate(d, chart.unit.endsWith("mm") ? 2 : 1)
          .replace(/(\.\d*?)0+$/, "$1")
          .replace(/\.$/, "");
  const keep = Math.max(1, Math.round(lines[0].shown.length / 12));
  const longest = Math.max(...names.map((n) => n.length));
  // the name of a reference sits at the right, or at the left where the lines cross it at the right
  const near = (part) => Math.min(...part.map((p) => Math.abs((p.value ?? Infinity) - o.reference.value)));
  const fifth = (l, end) =>
    end ? l.shown.slice(-Math.ceil(l.shown.length / 4)) : l.shown.slice(0, Math.ceil(l.shown.length / 4));
  const atLeft =
    o.reference?.free &&
    near(lines.flatMap((l) => fifth(l, true))) < near(lines.flatMap((l) => fifth(l, false)));
  const right = o.letters ? 34 : Math.max(o.reference ? 74 : 40, 26 + longest * 7.1);
  const left = fig.leftMargin(domain, tick);
  const figure = Plot.plot({
    width: o.width,
    height: o.height ?? 380,
    marginLeft: left,
    marginRight: right,
    marginTop: 20,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: o.label,
    x: { type: "utc", domain: dates, label: null },
    y: { domain, label: null },
    marks: [
      fig.timeAxis13(dates, month, o.width - left - right),
      fig.grid(tick),
      fig.baseline(),
      domain[0] < 0 && domain[1] > 0 && chart.unit !== "idx" ? fig.reference([0]) : null,
      ...(o.reference ? [fig.reference([o.reference.value])] : []),
      ...lines.flatMap((l) => [
        fig.line(l.shown, { x: "date", y: (p) => p.value ?? NaN }, lookOf(l)),
        // values at a survey's own dates: a dot marks each, the line only joins them
        l.entry.published
          ? Plot.dot(l.shown, { x: "date", y: "value", r: 2.5, fill: lookOf(l).stroke })
          : null,
        // the eighth style is a thin line with round marks
        lookOf(l).marks
          ? Plot.dot(
              l.shown.filter((p, i) => p.value !== null && i % keep === 0),
              {
                x: "date",
                y: "value",
                r: 3,
                fill: "var(--surface)",
                stroke: lookOf(l).stroke,
                strokeWidth: 1.75,
              },
            )
          : null,
      ]),
      // the reference is named on the plot, over the line, where the names at the right leave it room
      ...(o.reference && !beside
        ? [
            Plot.text([o.reference.value], {
              y: (d) => d,
              frameAnchor: atLeft ? "left" : "right",
              textAnchor: atLeft ? "start" : "end",
              dx: 4 * (atLeft ? 1 : -1),
              dy: -8,
              text: () => o.reference.label,
              fill: "var(--muted)",
              fontSize: fig.TEXT,
              stroke: "var(--surface)",
              strokeWidth: 4,
            }),
          ]
        : []),
      ...fig.unpublished(
        o.gaps ?? {},
        inside,
        (k) => new Date(`${k}-15T00:00:00Z`),
        view.gapName(chart.lines),
        dates,
        (m) => view.gapOwners(chart.lines, m, o.hasGap),
        o.width < 480,
      ),
      ends(lines, names, beside),
      fig.axisLeft(tick),
    ],
  });
  const months = [...new Set(lines.flatMap((l) => l.shown.map((p) => p.month)))].sort();
  const at = lines.map((l) => new Map(l.shown.map((p) => [p.month, p.value])));
  return {
    figure,
    lines,
    rows: months.map((m) => ({
      month: m,
      date: toDate(m),
      values: at.map((x) => (x.has(m) ? x.get(m) : undefined)),
    })),
  };
}

/** The sample of a line for the list of series: color, dash, weight and marks. */
export function sample(slot, width = 30, look = fig.SERIES[slot]) {
  const svg = el("svg", {
    width,
    height: 12,
    viewBox: `0 0 ${width} 12`,
    class: "line-sample",
    "aria-hidden": "true",
  });
  svg.append(
    el("line", {
      x1: 0,
      x2: width,
      y1: 6,
      y2: 6,
      stroke: look.stroke,
      "stroke-width": look.width,
      "stroke-dasharray": look.dash ?? "none",
    }),
  );
  if (look.marks)
    svg.append(
      el("circle", {
        cx: width / 2,
        cy: 6,
        r: 3,
        fill: "var(--surface)",
        stroke: look.stroke,
        "stroke-width": 1.75,
      }),
    );
  return svg;
}
/** The style in words, for screen readers and grayscale prints. */
export const STYLES = [
  "solid",
  "dashed",
  "dotted",
  "dash-dot",
  "thin solid",
  "long dashes",
  "dash-dot-dot",
  "thin with round marks",
];
