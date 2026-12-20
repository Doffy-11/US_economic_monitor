// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { inline, list, longMonth, month } from "./format.js";

export const NAMES = { cpi_core: "Core CPI", pce_core: "Core PCE" };
export const percent = (value) => (value === null ? "–" : `${Math.round(value)}%`);

/** {month, shares: [five], above} for every month, nulls where no rate exists. */
export const rows = (measure) =>
  measure.months.map(([key, ...values]) => ({ month: key, shares: values.slice(0, -1), above: values.at(-1) }));

const latest = (measure) => rows(measure).find((r) => r.month === measure.as_of);

export function facts(file) {
  return Object.entries(file.measures)
    .map(([id, m]) => {
      const row = latest(m);
      const shares = file.buckets.map((b, i) => `${percent(row.shares[i])} ${b.includes(" to ") ? "at " : ""}${b}`).join(", ");
      const above = row.above === null ? "not available" : percent(row.above);
      return `${NAMES[id]}, ${longMonth(m.as_of)}, spending by 12-month rate: ${shares}. 3-month rate above 12-month rate: ${above} of spending.`;
    })
    .join(" ");
}

export const TITLES = {
  buckets: "Share of core spending by 12‑month inflation rate",
  above: "Share of core spending with a 3‑month rate above its 12‑month rate",
};

/** Items left out this month, months without a split, and the size of the largest item. */
export function notes(file, from, kind) {
  const parts = [];
  for (const [id, m] of Object.entries(file.measures)) {
    const absent = kind === "above" ? [...m.without_year, ...m.without_short] : m.without_year;
    if (absent.length) parts.push(`${NAMES[id]} leaves out ${list(absent.map(inline))} in ${month(m.as_of)}: a month it needs was not published.`);
    const gaps = rows(m).filter((r) => r.month >= from && (kind === "above" ? r.above : r.shares[0]) === null);
    if (gaps.length) parts.push(`${NAMES[id]} has no value for ${list(gaps.map((r) => month(r.month)))}.`);
  }
  if (kind !== "above") {
    const top = Object.entries(file.measures).map(([id, m]) => {
      const item = [...m.components].sort((a, b) => b.share - a.share)[0];
      return `${inline(item.name)}, ${percent(item.share)} of ${NAMES[id].replace("Core", "core")}`;
    });
    parts.push(`Largest components: ${list(top)}.`);
  }
  return parts.length ? `${parts.join(" ")} ` : "";
}
