// How the Labor market's numbers are written: each row has its own unit (docs/METHODS.md, "Labor market").
// `unit`: jobs and change (thousands of jobs), percent, pp, ratio, index (hours, as percent changes).
// `k`: lv (level), d1, d3, d12 (changes over 1, 3 and 12 months), or main, the number people quote.
import { month, rate, shift, signed, whole } from "./format.js";

/** The column that holds a row's main figure: the monthly change of jobs, the level of a percentage. */
export const mainOf = (r) => (r.unit === "jobs" || r.unit === "change" ? "d1" : r.unit === "index" ? (r.frequency === "quarterly" ? "d3" : "d1") : "lv");
const at = (r, k) => (k === "main" ? mainOf(r) : k);

/** A value without its unit. */
export function cell(r, v, k) {
  const key = at(r, k);
  if (r.unit === "jobs" || r.unit === "change") return whole(v, key !== "lv");
  if (r.unit === "index") return signed(v, key === "d1" ? 2 : 1);
  const digits = r.unit === "percent" ? 1 : 2;
  return key === "lv" ? rate(v, digits) : signed(v, digits);
}
/** The unit of a value, to write after it: "%", " pp", " thousand", "". */
export function unitText(r, k) {
  if (r.unit === "jobs" || r.unit === "change") return " thousand";
  if (r.unit === "index" || (r.unit === "percent" && at(r, k) === "lv")) return "%";
  return r.unit === "ratio" ? "" : " pp";
}
/** A value with its unit: "−6 thousand", "4.0%", "−0.1 pp". */
export const text = (r, v, k) => (v === null || v === undefined ? "–" : `${cell(r, v, k)}${unitText(r, k)}`);

/** The units of a row's columns, in words, for the CSV. */
export const unitsOf = (r) => ({
  jobs: "thousands; changes are monthly averages", change: "thousands", percent: "percent; changes in percentage points",
  pp: "percentage points", ratio: "openings per unemployed person", index: "percent changes; 3 months at a yearly rate",
}[r.unit]);

/** Why a value is missing, in a few words. */
export function reason(r, m, k, first = null) {
  const key = at(r, k);
  if (r.unit === "index" && key === "lv") return "hours: shown as percent changes";
  if (r.unit === "change" && key !== "d1") return "published as a change over one month only";
  if (r.frequency === "quarterly" && key === "d1") return "quarterly series: no change over one month";
  if (r.frequency === "quarterly" && !/-(03|06|09|12)$/.test(m)) return "quarterly series: values at quarter ends";
  if (m > r.as_of) return "not yet released";
  const gaps = r.gaps ?? {};
  if (gaps[m]) return `${month(m)}: ${gaps[m]}`;
  const needed = shift(m, -{ lv: 0, d1: 1, d3: 3, d12: 12 }[key]);
  if (gaps[needed]) return `needs ${month(needed)} (${gaps[needed]})`;
  if (first && m < first) return "before the series starts";
  return "not available";
}
