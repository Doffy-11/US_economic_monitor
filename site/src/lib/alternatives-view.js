// Alternative measures page: the table, the shared strip scale, and "Make your own".
// "Make your own" uses the pipeline's arithmetic (pipeline/measures/alternatives.py): start from
// published PCE, or PCE excluding food, energy or both when those are left out, then take the
// other ticked categories out by spending share at the start of each window. Tests check it
// gives the pipeline's numbers (AGENTS.md rule 9).
import { longMonth, rate } from "./format.js";

export const RATES = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
export const ORDERS = { groups: "By group", fastest: "Fastest" };
export const SETTINGS = {
  rate: { name: "alt-rate", values: Object.keys(RATES), fallback: "yy" },
  order: { name: "alt-order", values: Object.keys(ORDERS), fallback: "groups" },
  compare: { name: "alt-compare", values: ["none", "core"], fallback: "none" },
};
const ANNUALIZED = { 3: true, 6: true };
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

/** {base, rest, rate: {3m, 6m, yy}, normal} of PCE with the `outs` categories left out. */
export function custom(customData, outs) {
  const { base, rest } = baseFor(customData, outs);
  const windows = customData.windows;
  const out = { base, rest, rate: {} };
  windows.forEach(([m, h], w) => {
    if (m !== customData.latest) return;
    out.rate[{ 3: "3m", 6: "6m", 12: "yy" }[h]] = asRate(windowChange(customData, base, rest, w), h);
  });
  const yearly = windows.map(([m, h], w) => (m === customData.latest ? undefined : asRate(windowChange(customData, base, rest, w), h))).filter((v) => v !== undefined);
  out.normal = yearly.length === customData.normal_months.length && !yearly.includes(null) ? yearly.reduce((a, b) => a + b, 0) / yearly.length : null;
  return out;
}

/** Every row, with its group, in page order. */
export const rows = (data) => data.groups.flatMap((g) => g.rows.map((r) => ({ ...r, group: g.id, groupLabel: g.label })));

/** One scale for every strip: all y/y, 6m ann., 3m ann. and normals, and 2%. */
export function stripDomain(data, extra = []) {
  const values = [...rows(data).flatMap((r) => [r.rate.yy, r.rate["6m"], r.rate["3m"], r.normal]), ...extra, 2].filter((v) => v !== null && v !== undefined);
  return [Math.floor(Math.min(...values)), Math.ceil(Math.max(...values))];
}

const signed = (v) => `${v < 0 ? "−" : ""}${Math.abs(v)}`;
/** The strip column's header: its scale. */
export const scaleLabel = ([lo, hi]) => `On one scale, ${signed(lo)} to ${signed(hi)}%`;

/** Plain sentences on the spread of the measures at the chosen rate. Facts only. */
export function reading(data, s) {
  const key = s.rate;
  const all = rows(data).filter((r) => r.rate[key] !== null).sort((a, b) => a.rate[key] - b.rate[key]);
  const core = rows(data).find((r) => r.id === "core");
  const [low, high] = [all[0], all.at(-1)];
  return [
    `In ${longMonth(data.as_of)}, core PCE prices rose ${rate(core.rate[key])}% (${RATES[key]}).`,
    `Across the ${all.length} measures on this page, the ${RATES[key]} rate ran from ${rate(low.rate[key])}% (${low.name}) to ${rate(high.rate[key])}% (${high.name}).`,
  ];
}

/** "Download this view": the rows shown, with the custom measure if any, source and release. */
export function table(data, shown, meta = {}) {
  return {
    name: "alternative-measures",
    columns: ["group", "measure", "explanation", "y/y", "6m ann.", "3m ann.", "normal y/y 2016-2019", "month", "source", "release"],
    rows: shown.map((r) => [r.groupLabel, r.name, r.explain, r.rate.yy, r.rate["6m"], r.rate["3m"], r.normal, data.as_of, r.source, meta.release ?? ""]),
  };
}
