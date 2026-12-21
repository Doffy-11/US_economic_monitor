// Draws "Path to 2%": the changes leaving the window, and the two scenarios.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { two } from "./path.js";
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

function scenarios(panel, m) {
  const history = m.history.map(([key, value]) => ({ key, value, date: toDate(key) }));
  const start = history.at(-1);
  const lines = {
    recent: [start, ...m.scenarios.recent.map(([key, value]) => ({ key, value, date: toDate(key) }))],
    goal: [start, ...m.scenarios.goal.map(([key, value]) => ({ key, value, date: toDate(key) }))],
  };
  const all = [...history, ...lines.recent, ...lines.goal].map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const end = lines.goal.at(-1).date;
  const items = [
    { ...fig.SERIES[0], label: "Published", rows: history },
    { ...fig.SERIES[1], label: "3-month average pace", rows: lines.recent },
    { ...fig.SERIES[2], label: `${page.goal}% annualized pace`, rows: lines.goal },
  ];
  const points = items.flatMap((s) => s.rows.filter((r) => r.value !== null).map((r) => [r.date, r.value]));
  const shade = (index, { x }, values, d) => {
    const g = el("g");
    g.append(el("rect", { x: x(start.date), y: d.marginTop, width: x(end) - x(start.date), height: d.height - d.marginTop - d.marginBottom, fill: "var(--shade)" }));
    g.append(el("text", { x: x(end) - 6, y: d.height - d.marginBottom - 8, fill: "var(--ink-2)", "text-anchor": "end", "font-size": 11 }, "Scenarios"));
    return g;
  };
  const hover = [...history, ...lines.recent.slice(1).map((r, i) => ({ ...r, goal: lines.goal[i + 1].value }))];
  const readout = panel.querySelector(".readout");
  const say = (r) => (r.goal === undefined ? `${month(r.key)}: ${rate(r.value)}% published` : `${month(r.key)}: ${rate(r.value)}% at the 3-month average, ${rate(r.goal)}% at the ${page.goal}% pace`);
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

register("path-leaving", () => pathLeaving(page.measures));
register("path-scenarios", () => pathScenarios(page.measures));
register("path-needed", () => pathNeeded(page.measures));
onWidth(document.querySelector("#path .panels"), () => {
  for (const panel of document.querySelectorAll("[data-leaving]")) leaving(panel, page.measures[panel.dataset.leaving]);
  for (const panel of document.querySelectorAll("[data-scenario]")) scenarios(panel, page.measures[panel.dataset.scenario]);
});
