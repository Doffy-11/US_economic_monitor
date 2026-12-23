// What differs between the monitors' Compare tables, in one place each: the columns and rates, the
// colors of By month, the measure to compare with, and the words. The groups, their order and
// their key rows come with the data (config/categories.yaml for Inflation). The table, By month
// and the chart panel (alternatives-view.js, alternatives.js, CompareTable.astro) read these.

import { cell, mainOf, reason, unitText, unitsOf } from "./labor-format.js";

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

/** Labor market. Its rows have different units, so what a column holds, its format and its missing
 * values come from labor-format.js. "Main figure" is the number people quote: the monthly change of
 * jobs, the level of a percentage. */
const LABOR = {
  id: "labor",
  files: { history: "labor-history.json", csv: "data/labor-measures.csv", name: "labor-market-measures" },
  rates: { lv: "Level", d1: "1 month", d3: "3 months", d12: "12 months" },
  back: { main: 0, lv: 0, d1: 1, d3: 3, d12: 12 },
  monthRates: { main: "Main figure", d1: "1 month", d12: "12 months" },
  rate: "main",
  sortWord: "Highest",
  phones: "d3",
  colors: { kind: "history", since: "2000-01", years: 10 },
  reference: false,
  compare: { id: "unemployment_unemployment_rate_u_3", label: "Unemployment rate", when: (r) => r.unit === "percent" },
  family: "jobs",
  anchor: ["jobs", "unemployment"],
  tags: {},
  levels: {},
  rateName: ["a measure with this column", "measures with this column"],
  kinds: {},
  title: "Labor market measures",
  mixed: { cell, mainOf, reason, unitText, unitsOf }, // rows of different units
  subtitle: "Jobs in thousands: the change over 1 month, and the average monthly change over 3 and 12 months. Percentages: the level, and the change in percentage points. Hours: percent changes, the one over 3 months at a yearly rate.",
  own: false,
  average: false,
};

export const COMPARE = { inflation: INFLATION, labor: LABOR };
