// Text of the Pulse section. Facts only: numbers, months and names, never a judgment.
import { list, longMonth, month, rate } from "./format.js";

export const HORIZONS = [1, 3, 6, 12];

/** {id: {name, asOf, average, latest: {1, 3, 6, 12}, months: [{month, 1, 3, 6, 12}]}} */
export function readings(file) {
  return Object.fromEntries(
    file.series.map((s) => {
      const months = s.months.map(([key, m1, m3, m6, m12]) => ({ month: key, 1: m1, 3: m3, 6: m6, 12: m12 }));
      const latest = months.find((m) => m.month === s.as_of);
      return [s.id, { name: s.name, asOf: s.as_of, average: s.average, latest, months }];
    }),
  );
}

const say = (value) => (value === null ? "not available" : `${rate(value)}%`);

export function facts(data) {
  const parts = [data.cpi_core, data.pce_core].map(
    (x) => `${x.name}, ${longMonth(x.asOf)}: ${HORIZONS.map((h) => `${h}-month ${say(x.latest[h])}`).join(", ")}`,
  );
  return `${parts.join(". ")} (annualized).`;
}

export const TITLES = {
  dots: "Headline and core inflation at 1, 3, 6 and 12‑month annualized rates",
  path: "Core inflation at 3 and 12‑month annualized rates",
};

/** Months since `from` with no rate at `horizon`, as "Oct 2025 and Jan 2026". */
export function missing(item, horizon, from = "0000-01", to = "9999-12") {
  return list(item.months.filter((m) => m.month >= from && m.month <= to && m[horizon] === null).map((m) => month(m.month)));
}

/** Pulse, Figure 2 note: the core CPI months with no rate, inside the period shown only. */
export function gapNote(item, from, to) {
  const gaps = [3, 12].map((h) => [h, missing(item, h, from, to)]).filter(([, months]) => months);
  return gaps.length ? `Core CPI has no ${gaps.map(([h, m]) => `${h === 3 ? "three" : "12"}-month rate for ${m}`).join(", and no ")}, because a month it needs was never published.` : "";
}

export function rowReadout(item, years) {
  const rates = HORIZONS.map((h) => `${h === 1 ? "1 month" : `${h} months`} ${rate(item.latest[h])}`).join(", ");
  return `${item.name}: ${rates}. ${years.join("–")} average ${rate(item.average)}.`;
}
