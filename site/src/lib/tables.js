// What each figure shows, as a table, for "Download this view". Pure functions of the same data
// and settings the chart is drawn from, tested against the pipeline's files.
import { componentRows, label, totalRow } from "./moved.js";
import { rows as breadthRows } from "./breadth.js";
import { within } from "./ranges.js";

const slug = (...parts) => parts.filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function pulseHorizons(measures, years) {
  return {
    name: "pulse-horizons",
    columns: ["measure", "latest_month", "annualized_1m", "annualized_3m", "annualized_6m", "change_12m", `average_${years.join("_")}`],
    rows: measures.map((m) => [m.name, m.asOf, m.rates[1], m.rates[3], m.rates[6], m.rates[12], m.average]),
  };
}

export function pulseRates(paths, span) {
  const months = [...new Set(paths.flatMap((p) => p.rows.map((r) => r.month)))].filter(within(span)).sort();
  const index = paths.map((p) => Object.fromEntries(p.rows.map((r) => [r.month, r])));
  return {
    name: slug("pulse-core-rates", span.id),
    columns: ["month", ...paths.flatMap((p) => [`${p.id}_annualized_3m`, `${p.id}_change_12m`])],
    rows: months.map((m) => [m, ...index.flatMap((x) => [x[m]?.short ?? null, x[m]?.year ?? null])]),
  };
}

const movedColumns = ["item", "group", "this_month", "average_prior_12", "difference", "lowest_prior_12", "highest_prior_12", "months_averaged", "marked"];
const movedRow = (r) => [r.full_name ?? r.name, r.tag ?? "", r.now, r.usual, r.gap, r.low ?? null, r.high ?? null, r.months ?? null, r.marked ? 1 : 0];

export function movedGroups(m) {
  return { name: slug("moved-groups", label(m), m.as_of), columns: movedColumns, rows: [totalRow(m), ...m.groups].map(movedRow) };
}

export function movedComponents(m, all) {
  return { name: slug("moved-components", label(m), m.as_of, all && "all"), columns: movedColumns, rows: componentRows(m, all).map(movedRow) };
}

export function breadthAbove(m, thresholds, span, extra = null) {
  const rows = breadthRows(m, thresholds).filter((r) => within(span)(r.month));
  const columns = ["month", ...thresholds.map((t) => `share_above_${t}`)];
  if (extra) columns.push(`share_above_${extra.threshold}`);
  return {
    name: slug("breadth-above", m.family, m.scope, span.id, extra && `custom-${extra.threshold}`),
    columns,
    rows: rows.map((r) => [r.month, ...r.shares, ...(extra ? [extra.values[r.month] ?? null] : [])]),
  };
}

export function breadthFaster(m, thresholds, span) {
  return {
    name: slug("breadth-3m-above-12m", m.family, m.scope, span.id),
    columns: ["month", "share_of_spending", "share_of_categories"],
    rows: breadthRows(m, thresholds).filter((r) => within(span)(r.month)).map((r) => [r.month, r.above, r.count]),
  };
}

export function pathLeaving(measures) {
  return {
    name: "path-changes-leaving-window",
    columns: ["index", "month_it_leaves", "month_of_change", "monthly_change"],
    rows: Object.entries(measures).flatMap(([id, m]) => m.leaving.map(([key, source, value]) => [id, key, source, value])),
  };
}

/** `extra` holds the reader's pace, target and the recomputed lines, when set. */
export function pathScenarios(measures, extra = {}) {
  const tag = extra.pace !== undefined ? `pace-${extra.pace.toFixed(2)}` : "";
  return {
    name: slug("path-scenarios", tag, extra.target !== undefined && `target-${extra.target}`),
    columns: ["index", "month", "kind", "change_12m"],
    rows: Object.entries(measures).flatMap(([id, m]) => [
      ...m.history.map(([month, v]) => [id, month, "published", v]),
      ...Object.entries(extra.lines?.[id] ?? m.scenarios).flatMap(([kind, rows]) => rows.map(([month, v]) => [id, month, `scenario_${kind}`, v])),
    ]),
  };
}

export function pathNeeded(measures, extra = {}) {
  return {
    name: slug("path-pace-needed", extra.target !== undefined && `target-${extra.target}`),
    columns: ["index", "months_ahead", "target_month", "monthly_pace", "annualized_pace"],
    rows: Object.entries(measures).flatMap(([id, m]) => (extra.required?.[id] ?? m.required).map(([t, h, monthly, yearly]) => [id, h, t, monthly, yearly])),
  };
}

export function gauges(series, ids, span, group) {
  const months = [...new Set(ids.flatMap((id) => series[id].months.map(([m]) => m)))].filter(within(span)).sort();
  const index = ids.map((id) => Object.fromEntries(series[id].months.map(([m, short, year]) => [m, [short, year]])));
  return {
    name: slug("gauges", group, span.id),
    columns: ["month", ...ids.flatMap((id) => [`${id}_annualized_3m`, `${id}_change_12m`])],
    rows: months.map((m) => [m, ...index.flatMap((x) => x[m] ?? [null, null])]),
  };
}
