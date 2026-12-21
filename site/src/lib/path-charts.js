// Draws "Path to 2%": the changes leaving the window, and the two scenarios.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { TITLES, negativeNote, two } from "./path.js";
import * as sc from "./scenarios.js";
import * as url from "./url.js";
import { register } from "./csv.js";
import { pathLeaving, pathNeeded, pathScenarios } from "./tables.js";
import { el, onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("path-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const width = (panel) => Math.max(260, Math.floor(panel.clientWidth));

function leaving(panel, m) {
  const rows = m.leaving.map(([key, source, value]) => ({ key, source, value }));
  const values = rows.map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, ...values), Math.max(m.paces.goal.monthly, ...values) * 1.1];
  const readout = panel.querySelector(".readout");
  const say = (r) => `${month(r.key)} drops the change of ${month(r.source)}: ${two(r.value)}%`;
  const figure = Plot.plot({
    width: width(panel), height: 220, marginLeft: 40, marginRight: 70, marginTop: 30, marginBottom: 26, style: fig.style,
    ariaLabel: `${panel.querySelector("h4").textContent}: monthly changes leaving the 12-month window; the numbers are in the CSV file`,
    x: { type: "band", domain: rows.map((r) => r.key), label: null, padding: 0.3 },
    y: { domain, label: null },
    marks: [
      Plot.axisX({ tickSize: 0, fill: "var(--ink-2)", fontSize: 11, tickFormat: (k) => month(k).slice(0, 1) }),
      fig.yAxis("Percent", (d) => two(d), 4), fig.axisLines(),
      Plot.barY(rows, { x: "key", y: "value", fill: "var(--s1)", insetLeft: 0.5, insetRight: 0.5 }),
      fig.reference([0, m.paces.goal.monthly]),
      (index, { y }, values_, d) => el("text", { x: d.width - d.marginRight + 6, y: y(m.paces.goal.monthly), dy: "0.35em", fill: "var(--ink-2)", "text-anchor": "start", "font-size": 11 }, `${page.goal}% pace`),
      Plot.barY(rows, Plot.pointerX({ x: "key", y1: domain[0], y2: domain[1], fill: "var(--ink)", fillOpacity: 0.06 })),
    ],
  });
  readout.textContent = say(rows[0]);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? rows[0])));
  panel.querySelector(".plot").replaceChildren(figure);
}

/* ---- The reader's pace and target, kept in the address ---- */

const PACE = { min: -0.2, max: 0.6 };
const TARGET = { min: 0, max: 6 };
const inRange = (lo, hi) => (v) => /^-?\d+(\.\d+)?$/.test(v ?? "") && Number(v) >= lo && Number(v) <= hi;
const state = {
  pace: (() => { const v = url.get("path-pace", inRange(PACE.min, PACE.max), null); return v === null ? null : Number(v); })(),
  target: Number(url.get("path-target", inRange(TARGET.min, TARGET.max), String(page.goal))),
};

/** Scenario lines and paces for one index, from the browser arithmetic. */
function compute(m) {
  const { adjusted, plain } = m.levels;
  const horizon = m.scenarios.goal.length;
  const p = sc.paces(adjusted, m.as_of, state.target);
  const lines = { recent: sc.scenario(adjusted, plain, m.as_of, p.recent, horizon), goal: sc.scenario(adjusted, plain, m.as_of, p.goal, horizon) };
  if (state.pace !== null) lines.mine = sc.scenario(adjusted, plain, m.as_of, state.pace / 100, horizon);
  const required = m.required.map(([target, h]) => {
    const pace = sc.required(adjusted, plain, m.as_of, target, state.target);
    return [target, h, pace === null ? null : pace * 100, pace === null ? null : sc.yearly(pace)];
  });
  return { lines, required };
}

function scenarios(panel, m) {
  const history = m.history.map(([key, value]) => ({ key, value, date: toDate(key) }));
  const start = history.at(-1);
  const computed = compute(m).lines;
  const lines = Object.fromEntries(Object.entries(computed).map(([k, rows]) => [k, [start, ...rows.map(([key, value]) => ({ key, value, date: toDate(key) }))]]));
  const all = [...history, ...Object.values(lines).flat()].map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const end = lines.goal.at(-1).date;
  const items = [
    { ...fig.SERIES[0], label: "Published", rows: history },
    { ...fig.SERIES[1], label: "3-month average pace", rows: lines.recent },
    { ...fig.SERIES[2], label: `${state.target}% annualized pace`, rows: lines.goal },
  ];
  if (lines.mine) items.push({ ...fig.SERIES[3], label: `Your pace, ${two(state.pace)}%`, rows: lines.mine });
  const points = items.flatMap((s) => s.rows.filter((r) => r.value !== null).map((r) => [r.date, r.value]));
  const shade = (index, { x }, values, d) => {
    const g = el("g");
    g.append(el("rect", { x: x(start.date), y: d.marginTop, width: x(end) - x(start.date), height: d.height - d.marginTop - d.marginBottom, fill: "var(--shade)" }));
    g.append(el("text", { x: x(end) - 6, y: d.height - d.marginBottom - 8, fill: "var(--ink-2)", "text-anchor": "end", "font-size": 11 }, "Scenarios"));
    return g;
  };
  const hover = [...history, ...lines.recent.slice(1).map((r, i) => ({ ...r, goal: lines.goal[i + 1].value, mine: lines.mine?.[i + 1].value }))];
  const readout = panel.querySelector(".readout");
  const say = (r) => (r.goal === undefined
    ? `${month(r.key)}: ${rate(r.value)}% published`
    : `${month(r.key)}: ${rate(r.value)}% at the 3-month average, ${rate(r.goal)}% at the ${state.target}% pace${r.mine === undefined ? "" : `, ${rate(r.mine)}% at your pace`}`);
  const figure = Plot.plot({
    width: width(panel), height: 260, marginLeft: 40, marginRight: 150, marginTop: 30, marginBottom: 28, style: fig.style,
    ariaLabel: `${panel.querySelector("h4").textContent}: 12-month rate and two arithmetic scenarios; the numbers are in the CSV file`,
    x: { type: "utc", domain: [history[0].date, end], label: null },
    y: { domain, label: null },
    marks: [
      shade,
      Plot.axisX({ ticks: "1 year", tickFormat: "%Y", tickSize: 0, fill: "var(--ink-2)", fontSize: 11 }),
      fig.yAxis("Percent", (d) => rate(d).replace(/\.0$/, "")), fig.axisLines(),
      fig.reference([page.goal]),
      Plot.ruleX(hover, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
      ...items.map((s) => fig.line(s.rows, { x: "date", y: (r) => r.value ?? NaN }, s)),
      fig.legend(items, points, items.map((s) => [s.rows.at(-1).date, s.rows.at(-1).value])),
    ],
  });
  readout.textContent = say(start);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? start)));
  panel.querySelector(".plot").replaceChildren(figure);
}

/** The table of paces needed, for the reader's target. */
function fillTable() {
  const required = Object.fromEntries(Object.entries(page.measures).map(([id, m]) => [id, compute(m).required]));
  for (const [id, rows] of Object.entries(required)) {
    rows.forEach(([, , monthlyPct, annualized], i) => {
      document.querySelector(`[data-cell="${id}-${i}-monthly"]`).textContent = two(monthlyPct);
      document.querySelector(`[data-cell="${id}-${i}-annualized"]`).textContent = rate(annualized);
    });
  }
  for (const node of document.querySelectorAll(".path-target")) node.textContent = state.target;
  document.getElementById("path-needed-title").textContent = TITLES.needed({ ...page, horizons: page.horizons }, state.target);
  document.getElementById("path-negative").textContent = negativeNote(page, required);
  return required;
}

function custom() {
  const extra = state.target === page.goal ? {} : { target: state.target };
  return state.pace === null ? extra : { ...extra, pace: state.pace };
}

function drawAll() {
  const required = fillTable();
  const lines = Object.fromEntries(Object.entries(page.measures).map(([id, m]) => [id, compute(m).lines]));
  register("path-scenarios", () => pathScenarios(page.measures, { ...custom(), lines }));
  register("path-needed", () => pathNeeded(page.measures, { ...custom(), required }));
  for (const panel of document.querySelectorAll("[data-leaving]")) leaving(panel, page.measures[panel.dataset.leaving]);
  for (const panel of document.querySelectorAll("[data-scenario]")) scenarios(panel, page.measures[panel.dataset.scenario]);
}

/* ---- Controls ---- */

const paceInput = document.getElementById("path-pace");
const paceOut = document.getElementById("path-pace-value");
const targetInput = document.getElementById("path-target");

function showControls() {
  if (state.pace !== null) paceInput.value = state.pace;
  paceOut.textContent = state.pace === null ? "not set; move the handle to add a line" : `${two(state.pace)}% a month (${rate(sc.yearly(state.pace / 100))}% annualized)`;
  targetInput.value = state.target;
}

paceInput.addEventListener("input", () => {
  state.pace = Number(Number(paceInput.value).toFixed(2));
  url.set("path-pace", state.pace.toFixed(2), null);
  showControls();
  drawAll();
});
targetInput.addEventListener("change", () => {
  const v = Number(targetInput.value);
  state.target = Number.isFinite(v) ? Math.min(TARGET.max, Math.max(TARGET.min, Math.round(v * 10) / 10)) : page.goal;
  url.set("path-target", String(state.target), String(page.goal));
  showControls();
  drawAll();
});
document.getElementById("path-reset").addEventListener("click", () => {
  state.pace = null;
  state.target = page.goal;
  url.set("path-pace", null, null);
  url.set("path-target", String(page.goal), String(page.goal));
  paceInput.value = (sc.monthly(page.goal) * 100).toFixed(2);
  showControls();
  drawAll();
});

register("path-leaving", () => pathLeaving(page.measures));
showControls();
onWidth(document.querySelector("#path .panels"), drawAll);
