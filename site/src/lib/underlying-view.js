// Underlying inflation page: one series at a time. Pure functions of gauges.json and the settings.
import { month, rate } from "./format.js";
import { GROUPS, averaged, notes } from "./gauges.js";
import { RATE, monthlyReading } from "./rates-view.js";
import { within } from "./ranges.js";

export const SERIES = ["median", "trimmed_mean", "core_goods", "shelter", "services_ex_shelter"];
export const SERIES_LABEL = { median: "Median", trimmed_mean: "Trimmed mean", core_goods: "Core goods", shelter: "Shelter", services_ex_shelter: "Services excluding shelter" };
export const SETTINGS = {
  series: { name: "gauges-series", values: SERIES, fallback: "median" },
  index: { name: "gauges-index", values: ["cpi", "pce"], fallback: "cpi" },
  rate: { name: "gauges-rate", values: ["3m", "6m", "mm"], fallback: "3m" },
};
const INDEX = { cpi: "CPI", pce: "PCE" };
export const id = (s) => `${s.index}_${s.series}`;

/** "median CPI", "trimmed-mean PCE", "CPI core goods", "PCE shelter (housing)". */
export function seriesName(s) {
  if (s.series === "median") return `median ${INDEX[s.index]}`;
  if (s.series === "trimmed_mean") return `trimmed-mean ${INDEX[s.index]}`;
  const part = SERIES_LABEL[s.series].toLowerCase();
  return `${INDEX[s.index]} ${part}${s.series === "shelter" && s.index === "pce" ? " (housing)" : ""}`;
}
const capital = (t) => t[0].toUpperCase() + t.slice(1);

/** {month, 1, 3, 6, 12} rows from gauges.json's [month, m/m, 3m ann., 6m ann., y/y]. */
export const months = (file, s) => file.series[id(s)].months.map(([m, a, b, c, d]) => ({ month: m, 1: a, 3: b, 6: c, 12: d }));
export const alone = (s) => s.rate === "mm";
export const mainLabel = (s) => RATE[s.rate].label;
export const rows = (file, s) => months(file, s).map((r) => ({ month: r.month, main: r[RATE[s.rate].horizon], year: r[12] }));

export const title = (s) => (alone(s) ? `${capital(seriesName(s))}: m/m` : `${capital(seriesName(s))}: ${mainLabel(s)} and y/y`);
export const subtitle = (s, span) => `Percent, monthly, ${month(span.from)} to ${month(span.to)}.`;
export const reading = (file, s, span) => monthlyReading({ months: months(file, s) }, seriesName(s), span);

export function howto(s, goal) {
  if (alone(s)) return `Each bar is one month’s change. Bars above the gray line are larger than the monthly change that adds up to ${goal}% over a year.`;
  return `Where the dashed ${mainLabel(s)} line is above the solid y/y line, this measure rose faster over the latest ${RATE[s.rate].horizon} months than over the past year. The gray line is ${goal}%.`;
}

export function note(file, s) {
  return GROUPS.trimmed.parts.includes(s.series) ? notes(file, "trimmed") : notes(file, "splits");
}
export const source = (s) => (s.index === "cpi" ? "U.S. Bureau of Labor Statistics" : "U.S. Bureau of Economic Analysis");
export const ours = (file, s) => file.series[id(s)].ours;
export const filled = (file, s) => (GROUPS.trimmed.parts.includes(s.series) && s.index === "cpi" ? averaged(file) : []);

export function gaps(file, s, span) {
  return rows(file, s).filter((r) => within(span)(r.month) && (r.main === null || (!alone(s) && r.year === null)))
    .map((r) => [month(r.month), [r.main === null && mainLabel(s), !alone(s) && r.year === null && "y/y"].filter(Boolean).join(", ")]);
}

export function table(file, s, span) {
  const shown = rows(file, s).filter((r) => within(span)(r.month));
  return {
    name: `underlying-${id(s)}-${mainLabel(s)}-${span.id}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
    columns: ["month", `${id(s)} ${mainLabel(s)}`, ...(alone(s) ? [] : [`${id(s)} y/y`])],
    rows: shown.map((r) => [r.month, r.main, ...(alone(s) ? [] : [r.year])]),
  };
}

/** Snapshot under the chart: every series, latest month, y/y and 3m ann., CPI then PCE. */
export function snapshot(file) {
  return SERIES.map((series) => [SERIES_LABEL[series], ...["cpi", "pce"].flatMap((index) => {
    const s = file.series[`${index}_${series}`];
    const last = s.months.findLast(([m]) => m === s.as_of);
    return [rate(last[4]), rate(last[2]), month(s.as_of)];
  })]);
}
