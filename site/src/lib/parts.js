// Goods, housing and services: stacked contributions with core as a line, or each part's own rate.
import * as view from "./parts-view.js";
import { month } from "./format.js";
import { rangeButtons, within } from "./ranges.js";
import { onWidth } from "./svg.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";

const page = JSON.parse(document.getElementById("parts-data").textContent);
const byId = (id) => document.getElementById(id);
const FALLBACK = { index: "pce", rate: "yy", what: "contribution" };
const state = {
  index: url.get("parts-index", Object.keys(view.INDEXES), FALLBACK.index),
  rate: url.get("parts-rate", Object.keys(view.RATES), FALLBACK.rate),
  what: url.get("parts-what", Object.keys(view.SHOWS), FALLBACK.what),
};
const bounds = () => {
  const all = page.series[state.index][state.rate];
  return { first: all[0][0], last: all.at(-1)[0] };
};
// each part keeps its color between the bars and the lines
const LOOKS = [
  { stroke: "var(--ink)", dash: null, width: 2 }, { stroke: "var(--part1)", dash: "7 4", width: 2.25 },
  { stroke: "var(--part2)", dash: null, width: 2.25 }, { stroke: "var(--part3)", dash: "9 3 2 3", width: 2.25 },
];

function draw(span) {
  for (const k of Object.keys(FALLBACK)) url.set(`parts-${k}`, state[k], FALLBACK[k]);
  sync([`${month(span.from)} to ${month(span.to)}`]);
  const shown = view.rows(page, state).filter((r) => within(span)(r.month));
  const own = state.what === "rate";
  const [core, names] = [view.CORE[state.index], view.NAMES[state.index]];
  const label = view.RATES[state.rate];
  show("parts-chart", {
    kind: own ? "lines" : "stack", title: view.title(state), unit: own ? `Percent, ${label}` : `Percentage points of ${core.replace("Core", "core")}; ${core.replace("Core", "core")} in percent, ${label}`,
    names: own ? [core, ...names] : names, short: own ? [core, ...view.SHORT[state.index]] : null, looks: LOOKS,
    rows: shown.map((r) => ({ month: r.month, values: own ? [r.core, ...r.rate] : r.contribution, line: own ? undefined : r.core, gap: r.gap })),
    line: own ? null : core, digits: own ? 1 : 2, signedValues: !own, suffix: own ? "%" : " pp", gaps: page.unpublished[state.index],
    extra: own ? null : { name: "Sum of the parts minus core", of: (r) => r.gap },
    csv: { name: `core-parts-${state.index}-${state.rate}-${state.what}-${span.from}-to-${span.to}`, unit: own ? `${label}, %` : `contribution to ${label}, pp`, source: view.SOURCE[state.index] },
  });
  const note = view.gapText(shown, state);
  byId("parts-gap").hidden = !note;
  byId("parts-gap").textContent = note;
  for (const node of document.querySelectorAll("#parts [data-index]")) node.hidden = node.dataset.index !== state.index;
  byId("parts-howto").textContent = own ? "Each line is the price change of one part on its own, whatever its size. The dark line is core." : "Each bar is one month. Its three pieces are what each part adds to core inflation; pieces below zero lower it. The dark line is the published core rate.";
  byId("parts-builder").href = `${page.base}chart-builder/?chart-series=${view.BUILDER[state.index].map((id) => `${id}*${state.rate}`).join(".")}&chart-range=${span.id}`;
}

const sync = toolbar("parts-settings", state, () => redraw());
const redraw = rangeButtons("parts-ranges", "parts-range", draw, bounds);
onWidth(byId("parts-chart"), redraw);
