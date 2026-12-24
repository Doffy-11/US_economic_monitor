// Draws "Path to 2%": the changes leaving the window, and the two scenarios.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { NAMES, TITLES, mineLine, negativeNote, two } from "./path.js";
import { fillRows } from "./table-ui.js";
import { toolbar } from "./toolbar.js";
import * as sc from "./scenarios.js";
import * as url from "./url.js";
import { register } from "./csv.js";
import { pathNeeded, pathScenarios } from "./tables.js";
import { dates, within } from "./ranges.js";
import { el, onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("path-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const width = (panel) => Math.max(260, Math.floor(panel.clientWidth));

/* ---- The reader's pace and target, kept in the address ---- */

const PACE = { min: -0.2, max: 0.6 };
const TARGET = { min: 0, max: 6 };
const inRange = (lo, hi) => (v) => /^-?\d+(\.\d+)?$/.test(v ?? "") && Number(v) >= lo && Number(v) <= hi;
const state = {
  pace: (() => {
    const v = url.get("path-pace", inRange(PACE.min, PACE.max), null);
    return v === null ? null : Number(v);
  })(),
  target: Number(url.get("path-target", inRange(TARGET.min, TARGET.max), String(page.goal))),
  index: url.get("path-index", ["pce_core", "cpi_core"], "pce_core"),
};

/** Scenario lines and paces for one index, from the browser arithmetic. */
function compute(m) {
  const { adjusted, plain } = m.levels;
  const horizon = m.scenarios.goal.length;
  const p = sc.paces(adjusted, m.as_of, state.target);
  const lines = {
    recent: sc.scenario(adjusted, plain, m.as_of, p.recent, horizon),
    goal: sc.scenario(adjusted, plain, m.as_of, p.goal, horizon),
  };
  if (state.pace !== null) lines.mine = sc.scenario(adjusted, plain, m.as_of, state.pace / 100, horizon);
  const required = m.required.map(([target, h]) => {
    const pace = sc.required(adjusted, plain, m.as_of, target, state.target);
    return [target, h, pace === null ? null : pace * 100, pace === null ? null : sc.yearly(pace)];
  });
  return { lines, required };
}

/** The published months shown, and whether they reach the latest one, where the scenarios start. */
const inView = (m) => m.history.filter(([k]) => within(shown)(k));
const reaches = (m) => shown.to === m.as_of;

function scenarios(panel, m) {
  const history = inView(m).map(([key, value]) => ({ key, value, date: toDate(key) }));
  const start = history.at(-1);
  const computed = reaches(m) ? compute(m).lines : {};
  const lines = Object.fromEntries(
    Object.entries(computed).map(([k, rows]) => [
      k,
      [start, ...rows.map(([key, value]) => ({ key, value, date: toDate(key) }))],
    ]),
  );
  const all = [...history, ...Object.values(lines).flat()].map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const end = lines.goal ? lines.goal.at(-1).date : start.date;
  const items = [
    { ...fig.SERIES[0], label: "Published", rows: history },
    ...(lines.goal
      ? [
          { ...fig.SERIES[1], label: "3-month average m/m", rows: lines.recent },
          { ...fig.SERIES[2], label: `${state.target}% annualized pace`, rows: lines.goal },
        ]
      : []),
  ];
  // the reader's pace, named beside the chart with its yearly equivalent
  if (lines.mine)
    items.push({
      ...fig.SERIES[3],
      label: `Your pace: ${two(state.pace)}% m/m (${rate(sc.yearly(state.pace / 100))}% annual rate)`,
      rows: lines.mine,
    });
  const points = items.flatMap((s) => s.rows.filter((r) => r.value !== null).map((r) => [r.date, r.value]));
  const shade = !lines.goal
    ? null
    : (index, { x }, values, d) => {
        const g = el("g");
        g.append(
          el("rect", {
            x: x(start.date),
            y: d.marginTop,
            width: x(end) - x(start.date),
            height: d.height - d.marginTop - d.marginBottom,
            fill: "var(--shade)",
          }),
        );
        g.append(
          el(
            "text",
            {
              x: x(end) - 6,
              y: d.height - d.marginBottom - 8,
              fill: "var(--muted)",
              "text-anchor": "end",
              "font-size": fig.TEXT,
            },
            "Scenarios",
          ),
        );
        return g;
      };
  const hover = [
    ...history,
    ...(lines.recent ?? [])
      .slice(1)
      .map((r, i) => ({ ...r, goal: lines.goal[i + 1].value, mine: lines.mine?.[i + 1].value })),
  ];
  const readout = panel.querySelector(".readout");
  const say = (r) =>
    r.goal === undefined
      ? `${month(r.key)}: y/y ${rate(r.value)}% published`
      : `${month(r.key)}: y/y ${rate(r.value)}% at the latest 3-month average m/m, ${rate(r.goal)}% at the ${state.target}% pace${r.mine === undefined ? "" : `, ${rate(r.mine)}% at your pace`}`;
  // the number at the goal carries the percent sign
  const tick = (d) => `${rate(d).replace(/\.0$/, "")}${d === page.goal ? "%" : ""}`;
  const left = fig.leftMargin(domain, tick);
  const figure = Plot.plot({
    width: width(panel),
    height: 380,
    marginLeft: left,
    marginRight: lines.mine ? 250 : 160,
    marginTop: 16,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: `${NAMES[state.index]}: y/y and arithmetic scenarios; the numbers are in the CSV file`,
    x: { type: "utc", domain: [history[0].date, end], label: null },
    y: { domain, label: null },
    marks: [
      shade,
      fig.timeAxis13([history[0].date, end], month, width(panel) - left - 160),
      fig.grid((d) => rate(d).replace(/\.0$/, "")),
      fig.baseline(),
      fig.reference([page.goal]),
      ...items.map((s) => fig.line(s.rows, { x: "date", y: (r) => r.value ?? NaN }, s)),
      ...fig.unpublished(
        page.unpublished[state.index.split("_")[0]],
        (k) => new Date(`${k}-15T00:00:00Z`) >= history[0].date,
        (k) => new Date(`${k}-15T00:00:00Z`),
        month,
        [history[0].date, end],
      ),
      fig.legend(
        items,
        points,
        items.map((s) => [s.rows.at(-1).date, s.rows.at(-1).value]),
        fig.TEXT,
        8,
        true,
      ),
      fig.axisLeft(tick),
    ],
  });
  readout.textContent = say(start);
  const plot = panel.querySelector(".plot");
  plot.replaceChildren(figure);
  fig.crosshair(figure, hover, say, readout);
  if (!plot.id) plot.id = "path-plot";
  fig.describe(
    plot,
    figure,
    `Line chart: ${NAMES[state.index]}, y/y, published, ${month(history[0].key)} to ${month(start.key)}${lines.goal ? `, then arithmetic scenarios to ${month(lines.goal.at(-1).key)}: the latest 3-month average m/m, the ${state.target}% annualized pace` : ""}${lines.mine ? `, and your pace of ${two(state.pace)}% m/m (${rate(sc.yearly(state.pace / 100))}% annual rate)` : ""}. A horizontal line marks ${page.goal}%.`,
    [
      "Month",
      "y/y, %",
      "3-month average m/m scenario, %",
      `${state.target}% pace scenario, %`,
      ...(lines.mine ? ["Your pace scenario, %"] : []),
    ],
    hover.map((r) => [
      month(r.key),
      r.goal === undefined ? rate(r.value) : "–",
      r.goal === undefined ? "–" : rate(r.value),
      r.goal === undefined ? "–" : rate(r.goal),
      ...(lines.mine ? [r.mine === undefined ? "–" : rate(r.mine)] : []),
    ]),
  );
}

/** The table of paces needed, for the reader's target. */
function fillTable() {
  const required = Object.fromEntries(
    Object.entries(page.measures).map(([id, m]) => [id, compute(m).required]),
  );
  for (const [id, rows] of Object.entries(required)) {
    rows.forEach(([target, , monthlyPct, annualized], i) => {
      document.querySelector(`[data-cell="${id}-${i}-month"]`).textContent = month(target);
      document.querySelector(`[data-cell="${id}-${i}-monthly"]`).textContent = two(monthlyPct);
      document.querySelector(`[data-cell="${id}-${i}-annualized"]`).textContent = rate(annualized);
    });
  }
  for (const node of document.querySelectorAll(".path-target")) node.textContent = state.target;
  document.getElementById("path-needed-title").textContent = TITLES.needed(
    { ...page, horizons: page.horizons },
    state.target,
  );
  document.getElementById("path-negative").textContent = negativeNote(page, required);
  return required;
}

function custom() {
  const extra = state.target === page.goal ? {} : { target: state.target };
  return state.pace === null ? extra : { ...extra, pace: state.pace };
}

let shown = null; // the dates, as { from, to }
function drawAll() {
  url.set("path-index", state.index, "pce_core");
  sync([state.pace === null ? "" : `pace ${two(state.pace)}%`, `target ${state.target}%`].filter(Boolean));
  const required = fillTable();
  const m = page.measures[state.index];
  const lines = reaches(m) ? compute(m).lines : {};
  const mineEnd = lines.mine?.at(-1);
  document.getElementById("path-title").textContent =
    `${NAMES[state.index]} inflation and constant-pace scenarios, y/y`;
  // the one number of the old reading shown nowhere else: y/y at the end of the reader's pace
  document.getElementById("path-mine").textContent = mineEnd
    ? ` ${mineLine(state.pace, mineEnd[0], mineEnd[1])}`
    : "";
  document.getElementById("path-source").textContent = state.index.startsWith("cpi")
    ? "U.S. Bureau of Labor Statistics"
    : "U.S. Bureau of Economic Analysis";
  fillRows(
    document.querySelector("#path-leaving tbody"),
    m.leaving.map(([key, source, value]) => [month(key), month(source), two(value)]),
  );
  const one = { [state.index]: { ...m, history: inView(m) } };
  register("path-scenarios", () => pathScenarios(one, { ...custom(), lines: { [state.index]: lines } }));
  register("path-needed", () => pathNeeded(page.measures, { ...custom(), required }));
  scenarios(document.getElementById("path-chart"), m);
}

/* ---- Controls ---- */

const paceInput = document.getElementById("path-pace");
const paceOut = document.getElementById("path-pace-value");
const targetInput = document.getElementById("path-target");

function showControls() {
  if (state.pace !== null) paceInput.value = state.pace;
  // with no pace, the slider shows an empty handle on a gray track: nothing is set
  paceInput.classList.toggle("unset", state.pace === null);
  paceInput.setAttribute("aria-valuetext", state.pace === null ? "not set" : `${two(state.pace)}% m/m`);
  paceOut.textContent =
    state.pace === null
      ? "not set"
      : `${two(state.pace)}% m/m (${rate(sc.yearly(state.pace / 100))}% annualized)`;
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
  // an emptied box is no target: the last one stays
  if (targetInput.value.trim() === "") return showControls();
  state.target = Number.isFinite(v)
    ? Math.min(TARGET.max, Math.max(TARGET.min, Math.round(v * 10) / 10))
    : page.goal;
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

const redraw = dates(
  "path-dates",
  "path-range",
  (span) => {
    shown = span;
    drawAll();
  },
  () => ({ first: page.measures[state.index].history[0][0], last: page.measures[state.index].as_of }),
);
const sync = toolbar("path-settings", state, () => redraw());
showControls();
onWidth(document.getElementById("path-chart"), redraw);
