// Draws "Path to 2%": the changes leaving the window, and the two scenarios.
import * as Plot from "@observablehq/plot";
import { month, rate } from "./format.js";
import { two, scenarioNames } from "./path.js";
import { el, onWidth, spread } from "./svg.js";
import * as feds from "./feds.js";

const page = JSON.parse(document.getElementById("path-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const style = { background: "none", color: "var(--ink-2)", fontSize: "12px" };
const width = (panel) => Math.max(260, Math.floor(panel.clientWidth));

function leaving(panel, m) {
  const rows = m.leaving.map(([key, source, value]) => ({ key, source, value, label: month(key).slice(0, 3) }));
  const values = rows.map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, ...values), Math.max(m.paces.goal.monthly, ...values) * 1.1];
  const readout = panel.querySelector(".readout");
  const say = (r) => `${month(r.key)} drops the change of ${month(r.source)}: ${two(r.value)}%`;
  const figure = Plot.plot({
    width: width(panel), height: 210, marginLeft: 38, marginRight: 70, marginTop: 12, marginBottom: 26, style,
    ariaLabel: `${panel.querySelector("h4").textContent}: monthly changes leaving the 12-month window; the numbers are in the CSV file`,
    x: { type: "band", domain: rows.map((r) => r.key), label: null, tickSize: 0, padding: 0.3, tickFormat: (k) => month(k).slice(0, 1) },
    y: { domain, label: null, ticks: 4, tickSize: 0, tickFormat: (d) => two(d) },
    marks: [
      Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 4 }),
      Plot.barY(rows, { x: "key", y: "value", fill: "var(--core)", insetLeft: 0.5, insetRight: 0.5 }),
      Plot.ruleY([0], { stroke: "var(--axis)" }),
      Plot.ruleY([m.paces.goal.monthly], { stroke: "var(--ink-2)", strokeDasharray: "6 4", strokeWidth: 1.25 }),
      (index, { y }, values, dims) => el("text", { x: dims.width - dims.marginRight + 8, y: y(m.paces.goal.monthly), dy: "0.35em", fill: "var(--ink-2)", "text-anchor": "start" }, `${page.goal}% pace`),
      Plot.barY(rows, Plot.pointerX({ x: "key", y1: domain[0], y2: domain[1], fill: "var(--ink)", fillOpacity: 0.06 })),
    ],
  });
  readout.textContent = say(rows[0]);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? rows[0])));
  panel.querySelector(".plot").replaceChildren(figure);
}

function scenarios(panel, m) {
  const names = scenarioNames(m, page.goal);
  const history = m.history.map(([key, value]) => ({ key, value, date: toDate(key) }));
  const start = history.at(-1);
  const lines = {
    recent: [start, ...m.scenarios.recent.map(([key, value]) => ({ key, value, date: toDate(key) }))],
    goal: [start, ...m.scenarios.goal.map(([key, value]) => ({ key, value, date: toDate(key) }))],
  };
  const all = [...history, ...lines.recent, ...lines.goal].map((r) => r.value).filter((v) => v !== null);
  const domain = [Math.min(0, Math.floor(Math.min(...all))), Math.ceil(Math.max(...all))];
  const end = lines.goal.at(-1).date;
  const style_ = { recent: { stroke: "var(--core-soft)", width: 2 }, goal: { stroke: "var(--ink-2)", width: 2 } };
  const labels = (index, { y }, values, { width: w, marginRight }) => {
    const layer = el("g", { "text-anchor": "start" });
    const spots = Object.entries(lines).map(([k, l]) => ({ at: y(l.at(-1).value), text: rate(l.at(-1).value), key: k }));
    for (const s of spread(spots)) {
      layer.append(el("line", { x1: w - marginRight + 8, x2: w - marginRight + 18, y1: s.at, y2: s.at, stroke: style_[s.key].stroke, "stroke-width": 2.5 }));
      layer.append(el("text", { x: w - marginRight + 24, y: s.at, dy: "0.35em", fill: "var(--ink)" }, s.text));
    }
    return layer;
  };
  const shade = (index, { x }, values, dims) => {
    const g = el("g");
    g.append(el("rect", { x: x(start.date), y: dims.marginTop, width: x(end) - x(start.date), height: dims.height - dims.marginTop - dims.marginBottom, fill: "var(--grid)", "fill-opacity": 0.6 }));
    g.append(el("text", { x: x(start.date) + 6, y: dims.marginTop + 12, fill: "var(--ink-2)", "text-anchor": "start" }, "Scenarios"));
    return g;
  };
  const points = [...history, ...lines.recent.slice(1).map((r, i) => ({ ...r, goal: lines.goal[i + 1].value }))];
  const readout = panel.querySelector(".readout");
  const say = (r) => (r.goal === undefined ? `${month(r.key)}: ${rate(r.value)}% published` : `${month(r.key)}: ${rate(r.value)}% at the 3-month average, ${rate(r.goal)}% at the ${page.goal}% pace`);
  if (feds.on()) {
    const items = [
      { ...feds.SERIES[0], label: "Published", rows: history },
      { ...feds.SERIES[1], label: "3-month average pace", rows: lines.recent },
      { ...feds.SERIES[2], label: `${page.goal}% annualized pace`, rows: lines.goal },
    ];
    const pts = items.flatMap((s) => s.rows.filter((r) => r.value !== null).map((r) => [r.date, r.value]));
    const gray = (index, { x }, values, d) => {
      const g = el("g");
      g.append(el("rect", { x: x(start.date), y: d.marginTop, width: x(end) - x(start.date), height: d.height - d.marginTop - d.marginBottom, fill: "var(--shade)" }));
      g.append(el("text", { x: x(end) - 6, y: d.height - d.marginBottom - 8, fill: "var(--ink-2)", "text-anchor": "end", "font-size": 11 }, "Scenarios"));
      return g;
    };
    const figure = Plot.plot({
      width: width(panel), height: 260, marginLeft: 40, marginRight: 150, marginTop: 30, marginBottom: 28, style,
      ariaLabel: `${panel.querySelector("h4").textContent}: 12-month rate and two arithmetic scenarios; the numbers are in the CSV file`,
      x: { type: "utc", domain: [history[0].date, end], label: null },
      y: { domain, label: null },
      marks: [
        gray,
        Plot.axisX({ ticks: "1 year", tickFormat: "%Y", tickSize: 0, fill: "var(--ink-2)", fontSize: 11 }),
        feds.yAxis("Percent", (d) => rate(d).replace(/\.0$/, "")),
        feds.axisLines(),
        feds.reference([page.goal]),
        Plot.ruleX(points, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...items.map((s) => feds.line(s.rows, { x: "date", y: (r) => r.value ?? NaN }, s)),
        feds.legend(items, pts, items.map((s) => [s.rows.at(-1).date, s.rows.at(-1).value])),
      ],
    });
    readout.textContent = say(start);
    figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? start)));
    panel.querySelector(".plot").replaceChildren(figure);
    panel.querySelector(".keys").replaceChildren();
    return;
  }
  const figure = Plot.plot({
    width: width(panel), height: 250, marginLeft: 26, marginRight: 60, marginTop: 12, marginBottom: 28, style,
    ariaLabel: `${panel.querySelector("h4").textContent}: 12-month rate and two arithmetic scenarios; the numbers are in the CSV file`,
    x: { type: "utc", domain: [history[0].date, end], label: null, tickSize: 0, ticks: "1 year", tickFormat: "%Y" },
    y: { domain, label: null, ticks: 5, tickSize: 0, tickFormat: (d) => rate(d).replace(/\.0$/, "") },
    marks: [
      shade,
      Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 5 }),
      Plot.ruleY([page.goal], { stroke: "var(--ink-2)", strokeDasharray: "6 4", strokeWidth: 1.25 }),
      Plot.ruleX(points, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
      Plot.lineY(history, { x: "date", y: (r) => r.value ?? NaN, stroke: "var(--core)", strokeWidth: 2.5, strokeLinejoin: "round" }),
      ...Object.entries(lines).map(([k, l]) => Plot.lineY(l, { x: "date", y: (r) => r.value ?? NaN, stroke: style_[k].stroke, strokeWidth: style_[k].width, strokeLinejoin: "round" })),
      Plot.dot([start], { x: "date", y: "value", r: 4, fill: "var(--core)", stroke: "var(--paper)", strokeWidth: 2 }),
      labels,
    ],
  });
  readout.textContent = say(start);
  figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? start)));
  panel.querySelector(".plot").replaceChildren(figure);
  const key = panel.querySelector(".keys");
  key.replaceChildren(...Object.entries(names).map(([k, t]) => {
    const p = document.createElement("span");
    const line = document.createElement("span");
    line.className = "key";
    line.style.borderColor = style_[k].stroke;
    p.append(line, t);
    return p;
  }));
}

onWidth(document.querySelector("#path .panels"), () => {
  for (const panel of document.querySelectorAll("[data-leaving]")) leaving(panel, page.measures[panel.dataset.leaving]);
  for (const panel of document.querySelectorAll("[data-scenario]")) scenarios(panel, page.measures[panel.dataset.scenario]);
});
