// Real consumer spending by category, at build time (data/processed/activity/spending_*.json, written by
// pipeline/export/activity.py): what What moved in consumer spending, its overview list and Build a chart need.
import { readJson } from "./data.js";

let cache = null;
const files = () =>
  (cache ??= {
    moved: readJson("activity/spending_moved.json"),
    history: readJson("activity/spending_history.json"),
    breadth: readJson("activity/production_breadth.json"),
  });
export const spendingHistory = () => files().history;
export const productionBreadth = () => files().breadth;

/** Categories that are measures of the Compare table too, by BEA's series code. */
const SAME = { DRCARA: "pce_recreation_services", DNPIRA: "pce_nonprofit_institutions" };
export const chartId = (r) => SAME[r.series] ?? `spending-${r.series.toLowerCase()}`;
export const isMeasure = (r) => r.series in SAME;

/** The months of the page, in the shape What moved reads: every row's numbers, then its own m/m in real spending and in prices. */
export const movedHistory = () => ({
  measures: { spending: { items: files().moved.items, months: files().moved.months } },
});
/** The latest month, and what the page says of the gap. */
export function movedFile() {
  const { moved } = files();
  const month = moved.months[moved.as_of];
  const plain = ([now, usual, gap, low, high, months, marked, real, price]) => ({
    now,
    usual,
    gap,
    low,
    high,
    months,
    marked: Boolean(marked),
    real,
    price,
  });
  const rows = (list) =>
    list.map(([i, ...cells]) => ({
      name: moved.items[i].name,
      ...(moved.items[i].kind === "component" ? { full_name: moved.items[i].full_name } : {}),
      tag: moved.items[i].tag,
      ...plain(cells),
    }));
  return {
    few_months: moved.few_months,
    marker: moved.marker_points,
    largest_gap: moved.largest_gap,
    measures: {
      spending: {
        family: "spending",
        measure: "spending",
        as_of: moved.as_of,
        total: plain(month.total),
        other: plain(month.other),
        groups: rows(month.groups),
        components: rows(month.components),
      },
    },
  };
}
/** The categories that added the most and those that took away the most in the latest month, for the Overview. */
export function topMoved(most = 5) {
  const { components, total, as_of } = movedFile().measures.spending;
  const sorted = [...components].sort((a, b) => b.now - a.now);
  return {
    as_of,
    total: total.now,
    up: sorted.filter((r) => r.now > 0).slice(0, most),
    down: sorted
      .filter((r) => r.now < 0)
      .slice(-most)
      .reverse(),
  };
}
export const movedIds = () => ({
  spending: Object.fromEntries(files().history.rows.map((r) => [r.full_name, chartId(r)])),
});
