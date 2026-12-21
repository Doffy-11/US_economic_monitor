// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { inline, list, longMonth, month, shift } from "./format.js";

export const FAMILY = { cpi: "Core CPI", pce: "Core PCE" };
export const SCOPE = { core: "", core_ex_shelter: " excluding shelter" };
export const name = (m) => `${FAMILY[m.family]}${SCOPE[m.scope]}`;
export const percent = (value) => (value === null || value === undefined ? "–" : `${Math.round(value)}%`);

/** {month, shares: [one per threshold], above, count} for every month, nulls where no rate exists. */
export function rows(m, thresholds) {
  const n = thresholds.length;
  return m.months.map(([key, ...v]) => ({ month: key, shares: v.slice(0, n), above: v[n], count: v[n + 1] }));
}

const latest = (m, t) => rows(m, t).find((r) => r.month === m.as_of);

export function facts(file) {
  return ["cpi", "pce"]
    .map((family) => {
      const m = file.measures[`${family}_core`];
      const row = latest(m, file.thresholds);
      const shares = file.thresholds.map((t, i) => `above ${t}%, ${percent(row.shares[i])}`).join("; ");
      return `${FAMILY[family]}, ${longMonth(m.as_of)}, share of core spending with 12-month inflation ${shares}.`;
    })
    .join(" ");
}

/** Figure titles; a reader's own threshold is named after the fixed ones. */
export const titles = (thresholds, custom = null) => ({
  above: `Share of core spending with 12\u2011month inflation above ${list([...thresholds, ...(custom === null ? [] : [custom])].map((t) => `${t}%`))}`,
  faster: "Share of core spending with a 3\u2011month rate above its 12\u2011month rate",
});

/** Category counts, stand-ins and gaps for one measure, as facts. */
export function counts(m, kind) {
  const used = kind === "faster" ? m.paired : m.with_year;
  const parts = [`${name(m)}: ${m.listed} categories; ${used} used in ${month(m.as_of)}.`];
  if (m.parents.length) parts.push(`${m.parents.length === 1 ? "One parent class stands" : `${m.parents.length} parent classes stand`} in for missing categories: ${list(m.parents.map(inline))}.`);
  if (m.without_year.length) parts.push(`Left out, not published: ${list(m.without_year.map(inline))}.`);
  return parts.join(" ");
}

export function gaps(m, thresholds, from, kind, to = "9999-12") {
  const none = rows(m, thresholds).filter((r) => r.month >= from && r.month <= to && (kind === "faster" ? r.above : r.shares[0]) === null);
  return none.length ? `${name(m)} has no value for ${list(none.map((r) => month(r.month)))}.` : "";
}

/** Moves over the note threshold in the period shown, as table rows: month, threshold, category, points. */
export function moveRows(m, from, to = "9999-12") {
  return m.moves.filter(([month_]) => month_ >= from && month_ <= to).map(([month_, before, t, move, who]) => [
    before === shift(month_, -1) ? month(month_) : `${month(month_)} (from ${month(before)})`,
    `${t}%`,
    who ?? "Several categories",
    `${move > 0 ? "+" : "−"}${Math.round(Math.abs(move))}`,
  ]);
}

/** The size of owners' equivalent rent, which is split into four regions here. */
export function rentNote(file) {
  const m = file.measures.cpi_core;
  return m.rent_share ? `Owners’ equivalent rent, split here into its four published regions, is ${percent(m.rent_share)} of core CPI spending covered.` : "";
}

/** The largest category of one index (`top` is its first component, sorted by share). */
export function largest(m, top) {
  return `Largest category: ${inline(top.name)}, ${percent(top.share)} of ${name(m).replace("Core", "core")} spending covered.`;
}

/** {month: share} for one custom threshold, from breadth_custom.json; null where no rate exists. */
export function customShares(file, key, threshold) {
  const i = file.thresholds.indexOf(threshold);
  if (i < 0) return null;
  return Object.fromEntries(Object.entries(file.measures[key]).map(([m, v]) => [m, v === null ? null : v[i]]));
}
