// Shared figure conventions (docs/DESIGN.md): series colors with line styles, reference lines,
// axes and the in-plot legend.
import * as Plot from "@observablehq/plot";
import { el } from "./svg.js";

// Color and line style together, so each series also reads in grayscale.
export const SERIES = [
  { stroke: "var(--s1)", dash: null, width: 2.25 },
  { stroke: "var(--s2)", dash: "7 4", width: 2.25 },
  { stroke: "var(--s3)", dash: "1.5 3.5", width: 2.5 },
  { stroke: "var(--s4)", dash: "9 3 2 3", width: 2.25 },
  { stroke: "var(--s5)", dash: null, width: 1.25 },
  // Build a chart only, where a reader can show up to eight lines
  { stroke: "var(--s6)", dash: "15 4", width: 2.25 },
  { stroke: "var(--s7)", dash: "9 3 2 3 2 3", width: 2.25 },
  { stroke: "var(--s8)", dash: null, width: 1.5, marks: true },
];

/** The line, plus a dot for any month with no neighbor (a line cannot draw one point). */
export function line(data, options, series) {
  const y = typeof options.y === "function" ? options.y : (d) => d[options.y];
  const known = (d) => d !== undefined && Number.isFinite(y(d));
  const lonely = data.filter((d, i) => known(d) && !known(data[i - 1]) && !known(data[i + 1]));
  return [
    Plot.lineY(data, {
      ...options,
      stroke: series.stroke,
      strokeWidth: series.width,
      strokeDasharray: series.dash ?? undefined,
      strokeLinejoin: "round",
      strokeLinecap: "butt",
    }),
    Plot.dot(lonely, { x: options.x, y, r: 2.5, fill: series.stroke }),
  ];
}

/** Solid medium-gray reference lines (0, the 2% goal, 100). */
export const reference = (values) => Plot.ruleY(values, { stroke: "var(--ref)", strokeWidth: 1 });

/* ---- Chart style (docs/DESIGN.md): gridlines, axis numbers in the left margin, 13 px chart text ---- */

/** A size token from tokens.css, in pixels (charts need numbers; CSS variables do not work in SVG
 * attributes). */
export const tokenPx = (name) =>
  typeof document === "undefined"
    ? NaN
    : parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
/** Chart text: ticks, line labels, readouts (--t-chart, 13 px). */
export const TEXT = tokenPx("--t-chart") || 13;

export const chartStyle = {
  background: "none",
  color: "var(--muted)",
  fontSize: `${TEXT}px`,
  fontFamily: "var(--sans)",
};

/** Light horizontal gridlines. */
export const grid = (tickFormat, ticks = 5) =>
  Plot.gridY({ ticks, stroke: "var(--grid)", strokeOpacity: 1, strokeWidth: 1 });

/** The numbers of the vertical axis, in the left margin, clear of the lines. */
export const axisLeft = (tickFormat, ticks = 5) =>
  Plot.axisY({
    ticks,
    tickSize: 0,
    tickPadding: 6,
    tickFormat,
    label: null,
    fill: "var(--muted)",
    fontSize: TEXT,
  });
/** The left margin those numbers need: the longest of them, at the steps Plot chooses. */
export function leftMargin([low, high], tickFormat, ticks = 5) {
  const raw = (high - low || 1) / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step =
    power *
    ([
      [Math.sqrt(50), 10],
      [Math.sqrt(10), 5],
      [Math.SQRT2, 2],
    ].find(([least]) => raw / power >= least)?.[1] ?? 1);
  let most = 1;
  for (let n = Math.ceil(low / step); n * step <= high; n++)
    most = Math.max(most, String(tickFormat(Number((n * step).toFixed(6)))).length);
  return Math.ceil(most * TEXT * 0.58) + 9;
}

/**
 * Months an agency never published, inside the chart: a dotted line at the month and a short
 * label at the top, "Oct 2025 not available". `months` is {"2025-10": reason} (release.json);
 * `inside(key)` says whether a month is in the chart; `x(key)` gives its position. Several labels are
 * one under the other. `dates`: the ends of a time axis, where a label turns inward. `whose(key)`: the
 * series concerned, when they are only some of those on the chart; "" when all are.
 */
export function unpublished(months, inside, x, name, dates = null, whose = () => "", narrow = false) {
  const keys = Object.keys(months ?? {}).filter(inside);
  if (!keys.length) return [];
  // months in a row share one label
  const nth = (k) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7));
  const next = (a, b) => nth(b) === nth(a) + (name(a)[0] === "Q" && name(b)[0] === "Q" ? 3 : 1); // quarters in a row, too
  const runs = keys
    .sort()
    .reduce(
      (out, k) => (
        out.length && next(out.at(-1).at(-1), k) && whose(k) === whose(out.at(-1)[0])
          ? out.at(-1).push(k)
          : out.push([k]),
        out
      ),
      [],
    );
  const words = (r) =>
    (whose(r[0]) ? `${whose(r[0])}: ` : "") +
    (r.length > 1 ? `${name(r[0])} to ${name(r.at(-1))} not available` : `${name(r[0])} not available`);
  const LETTERS_A_LINE = 30; // on a phone a long label takes two lines or more
  const above = (i) =>
    runs.slice(0, i).reduce((n, r) => n + (narrow ? Math.ceil(words(r).length / LETTERS_A_LINE) : 1), 0);
  return [
    Plot.ruleX(keys, { x, stroke: "var(--axis-line)", strokeDasharray: "2 3" }),
    ...runs.map((r, i) => {
      const middle = r.length > 1 ? new Date((+x(r[0]) + +x(r.at(-1))) / 2) : x(r[0]);
      const place = dates ? (middle - dates[0]) / (dates[1] - dates[0]) : 0.5;
      const anchor =
        place > (whose(r[0]) ? 0.65 : 0.8) ? "end" : place < (whose(r[0]) ? 0.35 : 0.2) ? "start" : "middle";
      const at = { start: r[0], end: r.at(-1) }[anchor]; // a label turned inward starts at the first of its months, or ends at the last
      return Plot.text([r], {
        x: () => (at ? x(at) : middle),
        text: () => words(r),
        ...(narrow ? { lineWidth: LETTERS_A_LINE / 2 } : {}),
        frameAnchor: "top",
        dy: 2 + 17 * above(i),
        fontSize: TEXT,
        fill: "var(--muted)",
        textAnchor: anchor,
        stroke: "var(--surface)",
        strokeWidth: 4,
        paintOrder: "stroke",
      });
    }),
  ];
}

/** A thin baseline under the plot. */
export const baseline = () => (index, scales, values, d) =>
  el("line", {
    x1: d.marginLeft,
    x2: d.width - d.marginRight,
    y1: d.height - d.marginBottom,
    y2: d.height - d.marginBottom,
    stroke: "var(--line)",
    "stroke-width": 1,
  });

/** x axis for months: years on long spans, months on short ones. */
export function timeAxis(dates, month, fontSize = TEXT, width = Infinity) {
  const years = (dates[1] - dates[0]) / 31557600000;
  return Plot.axisX({
    // `width`: of the plot in pixels, so that years never run into each other on a phone
    ticks:
      years < 0.7
        ? width < 400
          ? "2 months"
          : "1 month"
        : years < 2
          ? "4 months"
          : years < 9
            ? width / years < 40
              ? "2 years"
              : "1 year"
            : width / years < 8
              ? "10 years"
              : "5 years",
    tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y",
    tickSize: 0,
    fill: "var(--ink-2)",
    fontSize,
  });
}
export const timeAxis13 = (dates, month, width) => timeAxis(dates, month, TEXT, width);

/**
 * Legend inside the plot, top-left, no box. If it would cover a data point, draw labels at
 * the line ends instead (`ends` gives each series' last point).
 */
/** `endsOnly`: always label the lines at their ends (the design system's direct labels). */
export function legend(items, points, ends, fontSize = TEXT, inset = 8, endsOnly = false) {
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
        g.append(
          el("line", {
            x1: left,
            x2: left + 22,
            y1: cy,
            y2: cy,
            stroke: item.stroke,
            "stroke-width": item.width,
            "stroke-dasharray": item.dash ?? "none",
          }),
        );
        g.append(el("text", { x: left + 28, y: cy, dy: "0.35em", fill: "var(--ink)" }, item.label));
      });
      return g;
    }
    // Fallback: labels at the line ends, pushed apart where they would touch.
    const spots = ends
      .map((e, i) => ({ ...items[i], at: y(e[1]), px: x(e[0]) }))
      .filter((s) => Number.isFinite(s.at))
      .sort((a, b) => a.at - b.at);
    for (let pass = 0; pass < 20; pass++) {
      for (let i = 1; i < spots.length; i++) {
        const gap = 14 - (spots[i].at - spots[i - 1].at);
        if (gap > 0) {
          spots[i - 1].at -= gap / 2;
          spots[i].at += gap / 2;
        }
      }
    }
    const right = d.width - d.marginRight;
    for (const s of spots) {
      // A line that stops short of the right edge is labeled where it stops.
      const short = s.px < right - 12;
      g.append(
        el(
          "text",
          {
            x: short ? s.px - 4 : right + 6,
            y: short ? y(ends[items.indexOf(items.find((i) => i.label === s.label))][1]) - 10 : s.at,
            dy: "0.35em",
            "text-anchor": short ? "end" : "start",
            fill: "var(--ink)",
          },
          s.label,
        ),
      );
    }
    return g;
  };
}

/* ---- Shared chart reading (docs/DESIGN.md, "Shared components"): a vertical line follows the
   pointer, or the arrow keys once the chart has focus, and a readout line gives the month, each
   value and its unit. Every chart also has a text description and its numbers as a table. ---- */

const SVGNS = "http://www.w3.org/2000/svg";

/**
 * `chart`: a Plot figure with a "utc" x scale. `rows`: [{date, ...}] in date order. `say(row)`:
 * the readout text ("Oct 2026: core PCE 3.3%, headline PCE 3.8%"). `readout`: the element that
 * shows it; when the pointer leaves, it shows the latest row again, or the text `rest`.
 * `onShow(row)`: called with the row pointed at, or null at rest.
 */
export function crosshair(chart, rows, say, readout, key = (r) => r.month, rest = null, onShow = null) {
  const svg = chart.tagName.toLowerCase() === "svg" ? chart : chart.querySelector("svg");
  if (!svg || !rows.length) return;
  const x = chart.scale("x");
  const y = chart.scale("y");
  const [top, bottom] = y.range[0] > y.range[1] ? [y.range[1], y.range[0]] : y.range;
  const line = document.createElementNS(SVGNS, "line");
  for (const [k, v] of Object.entries({
    y1: top,
    y2: bottom,
    stroke: "var(--ink)",
    "stroke-width": 1,
    "stroke-opacity": 0.5,
    "pointer-events": "none",
    visibility: "hidden",
  }))
    line.setAttribute(k, v);
  svg.append(line);
  // each row's position: a time scale by date, a band scale (one band per month) at its middle
  const band = x.type === "band";
  const pos = rows.map((r) => (band ? x.apply(key(r)) + x.bandwidth / 2 : x.apply(r.date)));
  let at = rows.length - 1;
  const show = (i, visible = true) => {
    at = Math.max(0, Math.min(rows.length - 1, i));
    const px = pos[at];
    line.setAttribute("x1", px);
    line.setAttribute("x2", px);
    line.setAttribute("visibility", visible ? "visible" : "hidden");
    onShow?.(visible ? rows[at] : null);
    if (readout) readout.textContent = !visible && rest !== null ? rest : say(rows[at]);
  };
  const nearest = (px) => {
    let best = 0;
    for (let i = 1; i < pos.length; i++) if (Math.abs(pos[i] - px) < Math.abs(pos[best] - px)) best = i;
    return best;
  };
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const scale = (svg.viewBox?.baseVal?.width || box.width) / box.width;
    show(nearest((e.clientX - box.left) * scale));
  });
  svg.addEventListener("pointerleave", () => show(rows.length - 1, false));
  svg.setAttribute("tabindex", "0");
  svg.setAttribute("role", "img");
  svg.addEventListener("focus", () => show(at));
  svg.addEventListener("blur", () => show(rows.length - 1, false));
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key];
    if (step) show(at + step);
    else if (e.key === "Home") show(0);
    else if (e.key === "End") show(rows.length - 1);
    else return;
    e.preventDefault();
  });
  show(rows.length - 1, false);
}

/** A chart is one labeled image: Plot's labels on its inner groups are not allowed on elements
 * without a role, and the chart's own label, description and table carry the content. */
export function oneImage(chart, role = "img") {
  const svg = chart?.tagName?.toLowerCase() === "svg" ? chart : chart?.querySelector?.("svg");
  if (!svg) return;
  // "group" for a chart whose rows are controls (What moved): an image would hide them
  svg.setAttribute("role", role);
  for (const node of svg.querySelectorAll("[aria-label]:not([role]), [aria-description]:not([role])")) {
    node.removeAttribute("aria-label");
    node.removeAttribute("aria-description");
  }
}

/**
 * A chart's text description and its numbers: a description read by screen readers (linked to
 * the chart), and a closed "Numbers in this chart" table under it. `columns`: headings;
 * `rows`: arrays of cell text, oldest first.
 */
export function describe(holder, chart, text, columns, rows) {
  const id = `${holder.id || "chart"}-desc`;
  let desc = document.getElementById(id);
  if (!desc) {
    desc = Object.assign(document.createElement("p"), { id, className: "visually-hidden" });
    holder.after(desc);
  }
  desc.textContent = text;
  const svg = chart?.tagName?.toLowerCase() === "svg" ? chart : chart?.querySelector?.("svg");
  svg?.setAttribute("aria-describedby", id);
  oneImage(svg);
  const tid = `${holder.id || "chart"}-numbers`;
  let box = document.getElementById(tid);
  if (!box) {
    box = Object.assign(document.createElement("details"), { id: tid, className: "chart-numbers" });
    desc.after(box);
  }
  const head = document.createElement("tr");
  for (const c of columns)
    head.append(Object.assign(document.createElement("th"), { scope: "col", textContent: c }));
  const body = document.createElement("tbody");
  for (const r of rows) {
    const tr = document.createElement("tr");
    r.forEach((v, i) =>
      tr.append(
        Object.assign(document.createElement(i ? "td" : "th"), {
          textContent: v,
          ...(i ? {} : { scope: "row" }),
        }),
      ),
    );
    body.append(tr);
  }
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  thead.append(head);
  table.append(thead, body);
  const scroll = Object.assign(document.createElement("div"), { className: "scroll" });
  scroll.append(table);
  box.replaceChildren(
    Object.assign(document.createElement("summary"), { textContent: "Numbers in this chart" }),
    scroll,
  );
}
