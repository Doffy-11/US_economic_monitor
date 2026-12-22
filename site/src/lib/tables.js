// What each figure shows, as a table, for "Download this view". Pure functions of the same data
// and settings the chart is drawn from, tested against the pipeline's files.
import { componentRows, label, totalRow } from "./moved.js";
import { rows as breadthRows } from "./breadth.js";
import { within } from "./ranges.js";

const slug = (...parts) => parts.filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function pulseHorizons(measures, years) {
  return {
    name: "pulse-horizons",
    columns: ["measure", "latest month", "m/m", "3m ann.", "6m ann.", "y/y", `average ${years.join("-")}, yearly rate`],
    rows: measures.map((m) => [m.name, m.asOf, m.rates[1], m.rates[3], m.rates[6], m.rates[12], m.average]),
  };
}

export function pulseRates(paths, span, freq = "m") {
  if (freq === "q") {
    const quarters = [...new Set(paths.flatMap((p) => p.quarters.filter((r) => within(span)(r.month)).map((r) => r.quarter)))].sort();
    const index = paths.map((p) => Object.fromEntries(p.quarters.map((r) => [r.quarter, r])));
    return {
      name: slug("pulse-core-rates-quarterly", span.id),
      columns: ["quarter", ...paths.flatMap((p) => [`${p.id} q/q ann.`, `${p.id} y/y`])],
      rows: quarters.map((q) => [q, ...index.flatMap((x) => [x[q]?.qq ?? null, x[q]?.yy ?? null])]),
    };
  }
  const months = [...new Set(paths.flatMap((p) => p.rows.map((r) => r.month)))].filter(within(span)).sort();
  const index = paths.map((p) => Object.fromEntries(p.rows.map((r) => [r.month, r])));
  return {
    name: slug("pulse-core-rates", span.id),
    columns: ["month", ...paths.flatMap((p) => [`${p.id} 3m ann.`, `${p.id} y/y`])],
    rows: months.map((m) => [m, ...index.flatMap((x) => [x[m]?.short ?? null, x[m]?.year ?? null])]),
  };
}

const movedColumns = ["item", "group", "contribution to m/m, pp", "average of prior 12 months, pp", "difference, pp", "lowest of prior 12 months, pp", "highest of prior 12 months, pp", "months averaged", "marked"];
const movedRow = (r) => [r.full_name ?? r.name, r.tag ?? "", r.now, r.usual, r.gap, r.low ?? null, r.high ?? null, r.months ?? null, r.marked ? 1 : 0];

export function movedGroups(m) {
  return { name: slug("moved-groups", label(m), m.as_of), columns: movedColumns, rows: [totalRow(m), ...m.groups].map(movedRow) };
}

export function movedComponents(m, all) {
  return { name: slug("moved-components", label(m), m.as_of, all && "all"), columns: movedColumns, rows: componentRows(m, all).map(movedRow) };
}

/** Exactly what the threshold view shows: spending or counted shares, or contributions. */
export function breadthAbove(m, thresholds, span, extra = null, s = { weight: "spending", show: "share" }, more = null) {
  const rows = breadthRows(m, thresholds, more).filter((r) => within(span)(r.month));
  const equal = s.weight === "equal";
  const contribution = s.show === "contribution";
  const head = (t) => (contribution ? `contribution of categories with y/y above ${t}%, pp${equal ? " (counted equally)" : ""}` : `share of ${equal ? "categories" : "spending"} y/y above ${t}%`);
  const columns = ["month", ...thresholds.map(head)];
  if (extra) columns.push(head(extra.threshold));
  const pickRow = (r) => (contribution ? (equal ? r.contribCount : r.contrib) : equal ? r.counts : r.shares) ?? thresholds.map(() => null);
  return {
    name: slug(contribution ? "breadth-contribution" : "breadth-above", m.family, m.scope, equal && "counted", span.id, extra && `custom-${extra.threshold}`),
    columns,
    rows: rows.map((r) => [r.month, ...pickRow(r), ...(extra ? [extra.values[r.month] ?? null] : [])]),
  };
}

export function breadthFaster(m, thresholds, span) {
  return {
    name: slug("breadth-3m-above-12m", m.family, m.scope, span.id),
    columns: ["month", "share of spending 3m ann. above y/y", "share of categories 3m ann. above y/y"],
    rows: breadthRows(m, thresholds).filter((r) => within(span)(r.month)).map((r) => [r.month, r.above, r.count]),
  };
}

export function pathLeaving(measures) {
  return {
    name: "path-changes-leaving-window",
    columns: ["index", "month it leaves", "month of change", "m/m"],
    rows: Object.entries(measures).flatMap(([id, m]) => m.leaving.map(([key, source, value]) => [id, key, source, value])),
  };
}

/** `extra` holds the reader's pace, target and the recomputed lines, when set. */
export function pathScenarios(measures, extra = {}) {
  const tag = extra.pace !== undefined ? `pace-${extra.pace.toFixed(2)}` : "";
  return {
    name: slug("path-scenarios", Object.keys(measures).length === 1 && Object.keys(measures)[0], tag, extra.target !== undefined && `target-${extra.target}`),
    columns: ["index", "month", "kind", "y/y"],
    rows: Object.entries(measures).flatMap(([id, m]) => [
      ...m.history.map(([month, v]) => [id, month, "published", v]),
      ...Object.entries(extra.lines?.[id] ?? m.scenarios).flatMap(([kind, rows]) => rows.map(([month, v]) => [id, month, `scenario_${kind}`, v])),
    ]),
  };
}

export function pathNeeded(measures, extra = {}) {
  return {
    name: slug("path-pace-needed", extra.target !== undefined && `target-${extra.target}`),
    columns: ["index", "months ahead", "target month", "m/m pace", "m/m pace annualized"],
    rows: Object.entries(measures).flatMap(([id, m]) => (extra.required?.[id] ?? m.required).map(([t, h, monthly, yearly]) => [id, h, t, monthly, yearly])),
  };
}

