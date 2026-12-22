// Inflation rates page: what the chart shows for the settings, and the plain sentences under it.
// Pure functions of rates.json and the settings, so tests can check them against the pipeline.
import { month, rate } from "./format.js";
import { quarterName } from "./pulse.js";
import { within } from "./ranges.js";

export const SETTINGS = {
  index: { name: "pulse-index", values: ["pce", "cpi"], fallback: "pce" },
  measure: { name: "pulse-measure", values: ["core", "headline"], fallback: "core" },
  freq: { name: "pulse-freq", values: ["m", "q"], fallback: "m" },
  rate: { name: "pulse-rate", values: ["3m", "6m", "mm"], fallback: "3m" },
};

const INDEX = { cpi: "CPI", pce: "PCE" };
const AGENCY = { cpi: "BLS", pce: "BEA" };
export const RATE = { "3m": { horizon: 3, label: "3m ann." }, "6m": { horizon: 6, label: "6m ann." }, mm: { horizon: 1, label: "m/m" } };
export const seriesId = (s) => `${s.index}_${s.measure}`;
export const seriesName = (s) => `${s.measure === "core" ? "Core" : "Headline"} ${INDEX[s.index]}`;

/** Rows the chart draws: {key, month, quarter?, main, year}; `main` is the selected rate. */
export function rows(data, s) {
  const item = data[seriesId(s)];
  if (s.freq === "q") return item.quarters.map((q) => ({ key: q.quarter, month: q.month, quarter: q.quarter, main: q.qq, year: q.yy }));
  const h = RATE[s.rate].horizon;
  return item.months.map((m) => ({ key: m.month, month: m.month, main: m[h], year: m[12] }));
}

export const mainLabel = (s) => (s.freq === "q" ? "q/q ann." : RATE[s.rate].label);
/** m/m is drawn alone, as bars: it is not annualized, so it never shares a scale with y/y. */
export const alone = (s) => s.freq === "m" && s.rate === "mm";

export function title(s) {
  if (s.freq === "q") return `${seriesName(s)} by quarter: q/q ann. and y/y`;
  return alone(s) ? `${seriesName(s)}: m/m` : `${seriesName(s)}: ${RATE[s.rate].label} and y/y`;
}

export function subtitle(s, span) {
  const freq = s.freq === "q" ? "quarterly; each quarter is placed at its last month" : "monthly";
  return `Percent, ${freq}, ${month(span.from)} to ${month(span.to)}.`;
}

/** "rose 2.9%", "fell at a 0.4% annual pace", "was unchanged". */
const moved = (v, annual = false, digits = 1) => {
  if (v === null) return null;
  if (Number(rate(v, digits).replace("−", "")) === 0) return annual ? "was unchanged at an annual pace" : "was unchanged";
  const verb = v > 0 ? "rose" : "fell";
  return annual ? `${verb} at a ${rate(Math.abs(v), digits)}% annual pace` : `${verb} ${rate(Math.abs(v), digits)}%`;
};
/** One descriptive line on how to read the chart. */
export function howto(s, goal) {
  if (alone(s)) return `Each bar is one month’s change. Bars above the gray line are larger than the monthly change that adds up to ${goal}% over a year.`;
  const span = s.freq === "q" ? "the latest quarter" : `the latest ${RATE[s.rate].horizon} months`;
  return `Where the dashed ${mainLabel(s)} line is above the solid y/y line, prices rose faster over ${span} than over the past year. The gray line is ${goal}%.`;
}

/** How the numbers are built, for the settings: two or three sentences. */
export function note(s, goal) {
  const scope = s.measure === "core" ? "Core excludes food and energy." : "Headline includes all items.";
  const yy = s.index === "cpi" ? "y/y uses the index not seasonally adjusted, as BLS publishes it" : "y/y uses the seasonally adjusted index";
  if (s.freq === "q") return `Each quarter is the average of its three monthly indexes and is shown only when all three are published; q/q ann. compounds the change from the previous quarter to a yearly rate, and ${yy}. ${scope}`;
  if (alone(s)) return `m/m is the change in the seasonally adjusted index from the previous month, not annualized. The gray line is the monthly change equal to ${goal}% a year, (1 + ${goal}/100)^(1/12) − 1. ${scope}`;
  return `${RATE[s.rate].label} compounds the change in the seasonally adjusted index over ${RATE[s.rate].horizon} months to a yearly rate; ${yy}. A rate that needs a month never published is left empty, not filled. ${scope}`;
}

export const source = (s) => (s.index === "cpi" ? "U.S. Bureau of Labor Statistics" : "U.S. Bureau of Economic Analysis");
export const agency = (s) => AGENCY[s.index];

/** Periods in the span with a value left empty: [period, labels]. */
export function gaps(data, s, span) {
  return rows(data, s).filter((r) => within(span)(r.month) && (r.main === null || (!alone(s) && r.year === null)))
    .map((r) => [s.freq === "q" ? quarterName(r.quarter) : month(r.month), [r.main === null && mainLabel(s), !alone(s) && r.year === null && "y/y"].filter(Boolean).join(", ")]);
}

/** "Download this view": exactly the series, rates and periods shown. */
export function table(data, s, span) {
  const shown = rows(data, s).filter((r) => within(span)(r.month));
  const slug = [seriesId(s), s.freq === "q" ? "quarterly" : RATE[s.rate].label.replace(/[^a-z0-9]+/gi, ""), span.id].join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    name: `inflation-rates-${slug}`,
    columns: [s.freq === "q" ? "quarter" : "month", `${seriesId(s)} ${mainLabel(s)}`, ...(alone(s) ? [] : [`${seriesId(s)} y/y`])],
    rows: shown.map((r) => [r.key, r.main, ...(alone(s) ? [] : [r.year])]),
  };
}
