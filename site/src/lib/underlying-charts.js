// Underlying inflation: one large chart from the settings box; every setting is in the address.
import { register } from "./csv.js";
import { fillRows, rateChart } from "./rate-chart.js";
import { rangeButtons, within } from "./ranges.js";
import { onWidth } from "./svg.js";
import * as url from "./url.js";
import * as view from "./underlying-view.js";

const file = JSON.parse(document.getElementById("gauges-data").textContent);
const byId = (id) => document.getElementById(id);
const state = Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
const bounds = () => {
  const s = file.series[view.id(state)];
  return { first: s.months[0][0], last: s.as_of };
};

function draw(span) {
  for (const [key, setting] of Object.entries(view.SETTINGS)) {
    for (const b of document.querySelectorAll(`#gauges-settings [data-setting="${key}"] button`)) b.setAttribute("aria-pressed", String(b.value === state[key]));
    url.set(setting.name, state[key], setting.fallback);
  }
  byId("gauges-title").textContent = view.title(state);
  byId("gauges-subtitle").textContent = view.subtitle(state, span);
  byId("gauges-reading").textContent = view.reading(file, state, span).join(" ");
  byId("gauges-howto").textContent = view.howto(state, file.goal);
  byId("gauges-note").textContent = view.note(file, state);
  byId("gauges-source").textContent = view.source(state);
  byId("gauges-ours").textContent = view.ours(file, state) ? "our calculation from published components" : "published index; rates are our calculation";
  const gaps = view.gaps(file, state, span);
  const box = byId("gauges-gaps");
  box.hidden = !gaps.length;
  box.querySelector("summary").textContent = `Months with a value left empty (${gaps.length})`;
  fillRows(box.querySelector("tbody"), gaps);
  byId("gauges-filled").hidden = !view.filled(file, state).length;
  for (const row of document.querySelectorAll(".snapshot-table tr[data-row]")) row.classList.toggle("selected", row.dataset.row === state.series);
  register("gauges-view", () => view.table(file, state, span));
  rateChart(byId("gauges-chart"), byId("gauges-readout"), view.rows(file, state).filter((r) => within(span)(r.month)), span, {
    alone: view.alone(state), mainLabel: view.mainLabel(state), goal: file.goal, label: `${view.title(state)}; the numbers are in the CSV file`,
  });
}

const redraw = rangeButtons("gauges-ranges", "gauges-range", draw, bounds);
for (const button of document.querySelectorAll("#gauges-settings [data-setting] button")) {
  button.addEventListener("click", () => {
    state[button.name] = button.value;
    redraw();
  });
}
onWidth(byId("gauges-chart"), () => redraw());
