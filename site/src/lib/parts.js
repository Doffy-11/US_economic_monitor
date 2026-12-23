// Contributions over time: one chart, split three ways. Stacked contributions with the published
// rate as a line, or each part's own rate.
import * as view from "./parts-view.js";
import { month } from "./format.js";
import { getData } from "./load.js";
import { showFailed, showLoading } from "./table-ui.js";
import { dates, DEFAULT_RANGE, valid, within } from "./ranges.js";
import { onWidth } from "./svg.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";

const page = JSON.parse(document.getElementById("parts-data").textContent);
const byId = (id) => document.getElementById(id);
const asked = view.fromAddress((name) => url.get(name, (v) => v !== null, null));
const state = { ...asked.state };
if (valid(asked.range)) url.set("parts-range", asked.range, DEFAULT_RANGE);
for (const name of ["supply-scope", "supply-range"]) url.set(name, null, null); // now under this page's names

let bank = null; // the Bank's series, read the first time one of their splits is chosen
const data = () => (state.split === "goods" ? page : bank);
const bounds = () => {
  if (state.split !== "goods") return page.bounds[state.split];
  const all = page.series[state.index][state.rate];
  return { first: all[0][0], last: all.at(-1)[0] };
};
// each part keeps its color between the bars and the lines
const LOOKS = [
  { stroke: "var(--ink)", dash: null, width: 2 }, { stroke: "var(--part1)", dash: "7 4", width: 2.25 },
  { stroke: "var(--part2)", dash: null, width: 2.25 }, { stroke: "var(--part3)", dash: "9 3 2 3", width: 2.25 },
];

let turn = 0;
function draw(span) {
  const mine = ++turn;
  const goods = state.split === "goods";
  for (const k of Object.keys(view.DEFAULTS)) {
    url.set(`parts-${k}`, state[k], view.DEFAULTS[k]);
    if (k !== "split") byId("parts-settings").querySelector(`[data-setting="${k}"]`).hidden = !view.HAS[state.split].includes(k);
  }
  sync([`${month(span.from)} to ${month(span.to)}`]);
  byId("parts-limit").textContent = view.LIMITS[state.split];
  for (const node of document.querySelectorAll("#parts [data-for]")) node.hidden = !node.dataset.for.split(" ").includes(goods ? state.index : state.split);
  byId("parts-howto").textContent = view.howto(state);
  byId("parts-builder").href = `${page.base}chart-builder/?chart-series=${view.builder(state).map((x) => x.join("*")).join(".")}&chart-range=${span.id}`;
  const file = document.querySelector('[data-csv-view="parts-chart"]');
  byId("parts-chart").classList.toggle("waiting", !data());
  if (!data()) {
    // never the last view's chart, or its file, under the new name
    byId("parts-chart").querySelector(".figure-title").textContent = view.title(state);
    byId("parts-gap").hidden = file.disabled = true;
    showLoading(byId("parts-chart-plot"), "the series");
    getData("contributions-bank.json").then((d) => { bank = d; if (mine === turn) redraw(); }, () => (mine === turn ? showFailed(byId("parts-chart-plot"), redraw, "the series") : null));
    return;
  }
  const all = view.rows(data(), state);
  const shown = all.filter((r) => within(span)(r.month));
  const own = state.what === "rate";
  const [whole, names, label] = [view.whole(state), view.names(state), view.RATES[state.rate]];
  const line = shown.some((r) => r.whole !== null) ? whole : null;
  const source = goods ? view.SOURCE[state.index] : `${page.credit[state.split]}; ${view.inText(state)}: U.S. Bureau of Economic Analysis`;
  const file_ = goods ? `core-parts-${state.index}-${state.rate}-${state.what}` : state.split === "supply" ? `supply-demand-${state.scope}` : `cyclical-core-pce-${state.what}`;
  show("parts-chart", {
    kind: own ? "lines" : "stack", title: view.title(state), unit: own ? `Percent, ${label}` : `Percentage points of ${view.inText(state)}; ${view.inText(state)} in percent, ${label}`,
    names: own ? [whole, ...names] : names, short: own ? [whole, ...view.shortNames(state)] : null, looks: LOOKS,
    rows: shown.map((r) => ({ month: r.month, values: own ? [r.whole, ...r.values] : r.values, line: own ? undefined : r.whole, gap: r.gap })),
    line: own ? null : line, digits: own ? 1 : 2, signedValues: !own, suffix: own ? "%" : " pp", gaps: goods ? page.unpublished[state.index] : {},
    extra: own || !line ? null : { name: `Sum of the parts minus ${state.scope}`, of: (r) => r.gap },
    csv: { name: `${file_}-${span.from}-to-${span.to}`, unit: own ? `${label}, %` : `contribution to ${label}, pp`, source },
  });
  const note = [view.gapText(shown, state), view.startText(shown, all, state), view.endText(all, state, page.published)].filter(Boolean).join(" ");
  byId("parts-gap").hidden = !note;
  byId("parts-gap").textContent = note;
}

const sync = toolbar("parts-settings", state, () => {
  Object.assign(state, view.settle(state)); // a new split keeps the settings it has; the others return to core PCE, y/y
  redraw();
});
const redraw = dates("parts-dates", "parts-range", draw, bounds);
onWidth(byId("parts-chart"), redraw);
