// Text of "Breadth and acceleration", from breadth.json. Facts only.
import { inline, list, longMonth, month, shift } from "./format.js";
import { spelled } from "./labels.js";

export const FAMILY = { cpi: "Core CPI", pce: "Core PCE" };
export const SCOPE = { core: "", core_ex_shelter: " excluding shelter" };
export const name = (m) => `${FAMILY[m.family]}${SCOPE[m.scope]}`;
export const percent = (value) => (value === null || value === undefined ? "–" : `${Math.round(value)}%`);

/** {month, shares: [one per threshold], above, count} for every month, nulls where no rate exists.
 * With `more` ({month: [counts, contributions, contributions counted equally]}, from
 * breadth-more.json; or the full months of breadth.json), each row also has counts, contrib and
 * contribCount, one per threshold. */
export function rows(m, thresholds, more = null) {
  const n = thresholds.length;
  return m.months.map(([key, ...v]) => {
    const row = { month: key, shares: v.slice(0, n), above: v[n], count: v[n + 1] };
    const extra = more ? more[key] : v.length > n + 2 ? v.slice(n + 2) : null;
    if (extra) Object.assign(row, { counts: extra.slice(0, n), contrib: extra.slice(n, 2 * n), contribCount: extra.slice(2 * n, 3 * n) });
    return row;
  });
}

/* ---- Count and Show settings ---- */

export const WEIGHTS = { spending: "Weighted by spending", equal: "Counted equally" };
export const SHOWS = { share: "Share above", contribution: "Contribution" };
/** Which values the settings pick for each threshold of a row. */
export function pick(row, s) {
  const equal = s.weight === "equal";
  if (s.view === "faster") return [equal ? row.count : row.above];
  if (s.show === "contribution") return equal ? row.contribCount : row.contrib;
  return equal ? row.counts : row.shares;
}
/** Key of breadth_custom.json for the settings. */
export const customKind = (s) => (s.show === "contribution" ? (s.weight === "equal" ? "contrib_count" : "contrib") : s.weight === "equal" ? "counts" : "measures");
const points = (v) => (v === null || v === undefined ? "–" : `${v.toFixed(1)} pp`);
/** Formats a value for the settings: a share in percent, a contribution in points. */
export const valueText = (v, s) => (s.view === "above" && s.show === "contribution" ? points(v) : percent(v));
/** Words for the settings, used in titles, subtitles and readings. */
export function wording(m, s) {
  const lower = name(m).replace("Core", "core");
  const equal = s.weight === "equal";
  if (s.view === "above" && s.show === "contribution") {
    return { subject: `Contribution to ${lower} y/y of categories`, unit: `Percentage points of ${lower} y/y${equal ? ", each category counted equally" : ""}, monthly` };
  }
  return { subject: equal ? `Share of ${lower} categories` : `Share of ${lower} spending`, unit: equal ? `Percent of ${lower} categories, monthly` : "Percent of core spending, monthly" };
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

/** {month: value} for one custom threshold, from breadth_custom.json; null where no rate exists.
 * `kind`: measures (spending shares), counts, contrib or contrib_count. */
export function customShares(file, key, threshold, kind = "measures") {
  const i = file.thresholds.indexOf(threshold);
  if (i < 0) return null;
  return Object.fromEntries(Object.entries(file[kind][key]).map(([m, v]) => [m, v === null ? null : v[i]]));
}

/* ---- How widespread page: one chart, a View setting ---- */

export const VIEWS = { above: "Share above thresholds", faster: "Share accelerating" };

export function viewTitle(m, view, thresholds, custom = null, s = { weight: "spending", show: "share" }) {
  const all = list([...thresholds, ...(custom === null ? [] : [custom])].map((t) => `${t}%`));
  const equal = s.weight === "equal";
  if (view === "faster") return `${name(m)}: share of ${equal ? "categories" : "core spending"} with 3m ann. above y/y`;
  if (s.show === "contribution") return `${name(m)}: contribution to y/y of categories with y/y above ${all}${equal ? ", counted equally" : ""}`;
  return equal ? `${name(m)}: share of categories with y/y inflation above ${all}` : `${name(m)}: ${titles(thresholds, custom).above.replace("Share of core spending", "share of core spending")}`;
}

export function viewHowto(view, s = { show: "share" }) {
  if (view === "above" && s.show === "contribution") return "Each line is how many percentage points of the y/y came from categories above that threshold. The gap between a line and the y/y is what the other categories contributed.";
  return view === "faster"
    ? "Above the gray 50% line, more than half of core spending has a 3m ann. above its y/y, that is, is speeding up."
    : "A higher line means a larger share of core spending had y/y inflation above that threshold.";
}

export function viewNote(view, s = { weight: "spending", show: "share" }) {
  const how = [];
  if (s.weight === "equal") how.push("Counted equally: each category counts once, whatever its spending, so the share is the number of categories above the threshold out of all categories with a value that month.");
  if (view === "above" && s.show === "contribution") how.push(s.weight === "equal"
    ? "Contribution counted equally: the y/y of each category above the threshold, added up and divided by the number of categories; together, all categories give their simple average y/y."
    : "Contribution: each category above the threshold adds its share of the spending covered times its y/y; together, all categories give the spending-weighted y/y of the categories covered, close to the published one.");
  const base = view === "faster"
    ? "Each category’s 3m ann. is compared with its own y/y, and the spending weights of those above are added up, with the same categories, stand-ins and gaps as the threshold view. 3m ann. uses seasonally adjusted indexes where one exists; CPI y/y does not. The share by number of categories is in the table under the chart."
    : "Each category’s y/y is compared with each threshold, and the spending weights of the categories above it are added up, as a share of the weight of all categories with a y/y that month. Categories are the finest BLS or BEA publish; a published parent class stands in where a category is missing, categories never published are left out, and CPI owners’ equivalent rent is split into its four regional indexes. CPI y/y is not seasonally adjusted, as BLS publishes it.";
  return [base, ...how].join(" ");
}

/** "Latest reading" for the view and the last month in the span with a share; facts only. */
export function viewReading(m, thresholds, view, from, to, custom = null, s = { weight: "spending", show: "share" }, more = null) {
  const lower = name(m).replace("Core", "core");
  const all = rows(m, thresholds, more).filter((r) => r.month >= from && r.month <= to);
  if (s.weight === "equal" || (view === "above" && s.show === "contribution")) {
    const set = { ...s, view };
    const last = [...all].reverse().find((r) => (r.counts || view === "faster") && pick(r, set)[0] !== null && pick(r, set)[0] !== undefined);
    if (!last) return [`There is no value for ${lower} in the period shown.`];
    const when = longMonth(last.month);
    const v = pick(last, set);
    const cv = custom && custom.values[last.month] !== undefined && custom.values[last.month] !== null ? custom.values[last.month] : null;
    if (view === "faster") return [`In ${when}, ${percent(v[0])} of ${lower} categories, each counted once, had a 3m ann. above their y/y.`];
    if (s.show === "contribution") {
      const out = [`In ${when}, categories with ${lower} y/y above ${thresholds[0]}% contributed ${valueText(v[0], set)} to its y/y${s.weight === "equal" ? ", counting each category equally" : ""}.`,
        `Categories above ${thresholds[1]}% contributed ${valueText(v[1], set)}${thresholds.slice(2).map((t, i) => `, and those above ${t}%, ${valueText(v[i + 2], set)}`).join("")}.`];
      if (cv !== null) out.push(`Above your threshold of ${custom.threshold}%, ${valueText(cv, set)}.`);
      return out;
    }
    const out = [`In ${when}, ${percent(v[0])} of ${lower} categories, each counted once, had y/y above ${thresholds[0]}%.`,
      `${list(thresholds.slice(1).map((t, i) => `${percent(v[i + 1])} were above ${t}%`))}.`.replace(/^./, (c) => c.toUpperCase())];
    if (cv !== null) out.push(`At your threshold, ${percent(cv)} were above ${custom.threshold}%.`);
    return out;
  }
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
