// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { inline, list, longMonth, month } from "./format.js";

export const FAMILY = { cpi: "Core CPI", pce: "Core PCE" };
export const SCOPE = { core: "", core_ex_shelter: " excluding shelter" };
export const name = (m) => `${FAMILY[m.family]}${SCOPE[m.scope]}`;
export const percent = (value) => (value === null ? "–" : `${Math.round(value)}%`);

/** {month, shares: [five], above, count} for every month, nulls where no rate exists. */
export const rows = (m) =>
  m.months.map(([key, ...v]) => ({ month: key, shares: v.slice(0, 5), above: v[5], count: v[6] }));

const latest = (m) => rows(m).find((r) => r.month === m.as_of);

export function facts(file) {
  return ["cpi", "pce"]
    .map((family) => {
      const core = file.measures[`${family}_core`];
      const ex = file.measures[`${family}_core_ex_shelter`];
      const row = latest(core);
      const shares = file.buckets.map((b, i) => `${percent(row.shares[i])} ${b.includes(" to ") ? "at " : ""}${b}`).join(", ");
      return `${FAMILY[family]}, ${longMonth(core.as_of)}, spending by 12-month rate: ${shares}. ` +
        `3-month rate above 12-month rate: ${percent(row.above)} of spending (${percent(latest(ex).above)} excluding shelter), ${percent(row.count)} of categories.`;
    })
    .join(" ");
}

export const TITLES = {
  buckets: "Share of core spending by 12\u2011month inflation rate",
  above: "Share of core with a 3\u2011month rate above its 12\u2011month rate",
};

/** Category counts, stand-ins and gaps for one measure, as facts. */
export function counts(m, kind) {
  const used = kind === "above" ? m.paired : m.with_year;
  const parts = [`${name(m)}: ${m.listed} categories; ${used} used in ${month(m.as_of)}.`];
  if (m.parents.length) parts.push(`${m.parents.length === 1 ? "One parent class stands" : `${m.parents.length} parent classes stand`} in for missing categories: ${list(m.parents.map(inline))}.`);
  if (m.without_year.length) parts.push(`Left out, not published: ${list(m.without_year.map(inline))}.`);
  return parts.join(" ");
}

export function gaps(m, from, kind) {
  const none = rows(m).filter((r) => r.month >= from && (kind === "above" ? r.above : r.shares[0]) === null);
  return none.length ? `${name(m)} has no value for ${list(none.map((r) => month(r.month)))}.` : "";
}

export function largest(file) {
  const top = ["cpi_core", "pce_core"].map((id) => {
    const m = file.measures[id];
    const item = m.components[0]; // sorted by share
    return `${inline(item.name)}, ${percent(item.share)} of ${name(m).replace("Core", "core")}`;
  });
  return `Largest categories: ${list(top)}.`;
}
