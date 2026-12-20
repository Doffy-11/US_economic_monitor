// Draws the two Pulse charts in the browser from the numbers embedded in the page.
import * as Plot from "@observablehq/plot";
import { month, rate } from "./format.js";
import { DEFAULT_RANGE, RANGES } from "./pulse.js";

const LINES = [
  { key: "headline", label: "Headline", width: 1.75 },
  { key: "core", label: "Core", width: 2.5 },
];
const data = JSON.parse(document.getElementById("pulse-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const HEIGHT = 232;
const RIGHT = 92;

const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };

const LABEL_GAP = 15;

/** Pixel positions for labels in the right margin, pushed apart where they would touch. */
function spread(ends, y) {
  const spots = ends.map((e) => ({ ...e, at: y(e.value) })).sort((a, b) => a.at - b.at);
  for (let pass = 0; pass < 20; pass++) {
    for (let i = 1; i < spots.length; i++) {
      const overlap = LABEL_GAP - (spots[i].at - spots[i - 1].at);
      if (overlap > 0.1) {
        spots[i - 1].at -= overlap / 2;
        spots[i].at += overlap / 2;
      }
    }
  }
  return spots;
}

function endLabels(ends) {
  return (index, scales, values, dimensions, context) => {
    const make = (name) => context.document.createElementNS("http://www.w3.org/2000/svg", name);
    const group = make("g");
    group.setAttribute("text-anchor", "start");
    for (const spot of spread(ends, scales.y)) {
      const text = make("text");
      text.setAttribute("x", dimensions.width - dimensions.marginRight + 10);
      text.setAttribute("y", spot.at);
      text.setAttribute("dy", "0.35em");
      text.setAttribute("fill", spot.key === "goal" ? "var(--ink-2)" : "var(--ink)");
      text.setAttribute("font-weight", spot.key === "core" ? 600 : 400);
      text.textContent = spot.key === "goal" ? spot.label : `${spot.label} ${rate(spot.value)}`;
      group.append(text);
    }
    return group;
  };
}

const endDots = (ends, x) =>
  Plot.dot(ends, { x: () => x, y: "value", r: 4, fill: (d) => `var(--${d.key})`, stroke: "var(--paper)", strokeWidth: 2 });

/** One readout line above each panel: the latest month by default, the hovered one on hover. */
function showReadout(node, title, row) {
  node.replaceChildren(document.createTextNode(`${title}  `));
  for (const { key, label } of LINES) {
    const swatch = document.createElement("span");
    swatch.className = `key ${key}`;
    const value = document.createElement("b");
    value.textContent = rate(row[key]);
    node.append("\u2002", swatch, `${label} `, value);
  }
}

function attach(panel, figure, initial) {
  const readout = panel.querySelector(".readout");
  showReadout(readout, initial.title, initial);
  figure.addEventListener("input", () => {
    const row = figure.value ?? initial;
    showReadout(readout, row.title, row);
  });
  panel.querySelector(".plot").replaceChildren(figure);
}

const width = (panel) => Math.max(260, Math.floor(panel.clientWidth));

/* ---- Chart 1: pace by horizon ---- */

const HORIZONS = [12, 6, 3, 1];

function pace() {
  const values = data.flatMap((f) => HORIZONS.flatMap((h) => [f.latest.headline[h], f.latest.core[h]]));
  const real = values.filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...real))), Math.max(4, Math.ceil(Math.max(...real)))];
  for (const panel of document.querySelectorAll("[data-chart=pace]")) {
    const family = data.find((f) => f.id === panel.dataset.family);
    const rows = HORIZONS.map((h) => ({
      horizon: String(h), title: h === 1 ? "1 month" : `${h} months`,
      headline: family.latest.headline[h], core: family.latest.core[h],
    }));
    const ends = LINES.map((l) => ({ ...l, value: rows.at(-1)[l.key] })).filter((e) => e.value !== null);
    const figure = Plot.plot({
      width: width(panel), height: HEIGHT, marginLeft: 26, marginRight: RIGHT, marginTop: 12, marginBottom: 36, style,
      ariaLabel: `${family.label} pace by horizon; the same numbers are in the table above`,
      x: { type: "point", domain: HORIZONS.map(String), padding: 0.1, label: null, tickSize: 0, tickFormat: (d) => `${d} mo` },
      y: { domain, label: null, ticks: 6, tickSize: 0, tickFormat: (d) => rate(d).replace(/\.0$/, "") },
      marks: [
        Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 6 }),
        domain[0] < 0 ? Plot.ruleY([0], { stroke: "var(--rule)" }) : null,
        Plot.ruleX(rows, Plot.pointerX({ x: "horizon", stroke: "var(--rule)" })),
        ...LINES.map((l) => Plot.line(rows, { x: "horizon", y: l.key, stroke: `var(--${l.key})`, strokeWidth: l.width, strokeLinejoin: "round" })),
        ...LINES.map((l) => Plot.dot(rows, { x: "horizon", y: l.key, r: 4, fill: `var(--${l.key})`, stroke: "var(--paper)", strokeWidth: 2 })),
        endLabels(ends),
      ],
    });
    attach(panel, figure, rows[0]);
  }
}

/* ---- Chart 2: 12-month rates over time ---- */

function history(range) {
  const last = data.map((f) => f.asOf).sort().at(-1);
  const from = RANGES.find((r) => r.id === range).from(last);
  const shown = data.map((f) => ({ ...f, rows: f.history.filter((r) => r.month >= from).map((r) => ({ ...r, date: toDate(r.month), title: month(r.month) })) }));
  const all = shown.flatMap((f) => f.rows.flatMap((r) => [r.headline, r.core])).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const dates = [toDate(shown.map((f) => f.rows[0].month).sort()[0]), toDate(last)];
  for (const panel of document.querySelectorAll("[data-chart=history]")) {
    const family = shown.find((f) => f.id === panel.dataset.family);
    const latest = family.rows.findLast((r) => r.headline !== null && r.core !== null);
    const ends = LINES.map((l) => ({ ...l, value: latest[l.key] }));
    const years = (dates[1] - dates[0]) / 31557600000;
    const figure = Plot.plot({
      width: width(panel), height: HEIGHT, marginLeft: 26, marginRight: RIGHT, marginTop: 12, marginBottom: 28, style,
      ariaLabel: `${family.label} 12-month inflation, headline and core; numbers are in the CSV file`,
      x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "4 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
      y: { domain, label: null, ticks: 5, tickSize: 0, tickFormat: (d) => rate(d).replace(/\.0$/, "") },
      marks: [
        Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }),
        domain[0] < 0 ? Plot.ruleY([0], { stroke: "var(--rule)" }) : null,
        family.id === "pce" ? Plot.ruleY([2], { stroke: "var(--ink-2)", strokeDasharray: "6 4", strokeWidth: 1.25 }) : null,
        Plot.ruleX(family.rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...LINES.map((l) => Plot.lineY(family.rows, { x: "date", y: (d) => d[l.key] ?? NaN, stroke: `var(--${l.key})`, strokeWidth: l.width, strokeLinejoin: "round", strokeLinecap: "round" })),
        endDots(ends, latest.date),
        endLabels(family.id === "pce" ? [...ends, { key: "goal", label: "2% goal", value: 2 }] : ends),
      ],
    });
    attach(panel, figure, latest);
  }
}

/* ---- Range buttons, kept in the address so a link reproduces the view ---- */

const buttons = [...document.querySelectorAll(".ranges button")];
const asked = new URLSearchParams(location.search).get("range");
let current = RANGES.some((r) => r.id === asked) ? asked : DEFAULT_RANGE;

function draw() {
  for (const b of buttons) b.setAttribute("aria-pressed", String(b.value === current));
  pace();
  history(current);
}
for (const button of buttons) {
  button.addEventListener("click", () => {
    current = button.value;
    const url = new URL(location.href);
    if (current === DEFAULT_RANGE) url.searchParams.delete("range");
    else url.searchParams.set("range", current);
    window.history.replaceState(null, "", url);
    draw();
  });
}

let seen = 0;
new ResizeObserver(() => {
  const now = document.querySelector("[data-chart=pace]").clientWidth;
  if (now !== seen) {
    seen = now;
    draw();
  }
}).observe(document.querySelector(".panels"));
