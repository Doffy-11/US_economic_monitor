// Inflation rates: one large chart drawn from the settings box. Every setting is in the address.
import { fillRows, rateChart } from "./rate-chart.js";
import { month } from "./format.js";
import { quarterName, readings } from "./pulse.js";
import { rangeButtons, within } from "./ranges.js";
import { register } from "./csv.js";
import { pulseHorizons } from "./tables.js";
import { onWidth } from "./svg.js";
import * as url from "./url.js";
import * as view from "./rates-view.js";
import { toolbar } from "./toolbar.js";

const page = JSON.parse(document.getElementById("rates-data").textContent);
const data = readings({ series: Object.entries(page.series).map(([id, s]) => ({ id, name: s.name, as_of: s.asOf, average: s.average,
  months: s.months.map((m) => [m.month, m[1], m[3], m[6], m[12]]), quarters: s.quarters.map((q) => [q.quarter, q.qq, q.yy]) })) });
const byId = (id) => document.getElementById(id);

const state = Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
const bounds = () => {
  const item = data[view.seriesId(state)];
  return { first: item.months[0].month, last: item.asOf };
};

function chart(span) {
  const rows = view.rows(data, state).filter((r) => within(span)(r.month));
  rateChart(byId("rates-chart"), byId("rates-readout"), rows, span, {
    alone: view.alone(state), mainLabel: view.mainLabel(state), goal: page.goal, polished: true,
    label: `${view.title(state)}; the numbers are in the CSV file`,
    when: (r) => (state.freq === "q" ? quarterName(r.quarter) : month(r.month)),
  });
}

function draw(span) {
  for (const [key, setting] of Object.entries(view.SETTINGS)) url.set(setting.name, state[key], setting.fallback);
  // The rate setting applies to the monthly view only; quarterly shows q/q ann. and y/y.
  document.querySelector('#rates-settings [data-setting="rate"]').hidden = state.freq === "q";
  sync([`${month(span.from)} to ${month(span.to)}`]);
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
const sync = toolbar("rates-settings", state, () => redraw());
const redraw = rangeButtons("pulse-ranges", "pulse-range", draw, bounds);
onWidth(byId("rates-chart"), () => redraw());
