// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { inline, list, longMonth, month, shift } from "./format.js";
import { spelled } from "./labels.js";

export const FAMILY = { cpi: "Core CPI", pce: "Core PCE" };
export const SCOPE = { core: "", core_ex_shelter: " excluding shelter" };
export const name = (m) => `${FAMILY[m.family]}${SCOPE[m.scope]}`;
export const percent = (value) => (value === null || value === undefined ? "–" : `${Math.round(value)}%`);

/** {month, shares: [one per threshold], above, count} for every month, nulls where no rate exists. */
export function rows(m, thresholds) {
  const n = thresholds.length;
  return m.months.map(([key, ...v]) => ({ month: key, shares: v.slice(0, n), above: v[n], count: v[n + 1] }));
}

const latest = (m, t) => rows(m, t).find((r) => r.month === m.as_of);

export function facts(file) {
  return ["cpi", "pce"]
    .map((family) => {
      const m = file.measures[`${family}_core`];
      const row = latest(m, file.thresholds);
      const shares = file.thresholds.map((t, i) => `above ${t}%, ${percent(row.shares[i])}`).join("; ");
      return `${FAMILY[family]}, ${longMonth(m.as_of)}, share of core spending with ${family === "cpi" ? spelled("yy") : "y/y"} ${shares}.`;
    })
    .join(" ");
}

/** Figure titles; a reader's own threshold is named after the fixed ones. */
export const titles = (thresholds, custom = null) => ({
  above: `Share of core spending with y/y inflation above ${list([...thresholds, ...(custom === null ? [] : [custom])].map((t) => `${t}%`))}`,
  faster: "Share of core spending with 3m ann. above y/y",
});

/** Category counts, stand-ins and gaps for one measure, as facts. */
export function counts(m, kind) {
  const used = kind === "faster" ? m.paired : m.with_year;
  const parts = [`${name(m)}: ${m.listed} categories; ${used} used in ${month(m.as_of)}.`];
  if (m.parents.length) parts.push(`${m.parents.length === 1 ? "One parent class stands" : `${m.parents.length} parent classes stand`} in for missing categories: ${list(m.parents.map(inline))}.`);
  if (m.without_year.length) parts.push(`Left out, not published: ${list(m.without_year.map(inline))}.`);
  return parts.join(" ");
}

export function gaps(m, thresholds, from, kind, to = "9999-12") {
  const none = rows(m, thresholds).filter((r) => r.month >= from && r.month <= to && (kind === "faster" ? r.above : r.shares[0]) === null);
  return none.length ? `${name(m)} has no value for ${list(none.map((r) => month(r.month)))}.` : "";
}

/** Collapsible table under Figure 1: categories used, stand-ins, gaps in the period shown. [what, detail] */
export function coverageRows(m, thresholds, from, to = "9999-12", top = m.top) {
  const none = (kind) => rows(m, thresholds).filter((r) => r.month >= from && r.month <= to && (kind === "faster" ? r.above : r.shares[0]) === null).map((r) => month(r.month));
  const out = [
    ["Categories", `${m.listed} listed; ${m.with_year} with y/y and ${m.paired} with both 3m ann. and y/y in ${month(m.as_of)}`],
  ];
  if (m.parents.length) out.push(["Parent classes standing in for missing categories", list(m.parents)]);
  if (m.without_year.length) out.push(["Left out, not published", list(m.without_year)]);
  if (none("above").length) out.push(["Months with no y/y share", list(none("above"))]);
  if (none("faster").length) out.push(["Months with no 3m ann. above y/y share", list(none("faster"))]);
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
    `${move > 0 ? "+" : "−"}${Math.round(Math.abs(move))}`,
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

/** {month: share} for one custom threshold, from breadth_custom.json; null where no rate exists. */
export function customShares(file, key, threshold) {
  const i = file.thresholds.indexOf(threshold);
  if (i < 0) return null;
  return Object.fromEntries(Object.entries(file.measures[key]).map(([m, v]) => [m, v === null ? null : v[i]]));
}

/* ---- How widespread page: one chart, a View setting ---- */

export const VIEWS = { above: "Share above thresholds", faster: "Share accelerating" };

export function viewTitle(m, view, thresholds, custom = null) {
  return view === "faster" ? `${name(m)}: share of core spending with 3m ann. above y/y` : `${name(m)}: ${titles(thresholds, custom).above.replace("Share of core spending", "share of core spending")}`;
}

export function viewHowto(view) {
  return view === "faster"
    ? "Above the gray 50% line, more than half of core spending has a 3m ann. above its y/y, that is, is speeding up."
    : "A higher line means a larger share of core spending had y/y inflation above that threshold.";
}

export function viewNote(view) {
  return view === "faster"
    ? "Each category’s 3m ann. is compared with its own y/y, and the spending weights of those above are added up, with the same categories, stand-ins and gaps as the threshold view. 3m ann. uses seasonally adjusted indexes where one exists; CPI y/y does not. The share by number of categories is in the table under the chart."
    : "Each category’s y/y is compared with each threshold, and the spending weights of the categories above it are added up, as a share of the weight of all categories with a y/y that month. Categories are the finest BLS or BEA publish; a published parent class stands in where a category is missing, categories never published are left out, and CPI owners’ equivalent rent is split into its four regional indexes. CPI y/y is not seasonally adjusted, as BLS publishes it.";
}

/** "Latest reading" for the view and the last month in the span with a share; facts only. */
export function viewReading(m, thresholds, view, from, to, custom = null) {
  const lower = name(m).replace("Core", "core");
  const all = rows(m, thresholds).filter((r) => r.month >= from && r.month <= to);
  const last = [...all].reverse().find((r) => (view === "faster" ? r.above : r.shares[0]) !== null);
  if (!last) return [`There is no share for ${lower} in the period shown.`];
  const when = longMonth(last.month);
  if (view === "faster") {
    return [
      `In ${when}, ${percent(last.above)} of ${lower} spending was on categories whose prices rose faster over the past three months, at an annual pace, than over the past year (3m ann.: the 3-month change, annualized; y/y: the 12-month change).`,
      `Counting each category once, without spending weights, the share was ${percent(last.count)}.`,
    ];
  }
  const [first, ...rest] = thresholds.map((t, i) => [t, last.shares[i]]);
  const out = [
    `In ${when}, ${percent(first[1])} of ${lower} spending was on categories whose prices rose more than ${first[0]}% over the past year (y/y: the change from the same month a year earlier).`,
    `${list(rest.map(([t, v]) => `${percent(v)} was above ${t}%`))}.`.replace(/^./, (c) => c.toUpperCase()),
  ];
  if (custom && custom.values[last.month] !== undefined && custom.values[last.month] !== null) out.push(`At your threshold, ${percent(custom.values[last.month])} was above ${custom.threshold}%.`);
  return out;
}
