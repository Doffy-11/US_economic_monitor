// Inflation rates: one large chart drawn from the settings box. Every setting is in the address.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { quarterName, readings } from "./pulse.js";
import { rangeButtons, within } from "./ranges.js";
import { register } from "./csv.js";
import { pulseHorizons } from "./tables.js";
import { onWidth } from "./svg.js";
import * as url from "./url.js";
import * as view from "./rates-view.js";

const page = JSON.parse(document.getElementById("rates-data").textContent);
const data = readings({ series: Object.entries(page.series).map(([id, s]) => ({ id, name: s.name, as_of: s.asOf, average: s.average,
  months: s.months.map((m) => [m.month, m[1], m[3], m[6], m[12]]), quarters: s.quarters.map((q) => [q.quarter, q.qq, q.yy]) })) });
const byId = (id) => document.getElementById(id);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const tick = (d) => rate(d).replace(/\.0$/, "");

const state = Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
const bounds = () => {
  const item = data[view.seriesId(state)];
  return { first: item.months[0].month, last: item.asOf };
};

function fillRows(tbody, rows) {
  tbody.replaceChildren(...rows.map((cells) => {
    const tr = document.createElement("tr");
    cells.forEach((cell, i) => {
      const node = document.createElement(i ? "td" : "th");
      if (!i) node.scope = "row";
      node.textContent = cell;
      tr.append(node);
    });
    return tr;
  }));
}

function chart(span) {
  const holder = byId("rates-chart");
  const width = Math.max(280, Math.floor(holder.clientWidth));
  const rows = view.rows(data, state).filter((r) => within(span)(r.month)).map((r) => ({ ...r, date: toDate(r.month) }));
  const dates = [toDate(span.from), toDate(span.to)];
  const when = (r) => (state.freq === "q" ? quarterName(r.quarter) : month(r.month));
  const readout = byId("rates-readout");
  let figure;
  if (view.alone(state)) {
    const pace = ((1 + page.goal / 100) ** (1 / 12) - 1) * 100;
    const values = rows.map((r) => r.main).filter((v) => v !== null);
    const domain = [Math.min(0, Math.floor(Math.min(...values) * 10) / 10), Math.max(pace, Math.ceil(Math.max(...values) * 10) / 10)];
    const say = (r) => `${when(r)}: m/m ${rate(r.main)}%`;
    const latest = rows.findLast((r) => r.main !== null) ?? rows.at(-1);
    figure = Plot.plot({
      width, height: 380, marginLeft: 44, marginRight: 60, marginTop: 30, marginBottom: 28, style: fig.style,
      ariaLabel: `${view.seriesName(state)}, m/m by month; the numbers are in the CSV file`,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis(dates, month), fig.yAxis("Percent", (d) => String(Number(d.toFixed(2))).replace("-", "−")), fig.axisLines(),
        Plot.rectY(rows, { x1: (r) => r.date, x2: (r) => toDate(`${r.month}-28`), y: (r) => r.main ?? NaN, fill: "var(--s1)", inset: 0.5 }),
        Plot.ruleY([0], { stroke: "var(--axis-line)" }),
        Plot.ruleY([pace], { stroke: "var(--ref)" }),
        Plot.text([pace], { y: (d) => d, x: dates[1], text: () => `${page.goal}% pace`, textAnchor: "start", dx: 6, fill: "var(--ink-2)", fontSize: 12 }),
        Plot.ruleX(rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
      ],
    });
    readout.textContent = say(latest);
    figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
  } else {
    const items = [{ ...fig.SERIES[0], key: "year", label: "y/y" }, { ...fig.SERIES[1], key: "main", label: view.mainLabel(state) }];
    const values = rows.flatMap((r) => [r.main, r.year]).filter((v) => v !== null);
    const domain = [Math.min(0, Math.floor(Math.min(...values))), Math.max(page.goal, Math.ceil(Math.max(...values)))];
    const latest = rows.findLast((r) => r.main !== null || r.year !== null) ?? rows.at(-1);
    const points = items.flatMap((s) => rows.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
    const say = (r) => `${when(r)}: ${items.map((s) => `${s.label} ${rate(r[s.key])}%`).join(", ")}`;
    figure = Plot.plot({
      width, height: 380, marginLeft: 44, marginRight: 76, marginTop: 30, marginBottom: 28, style: fig.style,
      ariaLabel: `${view.title(state)}; the numbers are in the CSV file`,
      x: { type: "utc", domain: dates, label: null }, y: { domain, label: null },
      marks: [
        fig.timeAxis(dates, month), fig.yAxis("Percent", tick), fig.axisLines(),
        fig.reference([page.goal]),
        domain[0] < 0 ? fig.reference([0]) : null,
        Plot.ruleX(rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
        ...items.map((s) => fig.line(rows, { x: "date", y: (r) => r[s.key] ?? NaN }, s)),
        fig.legend(items, points, items.map((s) => [latest.date, latest[s.key] ?? NaN])),
      ],
    });
    readout.textContent = say(latest);
    figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? latest)));
  }
  holder.replaceChildren(figure);
}

function draw(span) {
  for (const [key, setting] of Object.entries(view.SETTINGS)) {
    for (const b of document.querySelectorAll(`#rates-settings [data-setting="${key}"] button`)) b.setAttribute("aria-pressed", String(b.value === state[key]));
    url.set(setting.name, state[key], setting.fallback);
  }
  // The rate setting applies to the monthly view only.
  document.querySelector('#rates-settings [data-setting="rate"]').hidden = state.freq === "q";
  byId("rate-note").hidden = state.freq !== "q";
  byId("rates-title").textContent = view.title(state);
  byId("rates-subtitle").textContent = view.subtitle(state, span);
  byId("rates-reading").textContent = view.reading(data, state, span).join(" ");
  byId("rates-howto").textContent = view.howto(state, page.goal);
  byId("rates-note").textContent = view.note(state, page.goal);
  byId("rates-source").textContent = view.source(state);
  const gaps = view.gaps(data, state, span);
  const box = byId("rates-gaps");
  box.hidden = !gaps.length;
  box.querySelector("summary").textContent = `${state.freq === "q" ? "Quarters" : "Months"} with a value left empty (${gaps.length})`;
  fillRows(box.querySelector("tbody"), gaps);
  for (const row of document.querySelectorAll(".snapshot-table tr[data-row]")) row.classList.toggle("selected", row.dataset.row === view.seriesId(state));
  register("rates-view", () => view.table(data, state, span));
  chart(span);
}

register("pulse-horizons", () => pulseHorizons(["cpi_headline", "cpi_core", "pce_headline", "pce_core"].map((id) => ({
  name: data[id].name, asOf: data[id].asOf, rates: data[id].latest, average: data[id].average })), page.years));
const redraw = rangeButtons("pulse-ranges", "pulse-range", draw, bounds);
for (const button of document.querySelectorAll("#rates-settings [data-setting] button")) {
  button.addEventListener("click", () => {
    state[button.name] = button.value;
    redraw();
  });
}
onWidth(byId("rates-chart"), () => redraw());
