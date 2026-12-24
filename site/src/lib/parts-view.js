// Contributions over time, on the PCE and the CPI page: headline inflation in four parts, or core inflation
// in three, which are ours (core_parts.json); on PCE also two splits of the San Francisco Fed, as published.
// Pure functions of the data and the settings.
import { month, rate, signed } from "./format.js";
import { short } from "./labels.js";
import { monthly } from "./bank-series.js";

export const SPLITS = {
  headline: "Food and energy, core goods, housing, other core services",
  goods: "Core goods, housing, other core services",
  supply: "Supply and demand",
  cyclical: "Cyclical and acyclical",
};
/** The splits of each index: the Bank's are of PCE only. */
export const SPLITS_OF = { pce: Object.keys(SPLITS), cpi: ["headline", "goods"] };
/** Ours, from core_parts.json. */
export const ours = (s) => s.split === "headline" || s.split === "goods";
export const INDEXES = { pce: "PCE", cpi: "CPI" };
export const SCOPES = { core: "Core", headline: "Headline" };
export const RATES = { yy: short("yy"), "3m": short("ann3") };
export const SHOWS = { contribution: "Contributions", rate: "Component inflation rates" };
export const DEFAULTS = { split: "headline", index: "pce", scope: "core", what: "contribution", rate: "yy" };
/** The settings each split has. The others stay at their defaults. The index is the page's. */
export const HAS = { headline: ["rate"], goods: ["what", "rate"], supply: ["scope"], cyclical: ["what"] };
/** Settings that a split has no use for go back to their defaults. */
export const settle = (s) => ({
  ...s,
  ...Object.fromEntries(
    Object.keys(DEFAULTS)
      .filter((k) => !["split", "index"].includes(k) && !HAS[s.split].includes(k))
      .map((k) => [k, DEFAULTS[k]]),
  ),
});

/**
 * The settings an address asks for on the page of an index. Inflation by supply and demand had its own names
 * (supply-scope, supply-range) and opened on headline PCE: its links open the same view here.
 * `get(name)` gives a setting or null. Returns the settings and the period (null: none given).
 */
export function fromAddress(get, index = DEFAULTS.index) {
  const old = get("supply-scope") !== null || get("supply-range") !== null;
  const split = get("parts-split");
  const pick = (name, allowed, fallback) => (Object.hasOwn(allowed, get(name) ?? "") ? get(name) : fallback);
  return {
    state: settle({
      split: SPLITS_OF[index].includes(split) ? split : old && index === "pce" ? "supply" : DEFAULTS.split,
      index,
      scope: pick("parts-scope", SCOPES, old ? pick("supply-scope", SCOPES, "headline") : DEFAULTS.scope),
      what: pick("parts-what", SHOWS, DEFAULTS.what),
      rate: pick("parts-rate", RATES, DEFAULTS.rate),
    }),
    range: get("parts-range") ?? get("supply-range"),
  };
}

/** The parts by index: CPI's housing is the published shelter index. */
const HEADLINE = {
  pce: ["Food and energy", "Core goods", "Housing", "Other core services"],
  cpi: ["Food and energy", "Core goods", "Shelter", "Other core services"],
};
const GOODS = {
  pce: ["Core goods", "Housing", "Core services excluding housing"],
  cpi: ["Core goods", "Shelter", "Core services excluding shelter"],
};
const GOODS_SHORT = {
  pce: ["Goods", "Housing", "Other services"],
  cpi: ["Goods", "Shelter", "Other services"],
};
/** Each part keeps its color in both of our splits: the numbers of tokens.css's --part colors, less one. */
export const colors = (s) => (s.split === "headline" ? [3, 0, 1, 2] : [0, 1, 2]);
export const names = (s) =>
  s.split === "headline"
    ? HEADLINE[s.index]
    : s.split === "goods"
      ? GOODS[s.index]
      : s.split === "supply"
        ? ["Supply-driven", "Demand-driven", "Ambiguous"]
        : ["Cyclical", "Acyclical"];
export const shortNames = (s) => (s.split === "goods" ? GOODS_SHORT[s.index] : names(s));
/** The published rate that is split: "Core PCE". */
const scopeOf = (s) => (s.split === "headline" ? "headline" : s.scope);
export const whole = (s) => `${SCOPES[scopeOf(s)]} ${INDEXES[s.index]}`;
/** "core" or "headline". */
export const scopeWord = (s) => SCOPES[scopeOf(s)].toLowerCase();
export const inText = (s) => whole(s).replace(/^[CH]/, (c) => c.toLowerCase());

/** The San Francisco Fed's series behind a view, and all of them. */
export const bankIds = (s) =>
  s.split === "supply"
    ? ["supply", "demand", "ambiguous"].map((k) => `sf_${k}_${s.scope}`)
    : ["sf_cyclical", "sf_acyclical"].map((id) => (s.what === "rate" ? id : `${id}_contribution`));
export const BANK_VIEWS = [
  { split: "supply", scope: "headline" },
  { split: "supply", scope: "core" },
  { split: "cyclical", scope: "core", what: "contribution" },
  { split: "cyclical", scope: "core", what: "rate" },
].map((s) => ({ ...DEFAULTS, ...s }));
export const BANK_IDS = [...new Set(BANK_VIEWS.flatMap(bankIds))];

/** The same view in Build a chart: the parts, with the whole where the chart is in percent. */
const BUILDER = {
  pce: ["core", "core_goods", "housing", "services_ex_housing"],
  cpi: ["cpi_core", "cpi_core_goods", "cpi_shelter", "cpi_services_ex_shelter"],
};
export const PART_IDS = ["food_energy", "goods", "housing", "services"];
export const builder = (s) =>
  s.split === "headline"
    ? PART_IDS.map((p) => [`${s.index}_part_${p}`, s.rate])
    : s.split === "goods"
      ? BUILDER[s.index].map((id) => [id, s.rate])
      : s.split === "cyclical" && s.what === "rate"
        ? [["core", "yy"], ...bankIds(s).map((id) => [id, "yy"])]
        : bankIds(s).map((id) => [id, "val"]);

export const SOURCE = {
  pce: "U.S. Bureau of Economic Analysis; author’s calculations",
  cpi: "U.S. Bureau of Labor Statistics; author’s calculations",
};

/** [{month, whole, values, gap}], oldest first. `file`: core_parts.json's `series` and `headline`, or the Bank's
 * series with BEA's published rates ({months, rows, totals}). Gap: the sum less the published rate. */
export function rows(file, s) {
  if (s.split === "headline")
    return file.headline[s.index][s.rate].map(([m, all, a, b, c, d, gap]) => ({
      month: m,
      whole: all,
      values: [a, b, c, d],
      gap,
    }));
  if (s.split === "goods")
    return file.series[s.index][s.rate].map(([m, core, a, b, c, x, y, z, gap]) => ({
      month: m,
      whole: core,
      values: s.what === "rate" ? [x, y, z] : [a, b, c],
      gap,
    }));
  const at = new Map(file.months.map((m, i) => [m, file.totals[s.scope][i] ?? null]));
  return monthly(file, bankIds(s)).map((r) => {
    const total = at.get(r.month);
    return {
      month: r.month,
      whole: total,
      values: r.values,
      gap:
        s.what === "rate" || total === null || r.values.includes(null)
          ? null
          : r.values.reduce((a, b) => a + b, 0) - total,
    };
  });
}

export function title(s) {
  const what = inText(s);
  if (s.what === "rate")
    return `${s.split === "cyclical" ? "Cyclical and acyclical core PCE inflation" : `${whole(s)} inflation and its components`}, ${RATES[s.rate]}`;
  const lead =
    { supply: "Supply- and demand-driven contributions", cyclical: "Cyclical and acyclical contributions" }[
      s.split
    ] ?? "Contributions";
  return `${lead} to ${what} inflation, ${RATES[s.rate]}`;
}

const count = (s) => ({ headline: "four", cyclical: "two" })[s.split] ?? "three";
/** The gap between the contributions and the published rate, latest month and largest shown. */
export function gapText(shown, s) {
  if (s.what === "rate") return "";
  const known = shown.filter((r) => r.gap !== null);
  if (!known.length) return "";
  const last = known.at(-1);
  const most = known.reduce((a, b) => (Math.abs(b.gap) > Math.abs(a.gap) ? b : a));
  const sum = last.values.reduce((a, b) => a + b, 0);
  return `In ${month(last.month)}, the ${count(s)} components sum to ${rate(sum, 2)}, compared with a published rate of ${rate(last.whole, 2)}% for ${inText(s)}, a difference of ${signed(last.gap, 2)} pp. The largest difference in the period shown is ${signed(most.gap, 2)} pp (${month(most.month)}).`;
}
/** Where the published rate starts later than the parts shown. */
export function startText(shown, all, s) {
  const start = all.find((r) => r.whole !== null)?.month;
  return start && shown.some((r) => r.whole === null && r.month < start)
    ? `Data for ${inText(s)} start in ${month(start)}.`
    : "";
}

/** Where the Bank's parts end before the published rate: the chart stops with its bars. */
export function endText(all, s, published) {
  const last = all.at(-1)?.month;
  return !ours(s) && last < published
    ? `The San Francisco Fed’s series end in ${month(last)}, while ${inText(s)} is available to ${month(published)}.`
    : "";
}

/** The largest gap, in any month, between a split's parts and the published rate, rounded up to
 * a tenth of a percentage point: "0.1". */
export const largestGap = (file, views) =>
  (
    Math.ceil(Math.max(...views.flatMap((s) => rows(file, s).map((r) => Math.abs(r.gap ?? 0)))) * 10) / 10
  ).toFixed(1);

const FOOD = {
  pce: " Food refers to food purchased for consumption at home; restaurant meals are part of core services.",
  cpi: " Food includes restaurant meals, which are part of core services in the PCE index.",
};
const SUMS = {
  pce: () => "the PCE index is chain-weighted",
  cpi: (s) =>
    s.rate === "3m"
      ? "the components are seasonally adjusted separately"
      : "the published weights and indexes are rounded",
};
const BANK =
  "The Federal Reserve Bank of San Francisco assigns categories to the groups with a statistical model.";
const CPI_GAP = " Data for October 2025 are not available because of the federal government shutdown.";
/** The note under the chart: what a reader needs to understand it. */
export const note = (s) =>
  !ours(s)
    ? `${s.what === "rate" ? "" : "Contributions are in percentage points. "}${BANK}`
    : `${s.what === "rate" ? "Rates are those of each component, whatever its share of spending." : `Contributions are in percentage points and may not sum exactly to ${scopeWord(s)} inflation because ${SUMS[s.index](s)}.`}${s.split === "headline" ? FOOD[s.index] : ""}${s.index === "cpi" ? CPI_GAP : ""}`;

/** One plain sentence each, after the Bank's description of its methods. */
export const WORDS = {
  supply: [
    [
      "Supply-driven",
      "categories whose price and quantity moved unexpectedly in opposite directions in the month, such as a higher price and a lower quantity.",
    ],
    [
      "Demand-driven",
      "categories whose price and quantity moved unexpectedly in the same direction, such as a higher price and a higher quantity.",
    ],
    [
      "Ambiguous",
      "categories whose price or quantity moved too close to what was expected to be classified.",
    ],
  ],
  cyclical: [
    ["Cyclical", "core PCE categories whose prices have historically moved with labor market conditions."],
    ["Acyclical", "all other core PCE categories."],
  ],
};
