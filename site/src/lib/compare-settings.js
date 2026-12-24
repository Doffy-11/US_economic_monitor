// What differs between the monitors' Compare tables, in one place each: the columns and rates, the
// colors of By month, the measure to compare with, and the words. The groups, their order and
// their key rows come with the data (config/categories.yaml for Inflation). The table, By month
// and the chart panel (alternatives-view.js, alternatives.js, CompareTable.astro) read these.

import * as format from "./labor-format.js";

const INFLATION = {
  id: "inflation",
  files: { history: "pce-alternatives-history.json", csv: "data/pce-alternatives.csv", name: "inflation-measures" },
  // table columns, left to right, with the months each one looks back; the panel chooses among the same
  rates: { mm: "m/m", "3m": "3m ann.", "6m": "6m ann.", yy: "y/y" },
  back: { mm: 1, "3m": 3, "6m": 6, yy: 12 },
  monthRates: { yy: "y/y", mm: "m/m" },
  rate: "yy", // the panel's and By month's first rate
  sortWord: "Fastest",
  phones: "mm", // the column phones leave out
  // By month: "steps" colors a rate above fixed levels (config/page.yaml, `shade_percent`) and
  // below zero; "history" colors it by its place in the series' own history (see tones.js)
  colors: { kind: "steps" },
  reference: true, // a line at the goal (2%) in the panel
  compare: { id: "core", label: "Core PCE" },
  family: "pce", // the release of a row that names none
  anchor: ["pce", "cpi"], // By month ends at the latest month of these groups' own rows
  // the index of a row, beside its name where the group headings are gone or far: two rows are "Energy"
  tags: { pce: "PCE", cpi: "CPI", ppi: "PPI", imports: "Import prices", gdp: "GDP prices", expectations: "Inflation expectations" },
  levels: { expectations: "expectation" }, // groups whose rows are levels, whatever their unit
  // a sort by a rate leaves out what is not one: [one, more than one]
  rateName: ["an inflation rate", "inflation rates"],
  kinds: { share: ["share", "shares"], index: ["index", "indexes"], pp: ["contribution in percentage points", "contributions in percentage points"], expectation: ["expectation", "expectations"] },
  shareOf: "spending or categories",
  title: "Inflation measures",
  own: true, // "Make your own"
  average: true, // the average of two reference years as an extra column
  // an address written before December 2026 named what was closed; without a name, PCE and CPI were
  // open except for their breadth shares, and on wide screens the panel showed PCE
  old: { shut: "expectations.gdp.imports.ppi", closed: "cpi_all_breadth.cpi_breadth.pce_all_breadth.pce_breadth", row: "pce" },
};

/** Labor market. Its rows have different units, so each group has its own column headings, and what a
 * column holds, its format and its missing values come from labor-format.js. */
const LABOR = {
  id: "labor",
  files: { history: "labor-history.json", csv: "data/labor-measures.csv", name: "labor-market-measures" },
  rates: { lv: "Level", d1: "1 month", d3: "3 months", d6: "6 months", d12: "12 months" }, // never shown: each row names its own
  back: { lv: 0, d1: 1, d3: 3, d6: 6, d12: 12 },
  monthRates: { main: "Jobs added, rates, y/y", one: "Change in 1 month or quarter", year: "Change in 12 months" },
  rate: "main",
  phones: 2, // the position, among the four columns, of the one phones leave out
  colors: { kind: "history", since: "2000-01", years: 10 },
  reference: false,
  compare: { id: "unemployment_unemployment_rate_u_3", label: "Unemployment rate", when: (r) => r.unit === "percent" },
  family: "jobs",
  anchor: ["jobs", "unemployment"],
  tags: {},
  levels: {},
  kinds: {},
  title: "Labor market measures",
  headings: "“3m avg” and “12m avg” are averages per month.",
  mixed: format, // rows of different units
  own: false,
  average: false,
};

/** Real activity. As for the Labor market, with monthly and quarterly groups: each kind has its own view over time. */
const ACTIVITY = {
  ...LABOR,
  id: "activity",
  files: { history: "activity-history.json", csv: "data/activity-measures.csv", name: "real-activity-measures" },
  monthRates: { main: "y/y, rates, counts and estimates", one: "m/m or q/q ann." },
  compare: { id: "none", label: "Nothing", when: () => false },
  family: "pce",
  anchor: ["spending"],
  quarters: ["total"], // By quarter, which ends at the latest quarter of these groups
  title: "Real activity measures",
  headings: "Each group’s heading says whether it is after inflation, in current dollars, a count, an index or a rate.",
  // a line in the panel, with its own row, figure and value (compare.json): the FOMC's longer-run growth
  mark: { id: "gdp_real_gdp", key: "d12", field: "longer_run_gdp" },
};

export const COMPARE = { inflation: INFLATION, labor: LABOR, activity: ACTIVITY };
