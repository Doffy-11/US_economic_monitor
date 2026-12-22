// Text of the Pulse section. Facts only: numbers, months and names, never a judgment.
import { list, longMonth, month, rate } from "./format.js";
import { HORIZON_KEY, short, spelled } from "./labels.js";

export const HORIZONS = [1, 3, 6, 12];

/** {id: {name, asOf, average, latest: {1, 3, 6, 12}, months: [{month, 1, 3, 6, 12}], quarters}}
 * Horizon 1 is m/m (not annualized), 3 and 6 are annualized, 12 is y/y. */
export function readings(file) {
  return Object.fromEntries(
    file.series.map((s) => {
      const months = s.months.map(([key, m1, m3, m6, m12]) => ({ month: key, 1: m1, 3: m3, 6: m6, 12: m12 }));
      const latest = months.find((m) => m.month === s.as_of);
      const quarters = (s.quarters ?? []).map(([quarter, qq, yy]) => ({ quarter, month: quarterEnd(quarter), qq, yy }));
      return [s.id, { name: s.name, asOf: s.as_of, average: s.average, latest, months, quarters }];
    }),
  );
}

/** "2026Q3" to its last month, "2026-09", which places it on the time axis. */
export const quarterEnd = (q) => `${q.slice(0, 4)}-${String(Number(q[5]) * 3).padStart(2, "0")}`;
export const quarterName = (q) => `Q${q[5]} ${q.slice(0, 4)}`;

const say = (value) => (value === null ? "not available" : `${rate(value)}%`);

/** The first line of the page: labels spelled out once, for the first index, then short. */
export function facts(data) {
  const parts = [data.cpi_core, data.pce_core].map(
    (x, i) => `${x.name}, ${longMonth(x.asOf)}: ${HORIZONS.map((h) => `${(i ? short : spelled)(HORIZON_KEY[h])} ${say(x.latest[h])}`).join("; ")}`,
  );
  return `${parts.join(". ")}.`;
}

export const TITLES = {
  dots: "Headline and core inflation: 3m ann., 6m ann. and y/y",
  path: "Core inflation: 3m ann. and y/y",
  quarterly: "Core inflation by quarter: q/q ann. and y/y",
};

/** Months since `from` with no rate at `horizon`, as "Oct 2025 and Jan 2026". */
export function missing(item, horizon, from = "0000-01", to = "9999-12") {
  return list(item.months.filter((m) => m.month >= from && m.month <= to && m[horizon] === null).map((m) => month(m.month)));
}

/** Pulse Figure 2, collapsible table: [index, month, rates left empty] inside the period shown. */
export function gapRows(paths, from, to, freq = "m") {
  return paths.flatMap((p) => {
    if (freq === "q") {
      return p.quarters.filter((r) => r.month >= from && r.month <= to && (r.qq === null || r.yy === null))
        .map((r) => [p.name, quarterName(r.quarter), [r.qq === null && short("qq"), r.yy === null && short("yy")].filter(Boolean).join(", ")]);
    }
    return p.rows.filter((r) => r.month >= from && r.month <= to && (r.short === null || r.year === null))
      .map((r) => [p.name, month(r.month), [r.short === null && short("ann3"), r.year === null && short("yy")].filter(Boolean).join(", ")]);
  });
}

export function rowReadout(item, years) {
  const rates = HORIZONS.map((h) => `${short(HORIZON_KEY[h])} ${rate(item.latest[h])}`).join(", ");
  return `${item.name}: ${rates}. ${years.join("–")} average ${rate(item.average)}.`;
}
