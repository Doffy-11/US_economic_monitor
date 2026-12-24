// Stacked monthly or quarterly bars: parts above zero stack up, parts below zero stack down, with an optional
// line on top (the published total). A month or quarter with a part missing has no bar.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { el } from "./svg.js";

const toDate = (m) => new Date(`${m}-01T00:00:00Z`);
const plus = (d, n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
export const PARTS = ["var(--part1)", "var(--part2)", "var(--part3)", "var(--part4)"];

/** The two ends of each part's segment: [[low, high]], or null when a part is missing. */
export function segments(values) {
  if (values.some((v) => v === null || v === undefined)) return null;
  let [up, down] = [0, 0];
  return values.map((v) => (v >= 0 ? [up, (up += v)] : [(down += v), down - v]));
}

/** `rows`: [{month, values: [one per part], line}]; `colors`: the number of each part's color, when not in order; `quarterly`: a quarter is its last month. Returns the figure and the rows with dates. */
export function drawStack(rows, o) {
  const data = rows.map((r) => {
    const [start, end] = [plus(toDate(r.month), o.quarterly ? -2 : 0), plus(toDate(r.month), 1)];
    return { ...r, start, end, date: new Date((+start + +end) / 2), seg: segments(r.values) };
  });
  const ends = data.flatMap((r) => [...(r.seg ?? []).flat(), r.line ?? 0]);
  const [low, high] = [Math.min(0, ...ends), Math.max(0, ...ends)];
  const pad = (high - low || 1) * 0.05;
  const dates = [data[0].start, data.at(-1).end];
  const gap = o.width / data.length > 6 ? 0.75 : o.width / data.length < 3 ? -0.5 : 0; // many bars touch; very thin ones overlap a little, or they would look faded
  const boxes = o.parts.flatMap((_, i) =>
    data.filter((r) => r.seg).map((r) => ({ x1: r.start, x2: r.end, y1: r.seg[i][0], y2: r.seg[i][1], i })),
  );
  const right = o.line ? 14 + o.line.length * 7.2 : 8;
  const figure = Plot.plot({
    width: o.width,
    height: 380,
    marginLeft: o.tick ? 52 : 34,
    marginRight: right,
    marginTop: 20,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: o.label,
    x: { type: "utc", domain: dates, label: null },
    y: { domain: [low < 0 ? low - pad : 0, high + pad], label: null },
    marks: [
      fig.timeAxis13(dates, month, o.width - right - (o.tick ? 52 : 34)),
      fig.grid(),
      fig.baseline(),
      Plot.axisY({
        ticks: 5,
        tickSize: 0,
        tickPadding: 6,
        fill: "var(--muted)",
        fontSize: fig.TEXT,
        label: null,
        tickFormat: o.tick ?? ((d) => rate(d, 1).replace(/\.0$/, "")),
      }),
      Plot.rect(boxes, {
        x1: "x1",
        x2: "x2",
        y1: "y1",
        y2: "y2",
        fill: (d) => PARTS[o.colors?.[d.i] ?? d.i],
        insetLeft: gap,
        insetRight: gap,
      }),
      // a hairline of the background between parts, so that they also read without color
      o.width / data.length > 4
        ? Plot.ruleY(
            boxes.filter((b) => b.y1 !== 0 && b.y2 !== 0),
            {
              x1: "x1",
              x2: "x2",
              y: (b) => (Math.abs(b.y1) < Math.abs(b.y2) ? b.y1 : b.y2),
              stroke: "var(--surface)",
              strokeWidth: 1.5,
            },
          )
        : null,
      fig.reference([0]),
      ...(o.line
        ? [
            Plot.lineY(data, {
              x: "date",
              y: (r) => r.line ?? NaN,
              stroke: "var(--surface)",
              strokeWidth: 5,
            }),
            fig.line(
              data,
              { x: "date", y: (r) => r.line ?? NaN },
              { stroke: "var(--ink)", dash: null, width: 2 },
            ),
            (index, { x, y }, values, d) => {
              const last = data.findLast((r) => r.line !== null && r.line !== undefined);
              const g = el("g", { "font-size": fig.TEXT, "text-anchor": "start" });
              if (last)
                g.append(
                  el(
                    "text",
                    { x: d.width - d.marginRight + 6, y: y(last.line), dy: "0.35em", fill: "var(--ink)" },
                    o.line,
                  ),
                );
              return g;
            },
          ]
        : []),
      ...fig.unpublished(
        o.gaps ?? {},
        (m) => m >= data[0].month && m <= data.at(-1).month,
        (k) => new Date(`${k}-15T00:00:00Z`),
        month,
        [data[0].date, data.at(-1).date],
      ),
    ],
  });
  return { figure, rows: data };
}
