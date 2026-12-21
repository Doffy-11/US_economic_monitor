// Draws the two Pulse charts in the browser from the numbers embedded in the page.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { rowReadout, gapNote } from "./pulse.js";
import { rangeButtons, within } from "./ranges.js";
import { register } from "./csv.js";
import { pulseHorizons, pulseRates } from "./tables.js";
import { el, onWidth, reports } from "./svg.js";

const page = JSON.parse(document.getElementById("pulse-data").textContent);
const tick = (d) => rate(d).replace(/\.0$/, "");

/* ---- Figure: four horizons per measure on one row ---- */

const R = 10.5;
const ROW = 72;

/** Offsets that keep dots from overlapping; 12 and 3 months get the centre line first. */
function place(dots) {
  const done = [];
  for (const dot of [...dots].sort((a, b) => [12, 3, 6, 1].indexOf(a.horizon) - [12, 3, 6, 1].indexOf(b.horizon))) {
    const free = (dy) => done.every((o) => Math.hypot(o.x - dot.x, o.dy - dy) >= 2 * R + 1);
    done.push({ ...dot, dy: [0, -2 * R - 1, 2 * R + 1].find(free) ?? 0 });
  }
  return done;
}

function drawDots(width) {
  const holder = document.getElementById("pulse-dots");
  const readout = document.getElementById("pulse-dots-readout");
  const wide = width >= 560;
  const left = wide ? 124 : 12;
  const head = wide ? 0 : 18;
  const values = page.measures.flatMap((m) => [m.average, ...Object.values(m.rates)]).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...values))), Math.ceil(Math.max(...values))];
  const height = 30 + page.measures.length * (ROW + head) + 44;
  const rows = (index, { x }) => {
    const layer = el("g");
    page.measures.forEach((m, i) => {
      const y = 30 + i * (ROW + head) + head + ROW / 2;
      // core in series 1, headline in series 3 (gray), as everywhere on the page
      const color = m.core ? "var(--s1)" : "var(--s3)";
      const row = el("g", { class: "row" });
      row.append(el("rect", { x: 0, y: y - ROW / 2 - head, width, height: ROW + head, fill: "transparent" }));
      const name = el("text", { x: 0, y: wide ? y - 7 : y - ROW / 2 - 4, dy: "0.35em", "text-anchor": "start", fill: "var(--ink)", "font-size": 14, "font-weight": m.core ? 600 : 400 }, m.name);
      const when = el(wide ? "text" : "tspan", wide ? { x: 0, y: y + 10, dy: "0.35em", "text-anchor": "start", fill: "var(--ink-2)", "font-size": 12 } : { dx: 6, fill: "var(--ink-2)", "font-size": 12, "font-weight": 400 }, month(m.asOf));
      row.append(name);
      if (wide) row.append(when);
      else name.append(when);
      row.append(el("line", { x1: x(m.average), x2: x(m.average), y1: y - 22, y2: y + 22, stroke: "var(--ink)", "stroke-width": 2 }));
      row.append(el("text", { x: x(m.average), y: y + 31, "text-anchor": "middle", fill: "var(--ink-2)", stroke: "var(--paper)", "stroke-width": 4, "paint-order": "stroke", "font-size": 11 }, `avg ${rate(m.average)}`));
      const dots = Object.entries(m.rates).filter(([, v]) => v !== null).map(([h, v]) => ({ horizon: Number(h), x: x(v) }));
      for (const dot of place(dots)) {
        const main = dot.horizon === 3 || dot.horizon === 12;
        row.append(el("circle", { cx: dot.x, cy: y + dot.dy, r: R, fill: main ? color : "var(--paper)", stroke: main ? "var(--paper)" : color, "stroke-width": 1.5 }));
        row.append(el("text", { x: dot.x, y: y + dot.dy, dy: "0.36em", "text-anchor": "middle", "font-size": 11, "font-weight": 600, fill: main ? "var(--paper)" : "var(--ink)" }, dot.horizon));
      }
      reports(row, readout, rowReadout(m, page.years));
      layer.append(row);
    });
    return layer;
  };
  const goal = (index, { x }, values_, d) => {
    const layer = el("g");
    layer.append(el("line", { x1: x(page.goal), x2: x(page.goal), y1: 22, y2: d.height - d.marginBottom, stroke: "var(--ref)" }));
    layer.append(el("text", { x: x(page.goal), y: 14, "text-anchor": "middle", fill: "var(--ink-2)", "font-size": 11 }, `${page.goal}%`));
    return layer;
  };
  holder.replaceChildren(Plot.plot({
    width, height, marginLeft: left, marginRight: 14, marginTop: 24, marginBottom: 44, style: fig.style,
    ariaLabel: "Annualized inflation over 1, 3, 6 and 12 months for four measures",
    x: { domain, label: "Percent, annualized", labelAnchor: "center", labelArrow: "none", ticks: domain[1] - domain[0], tickSize: 0, tickFormat: tick },
    marks: [
      (index, scales, values_, d) => el("line", { x1: d.marginLeft, x2: d.width - d.marginRight, y1: d.height - d.marginBottom, y2: d.height - d.marginBottom, stroke: "var(--axis-line)" }),
      goal, rows,
    ],
  }));
}

/* ---- Figure: core over 3 and 12 months ---- */

const say = (row) => `${month(row.month)}: 12-month ${rate(row.year)}, 3-month ${rate(row.short)}`;

const bounds = () => ({ first: page.paths.map((p) => p.rows[0].month).sort()[0], last: page.paths.map((p) => p.asOf).sort().at(-1) });

function drawPath(span) {
  register("pulse-rates", () => pulseRates(page.paths, span));
  const cpi = page.paths.find((p) => p.id === "cpi_core");
  document.getElementById("pulse-gaps").textContent = gapNote({ months: cpi.rows.map((r) => ({ month: r.month, 3: r.short, 12: r.year })) }, span.from, span.to);
  const paths = page.paths.map((p) => ({ ...p, rows: p.rows.filter((r) => within(span)(r.month)).map((r) => ({ ...r, date: new Date(`${r.month}-01T00:00:00Z`) })) }));
  const all = paths.flatMap((p) => p.rows.flatMap((r) => [r.short, r.year])).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const dates = [new Date(`${span.from}-01T00:00:00Z`), new Date(`${span.to}-01T00:00:00Z`)];
  for (const panel of document.querySelectorAll("[data-path]")) {
    const path = paths.find((p) => p.id === panel.dataset.path);
    const readout = panel.querySelector(".readout");
    const latest = path.rows.at(-1);
    const items = [{ ...fig.SERIES[0], key: "year", label: "12-month" }, { ...fig.SERIES[1], key: "short", label: "3-month" }];
    const points = items.flatMap((s) => path.rows.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
    const figure = Plot.plot({
      width: Math.max(260, Math.floor(panel.clientWidth)), height: 250, marginLeft: 40, marginRight: 76, marginTop: 30, marginBottom: 28, style: fig.style,
      ariaLabel: `${path.name}, annualized change over 3 and 12 months; the numbers are in the CSV file`,
      x: { type: "utc", domain: dates, label: null },
      y: { domain, label: null },
      marks: [
        fig.timeAxis(dates, month), fig.yAxis("Percent", tick), fig.axisLines(),
        fig.reference([page.goal]),
        Plot.ruleX(path.rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...items.map((s) => fig.line(path.rows, { x: "date", y: (d) => d[s.key] ?? NaN }, s)),
        fig.legend(items, points, items.map((s) => [latest.date, latest[s.key] ?? NaN])),
      ],
    });
    readout.textContent = say(latest);
    figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
    panel.querySelector(".plot").replaceChildren(figure);
  }
}

register("pulse-horizons", () => pulseHorizons(page.measures, page.years));
const draw = rangeButtons("pulse-ranges", "pulse-range", drawPath, bounds);
onWidth(document.getElementById("pulse-dots"), (width) => {
  drawDots(width);
  draw();
});
