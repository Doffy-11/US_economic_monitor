// The overview: one compact table of the latest rates, facts only. No verdicts.
import { readings } from "./pulse.js";
import { HORIZON_KEY } from "./labels.js";

export const ROWS = ["cpi_headline", "cpi_core", "pce_headline", "pce_core"];
export const HORIZONS = [1, 3, 6, 12];
export const columns = () => HORIZONS.map((h) => HORIZON_KEY[h]);

/** [{id, name, asOf, values: [m/m, 3m ann., 6m ann., y/y]}], in the pipeline's numbers. */
export function rows(file) {
  const data = readings(file);
  return ROWS.map((id) => ({
    id,
    name: data[id].name,
    asOf: data[id].asOf,
    values: HORIZONS.map((h) => data[id].latest[h]),
  }));
}

/** The largest contributions to headline PCE m/m this month: [{name, now}], largest first by size. */
export function topMoved(contributions, key = "pce_headline", most = 5) {
  const m = contributions.measures[key];
  return {
    as_of: m.as_of,
    total: m.total.now,
    items: [...m.components]
      .sort((a, b) => Math.abs(b.now) - Math.abs(a.now))
      .slice(0, most)
      .map((c) => ({ name: c.name, now: c.now })),
  };
}

/** y/y of headline and core PCE over the last `years` years: [{month, headline, core}]. */
export function pceYears(file, years = 5) {
  const data = readings(file);
  const [h, c] = [data.pce_headline, data.pce_core];
  const last = h.asOf;
  const first = `${Number(last.slice(0, 4)) - years}-${last.slice(5, 7)}`;
  const core = new Map(c.months.map((m) => [m.month, m[12]]));
  return h.months
    .filter((m) => m.month > first && m.month <= last && m[12] !== null)
    .map((m) => ({ month: m.month, headline: m[12], core: core.get(m.month) ?? null }));
}
