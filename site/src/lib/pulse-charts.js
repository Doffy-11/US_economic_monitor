// Draws the two Pulse charts in the browser from the numbers embedded in the page.
import * as Plot from "@observablehq/plot";
import { month, rate } from "./format.js";
import { rowReadout } from "./pulse.js";
import { rangeButtons, start } from "./ranges.js";
import { el, onWidth, reports, spread } from "./svg.js";
import * as feds from "./feds.js";

const page = JSON.parse(document.getElementById("pulse-data").textContent);
const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };
const tick = (d) => rate(d).replace(/\.0$/, "");

/* ---- Chart 1: four horizons per measure on one row ---- */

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
  const height = 30 + page.measures.length * (ROW + head) + 24;
  const rows = (index, { x }) => {
    const layer = el("g");
    page.measures.forEach((m, i) => {
      const y = 30 + i * (ROW + head) + head + ROW / 2;
      const color = `var(--${m.core ? "core" : "headline"})`;
      const row = el("g", { class: "row" });
      row.append(el("rect", { x: 0, y: y - ROW / 2 - head, width, height: ROW + head, fill: "transparent" }));
      const name = el("text", { x: 0, y: wide ? y - 7 : y - ROW / 2 - 4, dy: "0.35em", "text-anchor": "start", fill: "var(--ink)", "font-size": 14, "font-weight": m.core ? 600 : 400 }, m.name);
      const when = el(wide ? "text" : "tspan", wide ? { x: 0, y: y + 10, dy: "0.35em", "text-anchor": "start", fill: "var(--ink-2)" } : { dx: 6, fill: "var(--ink-2)", "font-size": 12, "font-weight": 400 }, month(m.asOf));
      (wide ? row : name).append(when);
      if (wide) row.append(name);
      else row.append(name);
      row.append(el("line", { x1: x(domain[0]), x2: x(domain[1]), y1: y, y2: y, stroke: "var(--grid)" }));
      row.append(el("line", { x1: x(m.average), x2: x(m.average), y1: y - 22, y2: y + 22, stroke: "var(--ink)", "stroke-width": 2 }));
      row.append(el("text", { x: x(m.average), y: y + 31, "text-anchor": "middle", fill: "var(--ink-2)", stroke: "var(--paper)", "stroke-width": 4, "paint-order": "stroke" }, `avg ${rate(m.average)}`));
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
  const goal = (index, { x }) => {
    const layer = el("g");
    layer.append(el("line", { x1: x(page.goal), x2: x(page.goal), y1: 22, y2: height - 24, stroke: "var(--ink-2)", "stroke-dasharray": "6 4", "stroke-width": 1.25 }));
    layer.append(el("text", { x: x(page.goal), y: 14, "text-anchor": "middle", fill: "var(--ink-2)" }, `${page.goal}%`));
    return layer;
  };
  holder.replaceChildren(Plot.plot({
    width, height, marginLeft: left, marginRight: 14, marginTop: 24, marginBottom: 24, style,
    ariaLabel: "Annualized inflation over 1, 3, 6 and 12 months for four measures",
    x: { domain, label: null, ticks: domain[1] - domain[0], tickSize: 0, tickFormat: tick },
    marks: [Plot.gridX({ stroke: "var(--grid)", strokeOpacity: 1, ticks: domain[1] - domain[0] }), goal, rows],
  }));
}

/* ---- Chart 2: core over 3 and 12 months ---- */

const LINES = [
  { key: "short", name: "3 months", color: "var(--core-soft)", width: 1.5 },
  { key: "year", name: "12 months", color: "var(--core)", width: 2.75 },
];
const RIGHT = 92;

function showLines(node, row) {
  if (feds.on()) {
    node.textContent = `${month(row.month)}: 12-month ${rate(row.year)}, 3-month ${rate(row.short)}`;
    return;
  }
  node.replaceChildren(document.createTextNode(month(row.month)));
  for (const line of LINES) {
    const key = document.createElement("span");
    key.className = `key ${line.key}`;
    const value = document.createElement("b");
    value.textContent = rate(row[line.key]);
    node.append("\u2002 ", key, `${line.name} `, value);
  }
}

function drawPath(range) {
  const last = page.paths.map((p) => p.asOf).sort().at(-1);
  const from = start(range, last);
  const paths = page.paths.map((p) => ({ ...p, rows: p.rows.filter((r) => r.month >= from).map((r) => ({ ...r, date: new Date(`${r.month}-01T00:00:00Z`) })) }));
  const all = paths.flatMap((p) => p.rows.flatMap((r) => [r.short, r.year])).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const dates = [paths.map((p) => p.rows[0].date).sort((a, b) => a - b)[0], new Date(`${last}-01T00:00:00Z`)];
  const years = (dates[1] - dates[0]) / 31557600000;
  for (const panel of document.querySelectorAll("[data-path]")) {
    const path = paths.find((p) => p.id === panel.dataset.path);
    const readout = panel.querySelector(".readout");
    const latest = path.rows.at(-1);
    const ends = LINES.map((l) => ({ ...l, value: latest[l.key] })).filter((e) => e.value !== null);
    const labels = (index, { y }, values, { width, marginRight }) => {
      const layer = el("g", { "text-anchor": "start" });
      const spots = [...ends.map((e) => ({ at: y(e.value), text: `${e.name} ${rate(e.value)}`, bold: e.key === "year" })), { at: y(page.goal), text: `${page.goal}%`, quiet: true }];
      for (const s of spread(spots)) layer.append(el("text", { x: width - marginRight + 10, y: s.at, dy: "0.35em", fill: s.quiet ? "var(--ink-2)" : "var(--ink)", "font-weight": s.bold ? 600 : 400 }, s.text));
      return layer;
    };
    if (feds.on()) {
      const items = [{ ...feds.SERIES[0], key: "year", label: "12-month" }, { ...feds.SERIES[1], key: "short", label: "3-month" }];
      const pts = items.flatMap((s) => path.rows.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
      const figure = Plot.plot({
        width: Math.max(260, Math.floor(panel.clientWidth)), height: 250, marginLeft: 40, marginRight: 120, marginTop: 30, marginBottom: 28, style,
        ariaLabel: `${path.name}, annualized change over 3 and 12 months; the numbers are in the CSV file`,
        x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "1 year" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
        y: { domain, label: null },
        marks: [
          Plot.axisX({ tickSize: 0, fill: "var(--ink-2)", fontSize: 11 }),
          feds.yAxis("Percent", tick),
          feds.axisLines(),
          feds.reference([page.goal]),
          Plot.ruleX(path.rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
          ...items.map((s) => feds.line(path.rows, { x: "date", y: (d) => d[s.key] ?? NaN }, s)),
          feds.legend(items, pts, items.map((s) => [latest.date, latest[s.key]]).map(([d, v], i) => [d, v ?? NaN]).map((e, i) => e)),
        ],
      });
      showLines(readout, latest);
      figure.addEventListener("input", () => showLines(readout, figure.value ?? latest));
      panel.querySelector(".plot").replaceChildren(figure);
      continue;
    }
    const figure = Plot.plot({
      width: Math.max(260, Math.floor(panel.clientWidth)), height: 232, marginLeft: 26, marginRight: RIGHT + 8, marginTop: 12, marginBottom: 28, style,
      ariaLabel: `${path.name}, annualized change over 3 and 12 months; the numbers are in the CSV file`,
      x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
      y: { domain, label: null, ticks: 5, tickSize: 0, tickFormat: tick },
      marks: [
        Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }),
        domain[0] < 0 ? Plot.ruleY([0], { stroke: "var(--rule)" }) : null,
        Plot.ruleY([page.goal], { stroke: "var(--ink-2)", strokeDasharray: "6 4", strokeWidth: 1.25 }),
        Plot.ruleX(path.rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...LINES.map((l) => Plot.lineY(path.rows, { x: "date", y: (d) => d[l.key] ?? NaN, stroke: l.color, strokeWidth: l.width, strokeLinejoin: "round", strokeLinecap: "round" })),
        Plot.dot(ends, { x: () => latest.date, y: "value", r: 4, fill: "color", stroke: "var(--paper)", strokeWidth: 2 }),
        labels,
      ],
      color: { type: "identity" },
    });
    showLines(readout, latest);
    figure.addEventListener("input", () => showLines(readout, figure.value ?? latest));
    panel.querySelector(".plot").replaceChildren(figure);
  }
}

const draw = rangeButtons("pulse-ranges", "range", drawPath);
onWidth(document.getElementById("pulse-dots"), (width) => {
  drawDots(width);
  draw();
});
