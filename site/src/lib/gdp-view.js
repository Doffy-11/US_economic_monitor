// The GDP page: contributions over time, and the table of components (data/processed/activity/gdp.json, written by
// the pipeline). Nothing is computed here: `q` is q/q ann., `c` the contribution to it as BEA publishes it, `y` y/y.
import { quarterLabel } from "./alternatives-view.js";
import { rate, signed } from "./format.js";
import { historyCuts, historyTone } from "./tones.js";

export const SETTINGS = {
  show: {
    name: "gdp-show",
    label: "Show",
    options: { contributions: "Contributions over time", components: "By component" },
    fallback: "contributions",
  },
  split: {
    name: "gdp-split",
    label: "Split by",
    options: {
      four: "Consumers, investment, government, trade",
      private: "Private demand, government, trade and inventories",
    },
    fallback: "four",
    when: (s) => s.show === "contributions",
  },
  view: {
    name: "gdp-view",
    label: "View",
    options: { one: "One quarter", quarters: "By quarter" },
    fallback: "one",
    when: (s) => s.show === "components",
  },
  rate: {
    name: "gdp-rate",
    label: "Figure",
    options: { q: "q/q ann.", c: "Contribution", y: "y/y" },
    fallback: "q",
    when: (s) => s.show === "components" && s.view === "quarters",
  },
  color: {
    name: "gdp-color",
    label: "Colors",
    options: { on: "Colors", off: "No colors" },
    fallback: "on",
    when: (s) => s.show === "components" && s.view === "quarters",
  },
};
export const COLUMNS = [
  ["q", "q/q ann., %", "Change from the previous quarter, annual rate, percent"],
  ["c", "Contribution, pp", "Contribution to real GDP growth, q/q ann., percentage points"],
  [
    "before",
    "Contribution, previous quarter, pp",
    "Contribution to real GDP growth in the previous quarter, percentage points",
  ],
  ["y", "y/y, %", "Change from a year earlier, percent"],
];
export const FIGURES = { q: "q/q ann.", c: "Contribution to GDP growth", y: "y/y" };
export const QUARTERS = 8; // By quarter
const COLORS = { since: "2000-01", years: 10 };

/** The table at quarter `i`: [{line, depth, name, long, signs, q, c, before, y}]. */
export const oneQuarter = (gdp, i) =>
  gdp.rows.map((r) => ({ ...r, q: r.q[i], c: r.c[i], before: i ? r.c[i - 1] : null, y: r.y[i] }));
/** The quarters of By quarter: up to eight, the last one `to`. */
export const period = (gdp, to) => {
  const i = gdp.quarters.indexOf(to);
  return gdp.quarters.slice(Math.max(0, i - QUARTERS + 1), i + 1);
};
/** A color by the component's own history at the same figure; "" for the middle half. */
export function colors(gdp) {
  const cuts = new Map();
  return (r, k, v) => {
    const id = `${r.line}${k}`;
    if (!cuts.has(id)) cuts.set(id, historyCuts(gdp.quarters, r[k], COLORS));
    return historyTone(v, cuts.get(id));
  };
}

/** A figure as written: growth with one decimal, a contribution with two and its sign. The total of the
 * contributions is the growth of real GDP, which BEA publishes with one. */
export const cell = (r, k, v) =>
  v === null || v === undefined ? "–" : k === "q" || k === "y" || r.line === 1 ? rate(v, 1) : signed(v, 2);
export const text = (r, k, v) =>
  v === null || v === undefined
    ? "–"
    : `${cell(r, k, v)}${k === "q" || k === "y" || r.line === 1 ? "%" : " pp"}`;
export const why = (r, k) =>
  r.signs && (k === "q" || k === "y")
    ? "no growth rate, because the level can be negative"
    : "not available before the series starts";
/** Where a component's numbers come from. */
export function source(gdp, r) {
  const t = gdp.tables;
  const level = r.line === 1 ? `Table ${t.T11706}, line 1` : `Table ${t.T10103}, line ${r.line}`;
  return r.signs
    ? `BEA Table ${t.T10102}, line ${r.line}.`
    : r.line === 1
      ? `BEA ${level}, and Table ${t.T10101}, line 1; author’s calculations.`
      : `BEA ${level}, for growth (author’s calculations), and Table ${t.T10102}, line ${r.line}, for contributions.`;
}

/* ---- "Download this view" ---- */

const sourceOf = (gdp) =>
  `U.S. Bureau of Economic Analysis, Tables ${gdp.tables.T10102}, ${gdp.tables.T10103} and ${gdp.tables.T11706}`;
export function table(gdp, s, quarters) {
  if (s.view === "one") {
    const i = gdp.quarters.indexOf(quarters.at(-1));
    return {
      name: `gdp-by-component-${quarterLabel(quarters.at(-1)).replace(" ", "-").toLowerCase()}`,
      columns: [
        "component",
        "level of detail",
        "quarter",
        "q/q ann., %",
        "contribution to real GDP growth, pp",
        "contribution, previous quarter, pp",
        "y/y, %",
        "source",
      ],
      rows: oneQuarter(gdp, i).map((r) => [
        r.long,
        r.depth,
        quarterLabel(quarters.at(-1)),
        r.q,
        r.c,
        r.before,
        r.y,
        sourceOf(gdp),
      ]),
    };
  }
  return {
    name: `gdp-by-component-${s.rate}-by-quarter`,
    columns: ["component", "level of detail", "figure", ...quarters.map(quarterLabel), "source"],
    rows: gdp.rows.map((r) => [
      r.long,
      r.depth,
      { q: "q/q ann., %", c: "contribution to real GDP growth, pp", y: "y/y, %" }[s.rate],
      ...quarters.map((q) => r[s.rate][gdp.quarters.indexOf(q)]),
      sourceOf(gdp),
    ]),
  };
}
