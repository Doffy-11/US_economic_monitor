// How the numbers of the Labor market and Real activity are named and written: each row has its own unit
// (docs/METHODS.md, "Labor market" and "Real activity"), and each group of the Compare table its own column headings.
// `unit`: jobs and change (thousands of jobs), percent, growth (a yearly growth rate, as published), pp,
// ratio, index (hours), wage (pay and labor costs) and real (inflation-adjusted spending, income and GDP), all three as
// percent changes, nominal (the same, not adjusted for inflation), homes (a count, with percent changes), pace (a
// growth rate, as published) and nowcast (an estimate of growth, as published).
// `k`: lv (level), d1, d3, d6, d12 (over 1, 3, 6 and 12 months), or main, the number people quote.
import { month, rate, shift, signed, whole } from "./format.js";

/* ---- The column headings, by kind of group (`heads` in config/labor.yaml and activity.yaml) ---- */

const changes = (level) => [
  ["lv", level, level],
  ["d1", "Change in 1 month", "1m change"],
  ["d3", "Change in 3 months", "3m change"],
  ["d12", "Change in 12 months", "12m change"],
];
/** {unit, title: the unit in the group's title, where it says more; columns: four of [key, full meaning, heading] or
 * null, so that the columns of all groups line up}. The meaning shows when pointing at a heading. */
export const HEADS = {
  jobs: {
    unit: "thousands",
    columns: [
      ["lv", "Level", "Level"],
      ["d1", "Change in 1 month", "1m change"],
      ["d3", "Average per month, 3 months", "3m avg"],
      ["d12", "Average per month, 12 months", "12m avg"],
    ],
  },
  change: { unit: "thousands", columns: [null, ["d1", "Change in 1 month", "1m change"], null, null] },
  rate: { unit: "percent", title: "percent; changes in pp", points: true, columns: changes("Rate") },
  ratio: { unit: "ratio", columns: changes("Ratio") },
  points: { unit: "percentage points", columns: changes("Level") },
  month: {
    unit: "percent",
    columns: [
      ["d1", "m/m", "m/m"],
      ["d3", "3m ann.", "3m ann."],
      ["d6", "6m ann.", "6m ann."],
      ["d12", "y/y", "y/y"],
    ],
  },
  homes: {
    unit: "thousands of homes",
    title: "thousands; changes in percent",
    columns: [["lv", "Level", "Level"], ["d1", "m/m", "m/m"], null, ["d12", "y/y", "y/y"]],
  },
  pace: { unit: "percent", columns: [null, ["d3", "q/q ann.", "q/q ann."], null, null] },
  nowcast: { unit: "percent, q/q ann.", columns: [["lv", "Latest estimate", "Estimate"], null, null, null] },
  quarter: { unit: "percent", columns: [null, ["d3", "q/q ann.", "q/q ann."], null, ["d12", "y/y", "y/y"]] },
};
/** A heading in full: with "pp" where the group's unit is percent and the column holds a difference. */
export const headOf = (heads, [k, name]) => (heads.points && k !== "lv" ? `${name}, pp` : name);
/** The headings of one row: those of its unit. */
export const headsOf = (r) =>
  HEADS[
    {
      jobs: "jobs",
      change: "change",
      percent: "rate",
      growth: "rate",
      ratio: "ratio",
      pp: "points",
      nowcast: "nowcast",
      homes: "homes",
      pace: "pace",
    }[r.unit] ?? (r.frequency === "quarterly" ? "quarter" : "month")
  ];
export const columnsOf = (r) => headsOf(r).columns.filter(Boolean);
/** A figure by its name on its own, away from the heading row: "Change in 1 month", "Change in 1 quarter". */
export function nameOf(r, k) {
  if (k === "d3" && r.frequency === "quarterly" && r.unit === "percent") return "Change in 1 quarter";
  return columnsOf(r).find(([key]) => key === k)?.[1] ?? "";
}
/** The same, short, for a button. */
export const shortOf = (r, k) =>
  k === "d3" && r.frequency === "quarterly" && r.unit === "percent"
    ? "1q change"
    : (columnsOf(r).find(([key]) => key === k)?.[2] ?? "");

/* ---- By month: one figure for each row, by what the reader chose ---- */

/** The number people quote: jobs added, the level of a rate, the y/y of pay, costs, hours, spending and GDP. */
export const mainOf = (r) =>
  ({ jobs: "d1", change: "d1", index: "d12", wage: "d12", real: "d12", nominal: "d12", pace: "d3" })[
    r.unit
  ] ?? "lv";
/** The choices of By month: {id: row => key}. A quarterly series has no change over one month. */
export const FIGURES = {
  main: mainOf,
  one: (r) => (r.unit === "nowcast" ? "lv" : r.frequency === "quarterly" ? "d3" : "d1"),
  year: () => "d12",
};
/** What a group's rows hold By month: "change in 1 month, thousands", "y/y, percent". */
export function figureOf(r, choice) {
  const k = FIGURES[choice](r);
  return withUnit(nameOf(r, k) || "Change in 12 months", r, k);
}
function withUnit(name, r, k) {
  const words = /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
  const unit =
    k !== "lv" && ["percent", "growth", "ratio", "pp"].includes(r.unit)
      ? "pp"
      : k !== "lv" && r.unit === "homes"
        ? "percent"
        : headsOf(r).unit;
  return words === unit ? unit : `${words}, ${unit}`;
}
/** A column's name with its unit, as in the files: "change in 1 month, thousands", "change in 1 month, pp". */
export function fileName(r, k) {
  if (k === "d3" && r.unit === "jobs") return "average per month over 3 months, thousands";
  if (k === "d12" && r.unit === "jobs") return "average per month over 12 months, thousands";
  return withUnit(nameOf(r, k), r, k);
}

/* ---- Values ---- */

const at = (r, k) => FIGURES[k]?.(r) ?? k;
const isChange = (r) => ["index", "wage", "real", "nominal", "homes", "pace"].includes(r.unit); // percent changes of a published level

/** A value without its unit. */
export function cell(r, v, k) {
  const key = at(r, k);
  if (r.unit === "jobs" || r.unit === "change") return whole(v, key !== "lv");
  if (r.unit === "homes" && key === "lv") return whole(v);
  if (isChange(r))
    return r.unit !== "index" ? rate(v, key === "d1" ? 2 : 1) : signed(v, key === "d1" ? 2 : 1);
  const digits = ["percent", "growth", "nowcast"].includes(r.unit) ? 1 : 2;
  return key === "lv" ? rate(v, digits) : signed(v, digits);
}
/** The unit of a value, to write after it: "%", " pp", " thousand", "". */
export function unitText(r, k) {
  if (r.unit === "jobs" || r.unit === "change") return " thousand";
  if (r.unit === "homes" && at(r, k) === "lv") return " thousand";
  if (isChange(r) || (["percent", "growth", "nowcast"].includes(r.unit) && at(r, k) === "lv")) return "%";
  return r.unit === "ratio" ? "" : " pp";
}
/** A value with its unit: "−6 thousand", "4.0%", "−0.1 pp". */
export const text = (r, v, k) => (v === null || v === undefined ? "–" : `${cell(r, v, k)}${unitText(r, k)}`);

/** A period's name: "Oct 2025", or "Q4 2025" for a quarterly series. */
const named = (r, m) =>
  r.frequency === "quarterly" ? `Q${Math.ceil(Number(m.slice(5, 7)) / 3)} ${m.slice(0, 4)}` : month(m);

/** Why a change cannot be calculated: the period it starts from, `name`, has no value for the reason `why`. */
export const lacking = (name, why) =>
  /^not available/i.test(why)
    ? `requires data for ${name}, which are ${why[0].toLowerCase()}${why.slice(1)}`
    : why;

/** Why a value is missing, in a few words. */
export function reason(r, m, k, first = null) {
  const key = at(r, k);
  if (r.unit === "change" && key !== "d1") return "published as a one-month change only";
  if (r.frequency === "quarterly" && (key === "d1" || key === "d6"))
    return "quarterly series, with no change over one month";
  if (r.frequency === "quarterly" && !/-(03|06|09|12)$/.test(m))
    return "quarterly series, dated to the last month of the quarter";
  if (r.unadjusted && key === "d3") return "not seasonally adjusted, y/y only";
  if (m > r.as_of) return "not yet released";
  const gaps = r.gaps ?? {};
  if (gaps[m]) return gaps[m];
  const needed = shift(m, -{ lv: 0, d1: 1, d3: 3, d6: 6, d12: 12 }[key]);
  if (gaps[needed]) return lacking(named(r, needed), gaps[needed]);
  if (first && m < first) return "not available before the series starts";
  return "not available";
}
