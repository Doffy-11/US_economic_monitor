// What differs between the monitors' "What moved this month" pages: the measures, the format and the
// words. The chart, its table and the history of an item (moved.js, moved-charts.js, Moved.astro)
// read these. A measure's `family` says which one it uses.
import { count, points, rate, signed } from "./format.js";

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const label = (m) => `${m.measure} ${m.family.toUpperCase()}`;

const INFLATION = {
  id: "inflation",
  file: "contributions-history.json",
  csv: "data/contributions.csv",
  key: (s) => `${s.index}_${s.basis}`, // the measure of the settings on show
  number: points,
  tick: (d) => String(Number(d.toFixed(2))).replace("-", "−"),
  total: (m) => capital(label(m)),
  title: (m) => `Contributions to ${label(m)} inflation by component, m/m`,
  // with the index's m/m and its average over the previous 12 months (the average is shown nowhere else)
  subtitle: (m, month) =>
    `Percentage points, ${month}. ${label(m)[0].toUpperCase()}${label(m).slice(1)} m/m ${points(m.total.now)}%; average of the previous 12 months ${points(m.total.usual)}%.`,
  other: "Not published separately",
  readout: (v) => `${points(v)} pp of m/m`,
  sorts: { now: "Contribution", gap: "Vs. average", name: "A–Z" },
  what: "Contribution",
  unit: "pp",
  unitLong: "percentage points",
  noun: "component",
  item: "Component",
  plural: "components",
  history: "contribution to m/m by month",
  rate: "mm", // how Build a chart shows an item
  chartLabel:
    "Contributions this month compared with the previous 12 months; every number is in the table under the chart",
  missing: "Months without a bar are those for which no change can be calculated.",
};

const LABOR = {
  id: "labor",
  single: "jobs",
  left: 400,
  numbers: [152, 82], // room for the names, wider than Inflation's
  file: "jobs-moved-history.json",
  csv: "data/jobs-moved.csv",
  key: () => "jobs",
  number: (v) => (v === null || v === undefined ? "–" : count(v, 1, true)),
  tick: (d) => count(d, Number.isInteger(d) ? 0 : 1),
  total: () => "Total nonfarm",
  title: () => "Change in payroll employment by industry, 1m change",
  subtitle: (m, month) =>
    `Thousands of jobs, ${month}. Total nonfarm ${count(m.total.now, 1, true)}; average of the previous 12 months ${count(m.total.usual, 1, true)}.`,
  other: "Rounding",
  readout: (v) => `${count(v, 1, true)} thousand jobs`,
  sorts: { now: "Change", gap: "Vs. average", name: "A–Z" },
  what: "Change",
  unit: "thousands",
  unitLong: "thousands of jobs",
  noun: "industry",
  item: "Industry",
  plural: "industries",
  history: "change in jobs by month",
  rate: "val",
  chartLabel:
    "Change in jobs this month compared with the previous 12 months; every number is in the table under the chart",
  missing: "",
};

const SPENDING = {
  ...INFLATION,
  id: "activity",
  single: "spending",
  file: "spending-moved-history.json",
  csv: "data/spending-moved.csv",
  key: () => "spending",
  total: () => "Real consumer spending",
  title: () => "Contributions to real consumer spending growth by category, m/m",
  subtitle: (m, month) =>
    `Percentage points, ${month}. Real consumer spending m/m ${points(m.total.now)}%; average of the previous 12 months ${points(m.total.usual)}%.`,
  other: "Difference from BEA’s m/m",
  // after a row's contribution: what it did itself
  extra: (r) =>
    r.real === null || r.real === undefined
      ? ""
      : ` Monthly change in the category: real spending ${points(r.real)}%, prices ${r.price === null ? "not available" : `${points(r.price)}%`}.`,
  extras: [
    ["real", "Real spending, m/m, %"],
    ["price", "Prices, m/m, %"],
  ],
  noun: "category",
  item: "Category",
  plural: "categories",
  /** The sum of the categories against BEA's m/m, in the month shown and at most. */
  gap: (m, largest, month) =>
    `In ${month(m.as_of)}, the categories sum to ${rate(m.total.now - m.other.now, 3)}%, compared with ${rate(m.total.now, 3)}% published by BEA, a difference of ${signed(-m.other.now, 4)} pp. The largest difference since ${month(largest.from)} is ${rate(largest.value, 3)} pp.`,
};

export const MOVED = { inflation: INFLATION, labor: LABOR, activity: SPENDING };
export const settingsOf = (m) => ({ jobs: LABOR, spending: SPENDING })[m.family] ?? INFLATION;
