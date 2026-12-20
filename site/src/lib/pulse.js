// Every sentence of the Pulse section, written from the data. Comparisons use the rounded
// figures the reader sees, so the words never contradict the numbers beside them.
import { longMonth, month, rate, rounded, shift } from "./format.js";

/** {id: {name, asOf, latest: {1: .., 3: .., 6: .., 12: ..}, months: [{month, 1.., 12..}]}} */
export function readings(file) {
  return Object.fromEntries(
    file.series.map((s) => {
      const months = s.months.map(([key, m1, m3, m6, m12]) => ({ month: key, 1: m1, 3: m3, 6: m6, 12: m12 }));
      const latest = months.find((m) => m.month === s.as_of);
      return [s.id, { name: s.name, asOf: s.as_of, latest, months }];
    }),
  );
}

const direction = (item) => {
  const { 3: short, 12: year } = item.latest;
  if (short === null || year === null) return null;
  return Math.sign(rounded(short) - rounded(year));
};

const rose = (value) => (rounded(value) < 0 ? `fell ${rate(-value)}%` : `rose ${rate(value)}%`);

export function lead(data) {
  const { cpi_core: cpi, pce_core: pce } = data;
  if (cpi.latest[12] === null || pce.latest[12] === null) {
    const item = cpi.latest[12] === null ? pce : cpi;
    const other = item === cpi ? pce : cpi;
    const rest = `No 12-month rate exists for ${other.name.toLowerCase().replace(/cpi|pce/, (x) => x.toUpperCase())} in ${longMonth(other.asOf)}, because a month it needs was never published.`;
    return item.latest[12] === null ? rest : `${item.name} ${rose(item.latest[12])} in the 12 months to ${longMonth(item.asOf)}. ${rest}`;
  }
  const sameYear = cpi.asOf.slice(0, 4) === pce.asOf.slice(0, 4);
  const first = `Core CPI ${rose(cpi.latest[12])} in the 12 months to ${longMonth(cpi.asOf)}, and core PCE ${rose(pce.latest[12])} in the 12 months to ${longMonth(pce.asOf, !sameYear)}.`;
  if (cpi.latest[3] === null || pce.latest[3] === null) return first;
  const pace = { 1: "faster", 0: "no faster or slower", "-1": "slower" };
  const [a, b] = [direction(cpi), direction(pce)];
  const [x, y] = [rate(cpi.latest[3]), rate(pce.latest[3])];
  const both = x === y ? `an annualized ${x}%` : `annualized rates of ${x}% and ${y}%`;
  const second =
    a === b
      ? `Over the latest three months both ran ${a === 0 ? "at the same pace" : pace[a]}, at ${both}.`
      : `Over the latest three months core CPI ran ${pace[a]}, at an annualized ${rate(cpi.latest[3])}%, and core PCE ${pace[b]}, at ${rate(pce.latest[3])}%.`;
  return `${first} ${second}`;
}

export function paceTitle(data) {
  const [a, b] = [direction(data.cpi_core), direction(data.pce_core)];
  if (a === null || b === null) return "Core inflation over different horizons";
  if (a === b) {
    if (a === 0) return "Core inflation over three months matches its 12-month rate";
    return `Core inflation is running ${a > 0 ? "faster" : "slower"} over three months than over twelve`;
  }
  const word = { 1: "above", 0: "in line with", "-1": "below" };
  return `The three-month pace is ${word[a]} the 12-month rate for core CPI and ${word[b]} it for core PCE`.replace("in line with it", "in line");
}

export function paceSubtitle(data) {
  return `Percent change over the latest 12, 6, 3 and 1 months, annualized. CPI to ${month(data.cpi_core.asOf)}, PCE to ${month(data.pce_core.asOf)}.`;
}

const GOAL = 2;

export function historyTitle(data) {
  const { months, asOf, latest } = data.pce_core;
  if (latest[12] === null) return "Core PCE inflation and the 2% goal";
  if (rounded(latest[12]) <= GOAL) return `Core PCE inflation is ${rounded(latest[12]) === GOAL ? "at" : "below"} 2%`;
  let first = asOf;
  for (const row of [...months].reverse()) {
    if (row[12] === null || rounded(row[12]) <= GOAL) break;
    first = row.month;
  }
  return `Core PCE inflation has been above 2% since ${longMonth(first)}`;
}

/** Months inside the series with no 12-month rate, as "Oct 2025 and Oct 2026". */
export function missingYearRates(data) {
  const gaps = data.cpi_core.months.filter((m) => m[12] === null).map((m) => month(m.month));
  return gaps.length > 1 ? `${gaps.slice(0, -1).join(", ")} and ${gaps.at(-1)}` : gaps.join("");
}

export const RANGES = [
  { id: "1y", label: "1 year", from: (last) => shift(last, -12) },
  { id: "5y", label: "5 years", from: (last) => shift(last, -60) },
  { id: "2019", label: "Since 2019", from: () => "2019-01" },
  { id: "all", label: "All", from: () => "0000-01" },
];
export const DEFAULT_RANGE = "2019";
