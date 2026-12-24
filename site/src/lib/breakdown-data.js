// PCE and CPI by category, at build time: what the page needs of one index, in one shape for PCE and CPI. The
// monthly history is not in it: it loads when a reader asks for a past month or a category.
import { readJson } from "./data.js";
import { INDEXES, RATES, atMonth } from "./breakdown-view.js";

export function payload(index) {
  const file = readJson(`${index}_breakdown.json`);
  const history = readJson(`${index}_breakdown_history.json`);
  const release = readJson("release.json");
  // every month from the first m/m of the total, a month never published included
  const first = history.rows[INDEXES[index].root].mm.findIndex((v) => v !== null);
  const all = history.months.slice(first);
  // the months in which the total has no contribution, at each rate: gray in the menus of Change
  const top = file.rows.filter((r) => r.id === INDEXES[index].root);
  const totals = all.map((m) => [m, atMonth(top, history, m)[0].contribution]);
  const without = Object.fromEntries(
    Object.keys(RATES).map((k) => [k, totals.filter(([, c]) => c[k] === null).map(([m]) => m)]),
  );
  return {
    index,
    without,
    as_of: file.as_of,
    months: file.months,
    all_months: all,
    goal: file.goal,
    reference: file.reference,
    shades: file.shades,
    tables: file.tables,
    release: release.released[index],
    unpublished: release.unpublished[index],
    alias: readJson("chart_series.json").alias,
    rows: file.rows.map(({ recent, ...row }) => row),
  };
}
