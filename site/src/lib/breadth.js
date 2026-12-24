// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { fixed, inline, list, longMonth, month, rate, shift } from "./format.js";
import { spelled } from "./labels.js";

export const FAMILY = { cpi: "Core CPI", pce: "Core PCE" };
export const SCOPE = { core: "", core_ex_shelter: " excluding shelter" };
export const name = (m) => (m.scope === "all" ? `All-items ${m.family.toUpperCase()}` : `${FAMILY[m.family]}${SCOPE[m.scope]}`);
export const percent = (value) => (value === null || value === undefined ? "–" : `${fixed(value, 0)}%`);

/** {month, shares: [one per threshold], above, count} for every month, nulls where no rate exists.
 * With `more` ({month: [counts, contributions]}, from breadth-more.json; or the full months of
 * breadth.json), each row also has counts and contrib, one per threshold. */
export function rows(m, thresholds, more = null) {
  const n = thresholds.length;
  return m.months.map(([key, ...v]) => {
    const row = { month: key, shares: v.slice(0, n), above: v[n], count: v[n + 1] };
    const extra = more ? more[key] : v.length > n + 2 ? v.slice(n + 2) : null;
    if (extra) Object.assign(row, { counts: extra.slice(0, n), contrib: extra.slice(n, 2 * n) });
    return row;
  });
}

/* ---- Count and Show settings ---- */

export const WEIGHTS = { spending: "Weighted by spending", equal: "Counted equally" };
export const SHOWS = { share: "Share at or above", contribution: "Contribution" };
/** "Counted equally" applies to shares only: a contribution is always weighted by spending. */
export const settings = (s) => (s.view === "above" && s.show === "contribution" ? { ...s, weight: "spending" } : s);
export const EQUAL_OFF = "Contributions are always weighted by spending.";
/** Which values the settings pick for each threshold of a row. */
export function pick(row, s) {
  const equal = s.weight === "equal";
  if (s.view === "faster") return [equal ? row.count : row.above];
  if (s.show === "contribution") return row.contrib;
  return equal ? row.counts : row.shares;
}
/** Key of breadth_custom.json for the settings. */
export const customKind = (s) => (s.show === "contribution" ? "contrib" : s.weight === "equal" ? "counts" : "measures");
const points = (v) => (v === null || v === undefined ? "–" : `${rate(v, 1)} pp`);
/** Formats a value for the settings: a share in percent, a contribution in points. */
export const valueText = (v, s) => (s.view === "above" && s.show === "contribution" ? points(v) : percent(v));
export function wording(m, s) {
  const lower = name(m).replace("Core", "core");
  if (s.view === "above" && s.show === "contribution") return { unit: `Percentage points of ${lower} inflation, y/y, monthly` };
  return { unit: s.weight === "equal" ? `Percent of ${lower} categories, monthly` : "Percent of core spending, monthly" };
}

const latest = (m, t) => rows(m, t).find((r) => r.month === m.as_of);

export function facts(file) {
  return ["cpi", "pce"]
    .map((family) => {
      const m = file.measures[`${family}_core`];
      const row = latest(m, file.thresholds);
      const shares = file.thresholds.map((t, i) => `at or above ${t}%, ${percent(row.shares[i])}`).join("; ");
      return `${FAMILY[family]}, ${longMonth(m.as_of)}, share of core spending with ${family === "cpi" ? spelled("yy") : "y/y"} ${shares}.`;
    })
    .join(" ");
}

/** Figure titles; a reader's own threshold is named after the fixed ones. */
export const titles = (thresholds, custom = null) => ({
  above: `Share of core spending with inflation at or above ${list([...thresholds, ...(custom === null ? [] : [custom])].map((t) => `${t}%`))}`,
  faster: "Share of core spending with accelerating prices",
});

/** Category counts, stand-ins and gaps for one measure, as facts. */
export function counts(m, kind) {
  const used = kind === "faster" ? m.paired : m.with_year;
  const parts = [`${name(m)}: ${m.listed} categories; ${used} used in ${month(m.as_of)}.`];
  if (m.parents.length) parts.push(`${m.parents.length === 1 ? "One broader category replaces" : `${m.parents.length} broader categories replace`} missing categories: ${list(m.parents.map(inline))}.`);
  if (m.without_year.length) parts.push(`Excluded because not published: ${list(m.without_year.map(inline))}.`);
  return parts.join(" ");
}

export function gaps(m, thresholds, from, kind, to = "9999-12") {
  const none = rows(m, thresholds).filter((r) => r.month >= from && r.month <= to && (kind === "faster" ? r.above : r.shares[0]) === null);
  return none.length ? `${name(m)} is not available for ${list(none.map((r) => month(r.month)))}.` : "";
}

/** Collapsible table under Figure 1: categories used, stand-ins, gaps in the period shown. [what, detail] */
export function coverageRows(m, thresholds, from, to = "9999-12", top = m.top) {
  const none = (kind) => rows(m, thresholds).filter((r) => r.month >= from && r.month <= to && (kind === "faster" ? r.above : r.shares[0]) === null).map((r) => month(r.month));
  const out = [
    ["Categories", `${m.listed} listed; ${m.with_year} with y/y and ${m.paired} with both 3m ann. and y/y in ${month(m.as_of)}`],
  ];
  if (m.parents.length) out.push(["Broader categories that replace missing ones", list(m.parents)]);
  if (m.without_year.length) out.push(["Excluded because not published", list(m.without_year)]);
  if (none("above").length) out.push(["Months for which the share is not available", list(none("above"))]);
  if (none("faster").length) out.push(["Months for which the accelerating share is not available", list(none("faster"))]);
  if (top) out.push(["Largest category", `${top.name}, ${percent(top.share)} of spending covered`]);
  if (m.family === "cpi" && m.rent_share) out.push(["Owners’ equivalent rent, split into four regions", `${percent(m.rent_share)} of spending covered`]);
  return out;
}

/** Moves over the note threshold in the period shown, as table rows: month, threshold, category, points. */
export function moveRows(m, from, to = "9999-12") {
  return m.moves.filter(([month_]) => month_ >= from && month_ <= to).map(([month_, before, t, move, who]) => [
    before === shift(month_, -1) ? month(month_) : `${month(month_)} (from ${month(before)})`,
    `${t}%`,
    who ?? "Several categories",
    `${move > 0 ? "+" : "−"}${fixed(move, 0)}`,
  ]);
}

/** The size of owners' equivalent rent, which is split into four regions here. */
export function rentNote(file) {
  const m = file.measures.cpi_core;
  return m.rent_share ? `Owners’ equivalent rent, split here into its four published regions, is ${percent(m.rent_share)} of core CPI spending covered.` : "";
}

/** The largest category of one index (`top` is its first component, sorted by share). */
export function largest(m, top) {
  return `Largest category: ${inline(top.name)}, ${percent(top.share)} of ${name(m).replace("Core", "core")} spending covered.`;
}

/** {month: value} for one custom threshold, from breadth_custom.json; null where no rate exists.
 * `kind`: measures (spending shares), counts, contrib or contrib_count. */
export function customShares(file, key, threshold, kind = "measures") {
  const i = file.thresholds.indexOf(threshold);
  if (i < 0) return null;
  return Object.fromEntries(Object.entries(file[kind][key]).map(([m, v]) => [m, v === null ? null : v[i]]));
}

/* ---- Inflation breadth page: one chart, a View setting ---- */

export const VIEWS = { above: "Categories at or above thresholds", faster: "Share accelerating" };

export function viewTitle(m, view, thresholds, custom = null, s = { weight: "spending", show: "share" }) {
  const all = list([...thresholds, ...(custom === null ? [] : [custom])].map((t) => `${t}%`));
  const equal = s.weight === "equal";
  if (view === "faster") return `Share of ${equal ? "categories" : "spending"} with accelerating prices, ${name(m).replace("Core", "core")}`;
  if (s.show === "contribution") return `Contribution to ${name(m).replace("Core", "core")} inflation of categories with inflation at or above ${all}, y/y`;
  return `Share of ${name(m).replace("Core", "core")} ${equal ? "categories" : "spending"} with inflation at or above ${all}, y/y`;
}

export function viewHowto(view, s = { show: "share" }) {
  if (view === "above" && s.show === "contribution") return "Each line is the sum of the contributions of all categories with 12-month inflation at or above the threshold.";
  return view === "faster"
    ? "Prices in a category are accelerating when their 3-month annualized change exceeds their 12-month change."
    : "The thresholds overlap: a category with inflation of 6 percent is included at 3 percent and at 5 percent.";
}

export function viewNote(view, s = { weight: "spending", show: "share" }) {
  const how = [];
  if (s.weight === "equal") how.push("When categories are counted equally, the share is the number of categories at or above the threshold divided by the number of categories with data for the month.");
  if (view === "above" && s.show === "contribution") how.push("A category’s contribution is its share of the spending covered times its 12-month rate. The contributions of all categories sum to the spending-weighted rate of the categories covered, which is close to the published rate.");
  const base = view === "faster"
    ? "The share is the sum of the spending weights of the categories whose 3-month annualized rate exceeds their 12-month rate. The 3-month rates use seasonally adjusted indexes where they exist, while 12-month CPI rates use unadjusted indexes. The categories covered are the same as for the thresholds."
    : "The share is the spending weight of the categories with 12-month inflation at or above the threshold, divided by the weight of all categories with data for the month. The categories are the most detailed that BLS or BEA publishes. Where one is missing, the broader published category replaces it, and categories that are not published are excluded. Owners’ equivalent rent in the CPI is split into its four regional indexes. The 12-month CPI rates are not seasonally adjusted.";
  return [base, ...how].join(" ");
}

