// Alternative measures page: the table, its sorting, the CSV, and "Make your own".
// "Make your own" uses the pipeline's arithmetic (pipeline/measures/alternatives.py): start from
// published PCE, or PCE excluding food, energy or both when those are left out, then take the
// other ticked categories out by spending share at the start of each window. Tests check it
// gives the pipeline's numbers (AGENTS.md rule 9).

// table columns, left to right; the panel chooses its rate among the same four
export const RATES = { mm: "m/m", "3m": "3m ann.", "6m": "6m ann.", yy: "y/y" };
export const VIEWS = { rates: "Rates", months: "By month" };
export const MONTH_RATES = { yy: "y/y", mm: "m/m" };
export const SORTS = { groups: "By group", release: "Latest release first" };
export const SETTINGS = {
  view: { name: "alt-view", values: Object.keys(VIEWS), fallback: "rates" },
  mrate: { name: "alt-mrate", values: Object.keys(MONTH_RATES), fallback: "yy" },
  rate: { name: "alt-rate", values: Object.keys(RATES), fallback: "yy" },
  sort: { name: "alt-sort", values: [...Object.keys(SORTS), ...Object.keys(RATES)], fallback: "groups" },
  avg: { name: "alt-avg", values: ["off", "on"], fallback: "off" },
  compare: { name: "alt-compare", values: ["none", "core"], fallback: "none" },
};
const ANNUALIZED = { 3: true, 6: true };
const KEY = { 1: "mm", 3: "3m", 6: "6m", 12: "yy" };
const asRate = (change, h) => (change === null ? null : ANNUALIZED[h] ? ((1 + change) ** (12 / h) - 1) * 100 : change * 100);

/** Below this share of spending (0.01%), what is left is rounding, not a measure. */
const LEFT_AT_LEAST = 1e-4;
/** Change of `base` without the parts: parts are [share of base at the start, change]. Null when
 * the parts are all of it. */
export function leaveOut(whole, parts) {
  const taken = parts.reduce((s, [w]) => s + w, 0);
  if (1 - taken < LEFT_AT_LEAST) return null;
  return (whole - parts.reduce((s, [w, c]) => s + w * c, 0)) / (1 - taken);
}

/** The starting point and the lines still to take out, for a set of left-out ids. */
export function baseFor(custom, outs) {
  const ids = [...outs].map(String);
  const big = ["73", "371"].filter((k) => ids.includes(k));
  const base = String(custom.bases[big.join(",")]);
  return { base, rest: ids.filter((k) => !big.includes(k)) };
}

/** One window: the change of the custom measure, or null when an input is missing. */
function windowChange(custom, base, rest, w) {
  const [spendBase, changeBase] = custom.items[base][w];
  if (spendBase === null || changeBase === null || !spendBase) return null;
  const parts = [];
  for (const id of rest) {
    const [spend, change] = custom.items[id][w];
    if (spend === null || change === null) return null;
    parts.push([((custom.signs[id] ?? 1) * spend) / spendBase, change]);
  }
  return leaveOut(changeBase, parts);
}

/** {base, rest, rate: {mm, 3m, 6m, yy}} of PCE with the `outs` categories left out. */
export function custom(customData, outs) {
  const { base, rest } = baseFor(customData, outs);
  const out = { base, rest, rate: {} };
  customData.windows.forEach(([, h], w) => {
    out.rate[KEY[h]] = asRate(windowChange(customData, base, rest, w), h);
  });
  return out;
}

/** Every row, with its group and section, in page order. */
export const rows = (data) => data.groups.flatMap((g) => g.rows.map((r) => ({ ...r, group: g.id, groupLabel: g.label, section: g.section })));

/** Sections that hold at least one row, in order: [{id, label}]. Empty ones are left out. */
export const sections = (data) => Object.entries(data.sections ?? {}).filter(([id]) => data.groups.some((g) => g.section === id && g.rows.length)).map(([id, label]) => ({ id, label }));

/** Rows in the chosen order: grouped as published; by latest release (the most recently
 * released index first, groups kept in order within it); or fastest first at one rate.
 * `list` defaults to the latest month's rows; `released` is release.json's dates by family. */
export function sorted(data, sort, list = rows(data), released = {}) {
  if (sort === "groups") return list;
  if (sort === "release") {
    // newest data first (each row's own latest month), then the most recent release date
    const key = (r) => `${r.as_of ?? ""}|${released[r.family ?? "pce"] ?? ""}`;
    return list.map((r, i) => [r, i]).sort(([a, i], [b, j]) => (key(b) < key(a) ? -1 : key(b) > key(a) ? 1 : i - j)).map(([r]) => r);
  }
  return [...list].sort((a, b) => (b.rate[sort] ?? -Infinity) - (a.rate[sort] ?? -Infinity));
}

/** Every measure at one month, from the history file (`history.rows[id][rate][i]`). */
export function atMonth(data, history, month) {
  const i = history.months.indexOf(month);
  return rows(data).map((r) => ({ ...r, rate: Object.fromEntries(Object.keys(RATES).map((k) => [k, i < 0 ? null : (history.rows[r.id]?.[k]?.[i] ?? null)])) }));
}

/** One measure's values over some months, at one rate. */
export const monthValues = (history, id, key, months) => months.map((m) => {
  const i = history.months.indexOf(m);
  return i < 0 ? null : (history.rows[id]?.[key]?.[i] ?? null);
});

const MONTHS_BACK = { mm: 1, "3m": 3, "6m": 6, yy: 12 };
const back = (key, by) => {
  const t = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 - by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
/** A reason that comes with the kind of series rather than with a gap in the data. */
export const structural = (why) => why.startsWith("a share of") || why.startsWith("quarterly series") || why.startsWith("a level") || why.startsWith("not in the");

/**
 * Why a value is missing, in a few words: the month was never published, or the rate needs a
 * month that was not ("needs Oct 2025, not published"), or the series starts later.
 * `unpublished` is release.json's {family: {month: reason}}; `name(month)` formats a month.
 */
export function reason(row, month, key, unpublished, name, first = null) {
  if (row.unit === "level" && key !== row.only) return `a level (${row.unit_label}), not a rate: shown in the last column`;
  if (row.only && key !== row.only) return `a share of spending or categories, on ${RATES[row.only]} only`;
  // a Bank's series: the columns it does not publish stay empty
  if (row.credit && month <= (row.as_of ?? month)) return "not in the source's data";
  if (row.frequency === "quarterly" && key === "mm") return "quarterly series: no m/m";
  if (row.frequency === "quarterly" && !/-(03|06|09|12)$/.test(month)) return "quarterly series: values at quarter ends";
  if (row.as_of && month > row.as_of) return "not yet released";
  const gaps = unpublished?.[row.family ?? "pce"] ?? {};
  if (gaps[month]) return `${name(month)} not published`;
  const needed = back(month, MONTHS_BACK[key]);
  if (gaps[needed]) return `needs ${name(needed)}, not published`;
  if (first && month < first) return "before the series starts";
  return "not available";
}

/** "Download this view" for Rates: the rows in the order shown, at all four rates for the month
 * chosen, the 2016-2019 average when shown, with source and release. */
export function table(data, shown, meta = {}) {
  const avg = meta.avg ? [`average y/y ${data.average_years.join("-")}`] : [];
  return {
    name: `inflation-measures-${meta.month ?? "latest"}`,
    // third-party rows carry their publisher's credit; they are not under our CC BY license
    columns: ["group", "measure", "explanation", ...Object.values(RATES), ...avg, "month", "source", "release", "units", "credit (third-party data, not under our CC BY license)"],
    // each row's own month when showing the latest; the release date of its index where known
    rows: shown.map((r) => [r.groupLabel, r.name, r.explain, ...Object.keys(RATES).map((k) => r.rate[k]), ...(meta.avg ? [r.average] : []),
      // quarterly rows name their quarter, and say which quarterly rate each column holds
      r.frequency === "quarterly" ? quarterLabel(meta.month ?? r.as_of ?? data.as_of) : (meta.month ?? r.as_of ?? data.as_of), r.source, r.credit ? `retrieved ${r.retrieved}` : (meta.released?.[r.family ?? "pce"] ?? meta.release ?? ""),
      r.unit === "level" ? r.unit_label : r.unit === "share" ? "percent of spending or categories"
        : r.frequency === "quarterly" ? `percent; quarterly: the ${RATES["3m"]} column holds q/q ann., the ${RATES["6m"]} column two quarters annualized, no m/m` : "percent", r.credit ?? ""]),
  };
}

/** "Download this view" for By month: one row per measure, one column per month. */
export function monthsTable(shown, key, months, values, meta = {}) {
  return {
    name: `inflation-measures-${key}-${months[0]}-to-${months.at(-1)}`,
    columns: ["group", "measure", ...months.map((m) => `${MONTH_RATES[key]} ${m}`), "source", "release", "credit (third-party data, not under our CC BY license)"],
    rows: shown.map((r) => [r.groupLabel, r.name, ...values(r.id), r.source, meta.release ?? "", r.credit ?? ""]),
  };
}

/* ---- Two levels that open and close: main groups (sections) and their subheadings (groups) ---- */

/** The page's first view: main groups and subheadings closed as set in config. */
export const defaultOpenness = (data) => ({
  shut: [...(data.closed_sections ?? [])].sort(),
  closed: data.groups.filter((g) => g.closed).map((g) => g.id).sort(),
});

/** Address value for a set: its ids joined by dots, "none" when empty. */
export const encodeSet = (set) => [...set].sort().join(".") || "none";
/** Read an address value back; a missing or malformed one gives the default. */
export function decodeSet(text, fallback) {
  if (text === "none") return new Set();
  if (!text || !/^[a-z0-9_.]+$/.test(text)) return new Set(fallback);
  return new Set(text.split(".").filter(Boolean));
}

/** Whether a row is on show: its main group open and its subheading open. Closing a main group
 * leaves its subheadings' own state untouched, so reopening it shows them as they were. */
export const isOpen = (r, shut, closed) => !shut.has(r.section) && !closed.has(r.group);

/** The table's lines when grouped: a heading for each main group, then (unless the main group has
 * a single subheading) a heading for each subheading, then its rows. Counts are all the measures
 * under the heading, open or not.
 * [{kind: "section"|"group"|"row", id, label, count, open, level, row}] */
export function layout(data, list, shut, closed) {
  const out = [];
  const bySection = new Map();
  for (const g of data.groups) if (g.rows.length) bySection.set(g.section, [...(bySection.get(g.section) ?? []), g]);
  let section = null;
  let group = null;
  for (const r of list) {
    const groups = bySection.get(r.section) ?? [];
    const single = groups.length === 1;
    if (r.section !== section) {
      section = r.section;
      group = null;
      out.push({ kind: "section", id: section, label: data.sections[section], count: groups.reduce((n, g) => n + g.rows.length, 0), open: !shut.has(section), level: 0 });
    }
    if (shut.has(section)) continue;
    if (!single && r.group !== group) {
      group = r.group;
      const g = groups.find((x) => x.id === group);
      out.push({ kind: "group", id: group, label: g.label, count: g.rows.length, open: !closed.has(group), level: 1 });
    }
    if (!single && closed.has(r.group)) continue;
    out.push({ kind: "row", id: r.id, row: r, level: single ? 1 : 2 });
  }
  return out;
}

/** Rows for a sorted view: only those under open headings. A main group with a single
 * subheading shows its rows whatever that subheading's state, as on the grouped view. */
export function openRows(data, list, shut, closed) {
  const single = new Set();
  const count = new Map();
  for (const g of data.groups) if (g.rows.length) count.set(g.section, (count.get(g.section) ?? 0) + 1);
  for (const [s, n] of count) if (n === 1) single.add(s);
  return list.filter((r) => !shut.has(r.section) && (single.has(r.section) || !closed.has(r.group)));
}

/** Quarterly rows: their month is the quarter's last month, written "Q3 2026". */
export const quarterLabel = (key) => `Q${Math.ceil(Number(key.slice(5, 7)) / 3)} ${key.slice(0, 4)}`;

/** The latest month with CPI or PCE data: the newest month of our own PCE and CPI rows. */
export const lastCoreMonth = (data) => rows(data).filter((r) => ["pce", "cpi"].includes(r.section) && !r.publisher && r.as_of).map((r) => r.as_of).sort().at(-1) ?? data.all_months.at(-1);

/** Where a measure's numbers come from, for its panel: published by an agency or a Bank, or our
 * calculation; with the Methods section that explains it. {text, anchor} */
export function origin(row, publishers = {}) {
  const src = row.source ?? "";
  if (row.publisher) {
    if (/(breakeven|forward rate) is our calculation/i.test(src)) return { text: "Our calculation, from U.S. Department of the Treasury yields", anchor: "federal-reserve-bank-and-treasury-series" };
    return { text: `Published by the ${publishers[row.publisher] ?? src.split(";")[0]}`.replace("the the ", "the "), anchor: "federal-reserve-bank-and-treasury-series" };
  }
  if (/^Our calculation/i.test(src)) return { text: "Our calculation", anchor: "our-calculations-page-by-page" };
  if (/^BEA|Bureau of Economic Analysis/.test(src)) return { text: "Published by the U.S. Bureau of Economic Analysis", anchor: "data-sources" };
  if (/Bureau of Labor Statistics/.test(src)) return { text: "Published by the U.S. Bureau of Labor Statistics", anchor: "data-sources" };
  return { text: "Our calculation", anchor: "our-calculations-page-by-page" };
}

/** Make your own: your measure minus core PCE at each rate, in percentage points, from full
 * precision (rounded once, on the page). Null where either is missing. */
export const difference = (mine, core) => Object.fromEntries(Object.keys(RATES).map((k) => [k, mine[k] === null || mine[k] === undefined || core[k] === null || core[k] === undefined ? null : mine[k] - core[k]]));
