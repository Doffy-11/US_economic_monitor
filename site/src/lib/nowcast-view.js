// GDP nowcasts: the two Banks' estimates beside BEA's first estimate (data/processed/activity/nowcasts.json; GDPNow from
// display_only.json). The only arithmetic here is the difference between two published numbers.
import { quarterLabel } from "./alternatives-view.js";
import { shift } from "./format.js";

export const MODELS = [
  ["gdpnow", "GDPNow"],
  ["ny_nowcast", "New York Fed"],
];

/** The quarters that can be chosen under This quarter: the current one, and later ones both models cover. */
export function choices(data) {
  const all = MODELS.map(([m]) => Object.keys(data.models[m]?.now ?? {}));
  return [data.quarter, ...all[0].filter((q) => q > data.quarter && all.every((list) => list.includes(q)))];
}
/** The estimates of one quarter by day: [{day, values: [GDPNow, New York Fed]}], null on days a model has none. */
export function byDay(data, quarter) {
  const paths = MODELS.map(([m]) => new Map(data.models[m]?.now[quarter] ?? []));
  const days = [...new Set(paths.flatMap((p) => [...p.keys()]))].sort();
  return days.map((day) => ({ day, values: paths.map((p) => p.get(day) ?? null) }));
}
/** The latest estimate of each model: [{id, name, quarter, day, value}]. */
export const latest = (data) =>
  MODELS.map(([id, name]) => {
    const e = data.models[id]?.now[data.quarter]?.at(-1);
    return e && { id, name, quarter: data.quarter, day: e[0], value: e[1] };
  }).filter(Boolean);

/** Past quarters, oldest first: [{quarter, first: {day, value}, models: [{day, value, gap} or null]}], from the
 * first quarter any model has. `gap`: the estimate less BEA's first one, in percentage points. */
export function past(data) {
  const start = MODELS.flatMap(([m]) => Object.keys(data.models[m]?.last ?? {})).sort()[0];
  const out = [];
  for (let q = start; q < data.quarter; q = shift(q, 3)) {
    const [firstDay, first] = data.first[q] ?? [null, null];
    out.push({
      quarter: q,
      first: { day: firstDay, value: first },
      models: MODELS.map(([m]) => {
        const e = data.models[m]?.last[q];
        return e
          ? { day: e[0], value: e[1], gap: first === null ? null : Number((e[1] - first).toFixed(8)) }
          : null;
      }),
    });
  }
  return out;
}
/** Where a model's history begins, and the quarters it lacks since: {from, missing}. */
export function history(data, model) {
  const has = Object.keys(data.models[model]?.last ?? {}).sort();
  const missing = [];
  for (let q = has[0]; q < data.quarter; q = shift(q, 3)) if (!has.includes(q)) missing.push(q);
  return { from: has[0], missing };
}
/** Quarters in a row as one stretch: "Q3 2021 to Q4 2022". */
export function stretches(quarters) {
  const runs = quarters.reduce(
    (out, q) => (out.length && shift(out.at(-1).at(-1), 3) === q ? out.at(-1).push(q) : out.push([q]), out),
    [],
  );
  return runs
    .map((r) => (r.length > 1 ? `${quarterLabel(r[0])} to ${quarterLabel(r.at(-1))}` : quarterLabel(r[0])))
    .join(", ");
}

/* ---- "Download this view": without GDPNow ---- */

const SOURCE =
  "Federal Reserve Bank of New York, Staff Nowcast; U.S. Bureau of Economic Analysis, first estimates";
export const dayTable = (data, quarter) => ({
  name: `new-york-fed-nowcast-${quarterLabel(quarter).replace(" ", "-").toLowerCase()}`,
  columns: ["day", "quarter", "New York Fed, q/q ann., %", "source"],
  rows: byDay(data, quarter)
    .filter((r) => r.values[1] !== null)
    .map((r) => [r.day, quarterLabel(quarter), r.values[1], SOURCE.split(";")[0]]),
});
export const pastTable = (rows) => ({
  name: `new-york-fed-nowcast-and-first-estimates-${rows[0].quarter}-to-${rows.at(-1).quarter}`,
  columns: [
    "quarter",
    "New York Fed, last estimate, q/q ann., %",
    "day",
    "BEA, first estimate, q/q ann., %",
    "day of the release",
    "difference, pp",
    "source",
  ],
  rows: rows.map((r) => [
    quarterLabel(r.quarter),
    r.models[1]?.value ?? null,
    r.models[1]?.day ?? null,
    r.first.value,
    r.first.day,
    r.models[1]?.gap ?? null,
    SOURCE,
  ]),
});
