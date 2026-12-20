// Every sentence of the Pulse section, written from the data. Comparisons use the rounded
// figures the reader sees, so the words never contradict the numbers beside them.
import { list, longMonth, month, rate, rounded, shift } from "./format.js";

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

/** 1 building, -1 fading, 0 steady, null if a rate is missing. */
export function momentum(item, wording) {
  const { 3: short, 12: year } = item.latest;
  if (short === null || year === null) return null;
  const gap = rounded(rounded(short) - rounded(year));
  return Math.abs(gap) < wording.momentum_points ? 0 : Math.sign(gap);
}

const WORD = { 1: "building", 0: "steady", "-1": "fading" };
const COMPARED = { 1: "faster over the past three months than over the past year", 0: "at much the same pace over the past three months as over the past year", "-1": "more slowly over the past three months than over the past year" };

export function lead(data, file) {
  const [cpi, pce] = [data.cpi_core, data.pce_core];
  const [a, b] = [momentum(cpi, file.wording), momentum(pce, file.wording)];
  if (a === null || b === null) {
    const [known, other, sign] = a === null ? [pce, cpi, b] : [cpi, pce, a];
    if (sign === null) return "Core momentum cannot be read this month, because a month it needs was never published.";
    return `${known.name} momentum is ${WORD[sign]}. ${other.name} cannot be judged for ${longMonth(other.asOf)}, because a month it needs was never published.`;
  }
  if (a !== b) {
    return `Core momentum is ${WORD[a]} in CPI but ${WORD[b]} in PCE. Core CPI has risen ${COMPARED[a]}; core PCE has risen ${COMPARED[b]}.`;
  }
  const parts = [`Core momentum is ${WORD[a]}. In both CPI and PCE, prices excluding food and energy have risen ${COMPARED[a]}.`];
  if (a !== 0) {
    // Is the turn recent? The six-month pace still on the other side of the 12-month rate.
    const recent = [cpi, pce].every((x) => x.latest[6] !== null && Math.sign(rounded(x.latest[6]) - rounded(x.latest[12])) === -a);
    if (recent) parts.push(`The ${a > 0 ? "pickup" : "slowdown"} is recent: six-month rates are still ${a > 0 ? "below" : "above"} 12-month rates.`);
    const turned = [cpi, pce].filter((x) => x.latest[1] !== null && Math.sign(rounded(x.latest[1]) - rounded(x.latest[3])) === -a);
    if (turned.length === 1) parts.push(`The latest month was ${a > 0 ? "softer" : "firmer"} for ${turned[0].name.replace("Core", "core")}.`);
    if (turned.length === 2) parts.push(`The latest month was ${a > 0 ? "softer" : "firmer"} for both.`);
  }
  return parts.join(" ");
}

const HORIZONS = [1, 3, 6, 12];

export function dotsTitle(data, file) {
  const years = file.reference_years.join("\u2060–\u2060"); // keep the years on one line
  const above = (x) => HORIZONS.filter((h) => x.latest[h] !== null && rounded(x.latest[h]) > rounded(x.average)).length;
  const known = (x) => HORIZONS.filter((h) => x.latest[h] !== null).length;
  const core = [data.cpi_core, data.pce_core];
  if (core.every((x) => above(x) === known(x))) return `Core inflation is above its ${years} average at every horizon`;
  if (core.every((x) => above(x) === 0)) return `Core inflation is at or below its ${years} average at every horizon`;
  return `Core inflation is above its ${years} average at ${above(core[0])} of ${known(core[0])} horizons in CPI and ${above(core[1])} of ${known(core[1])} in PCE`;
}

/** How long since the three-month pace was last this fast (or this slow). */
export function pathTitle(data, file) {
  const runs = [data.cpi_core, data.pce_core].map((x) => {
    const now = x.latest[3];
    if (now === null) return null;
    const past = x.months.filter((m) => m.month < x.asOf && m[3] !== null).reverse();
    const faster = past.find((m) => rounded(m[3]) >= rounded(now));
    return { name: x.name, since: faster?.month, gap: faster ? monthsBetween(faster.month, x.asOf) : past.length };
  });
  const long = runs.filter((r) => r && r.since && r.gap >= 6).sort((a, b) => b.gap - a.gap)[0];
  if (long) return `${long.name}’s three-month pace is the fastest since ${longMonth(long.since)}`;
  const sign = momentum(data.pce_core, file.wording);
  return sign === null ? "Core inflation over three and 12 months" : `Core PCE’s three-month pace is ${{ 1: "above", 0: "close to", "-1": "below" }[sign]} its 12-month rate`;
}

const monthsBetween = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));

/** Months since `from` with no rate at `horizon`, as "Oct 2025 and Jan 2026". */
export function missing(item, horizon, from = "0000-01") {
  return list(item.months.filter((m) => m.month >= from && m[horizon] === null).map((m) => month(m.month)));
}

export function rowReadout(item, years) {
  const rates = HORIZONS.map((h) => `${h === 1 ? "1 month" : `${h} months`} ${rate(item.latest[h])}`).join(", ");
  return `${item.name}: ${rates}. ${years.join("–")} average ${rate(item.average)}.`;
}

export const RANGES = [
  { id: "1y", label: "1 year", from: (last) => shift(last, -12) },
  { id: "5y", label: "5 years", from: (last) => shift(last, -60) },
  { id: "2019", label: "Since 2019", from: () => "2019-01" },
  { id: "all", label: "All", from: () => "0000-01" },
];
export const DEFAULT_RANGE = "5y";
