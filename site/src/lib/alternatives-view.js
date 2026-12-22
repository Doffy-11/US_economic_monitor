// Alternative measures page: the table, its sorting, the CSV, and "Make your own".
// "Make your own" uses the pipeline's arithmetic (pipeline/measures/alternatives.py): start from
// published PCE, or PCE excluding food, energy or both when those are left out, then take the
// other ticked categories out by spending share at the start of each window. Tests check it
// gives the pipeline's numbers (AGENTS.md rule 9).

// table columns, left to right; the panel chooses its rate among the same four
export const RATES = { mm: "m/m", "3m": "3m ann.", "6m": "6m ann.", yy: "y/y" };
export const SETTINGS = {
  rate: { name: "alt-rate", values: Object.keys(RATES), fallback: "yy" },
  sort: { name: "alt-sort", values: ["groups", ...Object.keys(RATES)], fallback: "groups" },
  compare: { name: "alt-compare", values: ["none", "core"], fallback: "none" },
};
const ANNUALIZED = { 3: true, 6: true };
const KEY = { 1: "mm", 3: "3m", 6: "6m", 12: "yy" };
const asRate = (change, h) => (change === null ? null : ANNUALIZED[h] ? ((1 + change) ** (12 / h) - 1) * 100 : change * 100);

/** Change of `base` without the parts: parts are [share of base at the start, change]. */
export function leaveOut(whole, parts) {
  const taken = parts.reduce((s, [w]) => s + w, 0);
  return (whole - parts.reduce((s, [w, c]) => s + w * c, 0)) / (1 - taken);
}

/** The starting point and the lines still to take out, for a set of left-out ids. */
export function baseFor(custom, outs) {
  const ids = [...outs].map(String);
  const big = ["73", "371"].filter((k) => ids.includes(k));
  const base = String(custom.bases[big.join(",")]);
  return { base, rest: ids.filter((k) => !big.includes(k)) };
}

/** One window: the change of the custom measure, or null when an input is missing. */
function windowChange(custom, base, rest, w) {
  const [spendBase, changeBase] = custom.items[base][w];
  if (spendBase === null || changeBase === null || !spendBase) return null;
  const parts = [];
  for (const id of rest) {
    const [spend, change] = custom.items[id][w];
    if (spend === null || change === null) return null;
    parts.push([((custom.signs[id] ?? 1) * spend) / spendBase, change]);
  }
  return leaveOut(changeBase, parts);
}

/** {base, rest, rate: {mm, 3m, 6m, yy}} of PCE with the `outs` categories left out. */
export function custom(customData, outs) {
  const { base, rest } = baseFor(customData, outs);
  const out = { base, rest, rate: {} };
  customData.windows.forEach(([, h], w) => {
    out.rate[KEY[h]] = asRate(windowChange(customData, base, rest, w), h);
  });
  return out;
}

/** Every row, with its group, in page order. */
export const rows = (data) => data.groups.flatMap((g) => g.rows.map((r) => ({ ...r, group: g.id, groupLabel: g.label })));

/** Rows in the chosen order: grouped as published, or fastest first at one rate. */
export function sorted(data, sort) {
  const all = rows(data);
  if (sort === "groups") return all;
  return [...all].sort((a, b) => (b.rate[sort] ?? -Infinity) - (a.rate[sort] ?? -Infinity));
}

/** "Download this view": the rows in the order shown, at all four rates, with source and release. */
export function table(data, shown, meta = {}) {
  return {
    name: "alternative-measures",
    columns: ["group", "measure", "explanation", ...Object.values(RATES), "month", "source", "release"],
    rows: shown.map((r) => [r.groupLabel, r.name, r.explain, ...Object.keys(RATES).map((k) => r.rate[k]), data.as_of, r.source, meta.release ?? ""]),
  };
}
