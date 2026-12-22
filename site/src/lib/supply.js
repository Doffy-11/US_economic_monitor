// Supply and demand: two charts of San Francisco Fed series, as published.
import * as view from "./supply-view.js";
import { monthly } from "./bank-series.js";
import { month } from "./format.js";
import { rangeButtons, within } from "./ranges.js";
import { onWidth } from "./svg.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";

const page = JSON.parse(document.getElementById("supply-data").textContent);
const byId = (id) => document.getElementById(id);
const state = { scope: url.get("supply-scope", Object.keys(view.SCOPES), "headline") };
const bounds = () => ({ first: page.months[0], last: page.months.at(-1) });

function draw(span) {
  url.set("supply-scope", state.scope, "headline");
  sync([`${month(span.from)} to ${month(span.to)}`]);
  const ids = view.ids(state.scope);
  show("supply-chart", {
    kind: "stack", title: view.title(state.scope), unit: "Percentage points", names: view.PARTS, rows: monthly(page, ids).filter((r) => within(span)(r.month)),
    line: null, digits: 2, signedValues: true, suffix: " pp",
    csv: { name: `supply-demand-${state.scope}-${span.from}-to-${span.to}`, unit: "contribution to y/y, pp", source: page.rows[ids[0]].credit },
  });
  show("supply-cyclical", {
    kind: "lines", title: "Cyclical and acyclical core PCE, y/y", unit: "Percent", names: view.CYCLICAL_NAMES, short: ["Cyclical", "Acyclical"], rows: monthly(page, view.CYCLICAL).filter((r) => within(span)(r.month)),
    line: null, digits: 1, suffix: "%",
    csv: { name: `cyclical-core-pce-${span.from}-to-${span.to}`, unit: "y/y, %", source: page.rows[view.CYCLICAL[0]].credit },
  });
  byId("supply-builder").href = `${page.base}chart-builder/?chart-series=${ids.map((id) => `${id}*val`).join(".")}&chart-range=${span.id}`;
  byId("supply-builder-2").href = `${page.base}chart-builder/?chart-series=${view.CYCLICAL.map((id) => `${id}*yy`).join(".")}&chart-range=${span.id}`;
}

const sync = toolbar("supply-settings", state, () => redraw());
const redraw = rangeButtons("supply-ranges", "supply-range", draw, bounds);
onWidth(byId("supply-chart"), redraw);
