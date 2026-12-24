// PCE and CPI by category: which rows show, in what order, and the text around the table.
// Pure functions of pce_breakdown.json or cpi_breakdown.json and the settings. The browser computes no new numbers:
// every value shown comes from the pipeline (AGENTS.md rule 9).
import { withGaps } from "./alternatives-view.js";
import * as jobs from "./breakdown-jobs.js";
import { list, month as monthName, rate, shift, signed } from "./format.js";

/** "By month" shows at most this many months. */
export const MAX_MONTHS = 12;
export const RATES = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
export const BARS = { contribution: "Contribution", change: "Change from previous month" };
/**
 * What differs between the two indexes: the top row, core's row, the rows the table can start
 * from (their names come from the data), the rows open at first, and the words.
 */
export const INDEXES = {
  pce: {
    label: "PCE",
    root: "1",
    core: "374",
    starts: ["1", "73", "371", "375", "153", "xh"],
    open: ["1", "371", "374"],
    agency: "BEA",
    all: "All PCE",
    share: "Share, %",
    shareOf: "share of spending",
    shareFact: "Share of PCE spending",
    source: (data) =>
      `U.S. Bureau of Economic Analysis, Tables ${data.tables.prices} and ${data.tables.spending}; author’s calculations`,
  },
  cpi: {
    label: "CPI",
    root: "SA0",
    core: "SA0L1E",
    starts: ["SA0", "SAF1", "SA0E", "SACL1E", "SAH1", "SASLE"],
    open: ["SA0", "SA0E", "SA0L1E"],
    agency: "BLS",
    all: "All CPI",
    share: "Weight, %",
    shareOf: "relative importance",
    shareFact: "Relative importance (weight in CPI)",
    source: () => "U.S. Bureau of Labor Statistics, Consumer Price Index; author’s calculations",
  },
};
export const indexOf = (idx) =>
  idx.byId.has(jobs.JOBS.root) ? jobs.JOBS : idx.byId.has("SA0") ? INDEXES.cpi : INDEXES.pce;
export const startName = (idx, id) => (id === indexOf(idx).root ? indexOf(idx).all : idx.byId.get(id).name);
export const ORDERS = {
  bea: "Published order",
  bar: "Largest contribution",
  rate: "Fastest rate",
  change: "Largest change from previous month",
};
export const VIEWS = { bars: "Bars", months: "By month", change: "Change" };
/** Change compares a month with the one this many months earlier, or with any other ("custom"). */
export const WITH = {
  1: "Previous month",
  3: "3 months earlier",
  6: "6 months earlier",
  12: "12 months earlier",
  custom: "Custom",
};
export const CHANGE_ORDERS = { bea: "Published order", size: "Largest change" };
export const COMPARES = { none: "Nothing", core: "Core", parent: "The group above" };
export const SETTINGS = {
  index: { name: "breakdown-index", values: Object.keys(INDEXES), fallback: "pce" },
  rate: { name: "breakdown-rate", values: Object.keys(RATES), fallback: "yy" },
  bar: { name: "breakdown-bar", values: Object.keys(BARS), fallback: "contribution" },
  from: { name: "breakdown-from", values: [...INDEXES.pce.starts, ...INDEXES.cpi.starts], fallback: "1" },
  order: { name: "breakdown-order", values: Object.keys(ORDERS), fallback: "bea" },
  layout: { name: "breakdown-layout", values: ["nested", "ranked"], fallback: "nested" },
  view: { name: "breakdown-view", values: Object.keys(VIEWS), fallback: "bars" },
  compare: { name: "breakdown-compare", values: Object.keys(COMPARES), fallback: "none" },
  versus: { name: "breakdown-with", values: Object.keys(WITH), fallback: "12" },
  corder: { name: "breakdown-change-order", values: Object.keys(CHANGE_ORDERS), fallback: "bea" },
};
/** What a page needs of its table: Inflation's two indexes, or the Labor market's industries, whose
 * figures, formats and files are in breakdown-jobs.js (`own`). */
export const setup = (index) =>
  index === "jobs"
    ? { ix: jobs.JOBS, own: jobs, settings: jobs.settings(SETTINGS) }
    : { ix: INDEXES[index], own: null, settings: SETTINGS };

/** {byId, kids}: rows by id, and each row's children in BEA order. */
export function index(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kids = new Map();
  for (const r of rows) if (r.parent !== null) kids.set(r.parent, [...(kids.get(r.parent) ?? []), r.id]);
  return { byId, kids };
}

/** Why a CPI contribution is not the weight shown times the rate shown. */
export const WEIGHTS_CHANGE =
  "The contribution can differ from the weight times the rate, because BLS updates the weights every January and each month’s own weight is used.";

/** What the bar shows: the setting's value, or in Change the change in contribution between two dates. */
export const barValue = (row, s) => (s.view === "change" ? row.diff[s.rate] : row[s.bar][s.rate]);
export const rateValue = (row, s) => row.rate[s.rate];
/** The share a contribution uses: at the start of the window of the chosen rate. */
export const shareValue = (row, s) => row.share_start[s.rate];

/**
 * One scale for every visible bar, so no bar is clipped and lengths are proportional to the
 * values. Bars start at the left edge when every value is positive; room is kept on the left
 * only for negatives. Returns {zero, span}: the zero point and the scale, as fractions.
 */
export function barScale(values) {
  const vs = values.filter((v) => v !== null && v !== undefined);
  const pos = Math.max(0, ...vs);
  const neg = Math.max(0, ...vs.map((v) => -v));
  const span = pos + neg || 1;
  return { zero: neg / span, span };
}
/** Where one bar sits in its track, in percent: {left, width}. */
export function barBox(value, scale) {
  const width = (Math.abs(value) / scale.span) * 100;
  return { left: value >= 0 ? scale.zero * 100 : scale.zero * 100 - width, width };
}

/** Where a row sits, as [{id, name}] from the top, for the panel's breadcrumb. */
export function trailIds(idx, id) {
  const out = [];
  for (let r = idx.byId.get(id); r; r = r.parent === null ? null : idx.byId.get(r.parent))
    out.unshift({ id: r.id, name: r.name });
  return out;
}

/** "PCE › Core PCE › Core goods": where a row sits. */
export function trail(idx, id) {
  const out = [];
  for (let r = idx.byId.get(id); r; r = r.parent === null ? null : idx.byId.get(r.parent))
    out.unshift(r.name);
  return out;
}

/** The agency's own name for a row. */
export const official = (row) => row.bea ?? row.official ?? null;
// search finds the plain name, the agency's official name, BEA's line number or BLS's item code
const matches = (row, query) =>
  !query ||
  row.name.toLowerCase().includes(query) ||
  (official(row) ?? "").toLowerCase().includes(query) ||
  String(row.line ?? row.id).toLowerCase() === query;

function sorter(s) {
  const size = (r) => Math.abs(barValue(r, s) ?? 0);
  if (s.view === "change") return s.corder === "size" ? (a, b) => size(b) - size(a) : null;
  if (s.order === "bar") return (a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0);
  if (s.order === "rate") return (a, b) => (rateValue(b, s) ?? -Infinity) - (rateValue(a, s) ?? -Infinity);
  if (s.order === "change")
    return (a, b) => Math.abs(b.change[s.rate] ?? 0) - Math.abs(a.change[s.rate] ?? 0);
  return null; // the agency's order, as stored
}

/**
 * Rows to show: [{row, level, hasKids, open}]. Nested: the start row and the children of every
 * open row (a search opens the way to each match). Ranked: the lowest-level rows under the
 * start row, one flat list.
 */
export function visible(data, idx, s, open, query = "") {
  const q = query.trim().toLowerCase();
  const start = idx.byId.get(s.from) ?? idx.byId.get(indexOf(idx).root);
  const order = s.index === "jobs" ? jobs.sorter(s) : sorter(s);
  const sortIds = (ids) => (order ? [...ids].sort((a, b) => order(idx.byId.get(a), idx.byId.get(b))) : ids);
  if (s.layout === "ranked") {
    const leaves = [];
    const walk = (id) => {
      const k = idx.kids.get(id);
      if (!k) leaves.push(id);
      else k.forEach(walk);
    };
    walk(start.id);
    return sortIds(leaves)
      .map((id) => idx.byId.get(id))
      .filter((r) => matches(r, q))
      .map((row) => ({ row, level: 0, hasKids: false, open: false }));
  }
  // with a search, keep the rows that match and the rows on the way to them
  const keep = new Set();
  if (q) {
    const mark = (id) => {
      const row = idx.byId.get(id);
      const below = (idx.kids.get(id) ?? []).map(mark).some(Boolean);
      const hit = matches(row, q) || below;
      if (hit) keep.add(id);
      return hit;
    };
    mark(start.id);
  }
  const out = [];
  const walk = (id, level) => {
    if (q && !keep.has(id)) return;
    const row = idx.byId.get(id);
    const k = idx.kids.get(id) ?? [];
    const isOpen = q ? k.some((c) => keep.has(c)) : open.has(id);
    out.push({ row, level, hasKids: k.length > 0, open: isOpen });
    if (isOpen) sortIds(k).forEach((c) => walk(c, level + 1));
  };
  walk(start.id, 0);
  return out;
}

/** Ids opened by default: from the total, the top of the tree (food, energy's parts, core's
 * parts); from any other start, its own parts. */
export function defaultOpen(idx, from) {
  return new Set(from === indexOf(idx).root ? indexOf(idx).open : [from]);
}

/** The open rows as the address keeps them: "" for the usual ones, "all", "none", or their ids. */
export function openText(idx, from, open) {
  const same = (a) => a.size === open.size && [...a].every((id) => open.has(id));
  if (same(defaultOpen(idx, from))) return "";
  if (!open.size) return "none";
  return same(allOpen(idx, from)) ? "all" : [...open].sort().join(".");
}
export const openFrom = (idx, from, text) =>
  text === "all"
    ? allOpen(idx, from)
    : text === "none"
      ? new Set()
      : new Set(text.split(".").filter((id) => idx.kids.has(id)));

/** Every row with children under the start row. */
export function allOpen(idx, from) {
  const out = new Set();
  const walk = (id) => {
    if (idx.kids.has(id)) {
      out.add(id);
      idx.kids.get(id).forEach(walk);
    }
  };
  walk(from);
  return out;
}

/** Decimals of a rate in "By month": two on m/m, so the 0.17% reference can be told apart. */
export const monthDigits = (key) => (key === "mm" ? 2 : 1);
/** A rate as "By month" shows it. */
export const monthText = (v, key) => rate(v, monthDigits(key));

/** "By month" color, decided on the number as displayed: above the 2% reference for the rate
 * (its monthly pace for m/m), falling (below zero), or nothing in between. So 2.0 and 0.0 get
 * no color. `reference` comes from the pipeline. */
export function tone(value, reference, key) {
  if (value === null || value === undefined) return "";
  const d = monthDigits(key);
  const shown = Number(rate(value, d).replace("−", "-"));
  // `reference`: one cut point, or the three (2%, 3% and 5% a year, or their monthly paces);
  // the number as displayed is compared with each cut point as displayed
  const cuts = Array.isArray(reference) ? reference : [reference];
  const level = cuts.filter((c) => shown > Number(rate(c, d))).length;
  if (level) return level === 1 ? "above" : `above${level}`;
  if (shown < 0) return "falling";
  return "";
}

/** The cut points for one rate from a data file: its three shades, or the 2% reference alone. */
export const cutsFor = (data, key) => data.shades?.[key] ?? data.reference[key];

/** The 2% reference line's label: "2%", or "2% a year" on m/m, where it is drawn at the monthly
 * pace that compounds to 2% a year. */
export const referenceLabel = (data, key) => `${data.goal}%${key === "mm" ? " annual rate" : ""}`;

/** The by-month legend for a rate: [above, falling, between]. */
export function legend(data, key) {
  const pace =
    key === "mm"
      ? `above ${rate(data.reference.mm, 2)}% m/m, equal to an annual rate of ${data.goal}%`
      : `above ${data.goal}%`;
  return {
    above: `Prices rising ${pace}`,
    falling: "Prices falling",
    between: `No color: 0 to ${data.goal}%`,
    shades: shades(data, key),
  };
}

/** The legend's three orange shades: "Above 2%", "Above 3%", "Above 5%"; on m/m, the monthly
 * pace with its yearly rate ("Above 0.17% (2% a year)"). [{tone, text}] */
export function shades(data, key) {
  const pcts = data.shades?.percent ?? [data.goal];
  const cuts = data.shades?.[key] ?? [data.reference[key]];
  return pcts.map((p, i) => ({
    tone: i ? `above${i + 1}` : "above",
    text: key === "mm" ? `Above ${rate(cuts[i], 2)}% (${p}% annual rate)` : `Above ${p}%`,
  }));
}

/** Signed points; m/m contributions are small, so `digits` can be 3. */
const points = (v, digits = 2) => signed(v, digits);
export const digitsFor = (s) => (s.rate === "mm" ? 3 : 2);
export { points };

/** "Download this view": exactly the rows, rate and measure shown, with source and release. */
export function table(data, rows, s, meta = {}) {
  const ix = INDEXES[data.index ?? "pce"];
  const source = ix.source(data);
  return {
    name: `${ix.label}-by-category-${s.from}-${s.rate}-${s.bar}-${s.layout}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    columns: [
      "row",
      ix.agency === "BEA" ? "BEA line" : "BLS item",
      "category",
      "level",
      `${ix.agency === "BEA" ? "share of PCE" : "relative importance"} at start of ${RATES[s.rate]} window, %`,
      `${RATES[s.rate]}`,
      `${BARS[s.bar]}, pp`,
      "month",
      "source",
      "release",
    ],
    rows: rows.map(({ row, level }) => [
      row.id,
      row.line ?? (ix.agency === "BLS" ? row.id : ""),
      row.name,
      level,
      shareValue(row, s),
      rateValue(row, s),
      barValue(row, s),
      meta.month ?? data.as_of,
      source,
      meta.release ?? "",
    ]),
  };
}

/* ---- The category panel ---- */

/** Up to six parts of a row with the largest bars, for the table's bar setting. */
export function parts(idx, id, s, most = 6) {
  return (idx.kids.get(id) ?? [])
    .map((k) => idx.byId.get(k))
    .sort((a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0))
    .slice(0, most);
}

/** The row to compare with: core, or the group above; null for nothing or itself. */
export function compareWith(idx, id, choice) {
  const row = idx.byId.get(id);
  const other = choice === "core" ? indexOf(idx).core : choice === "parent" ? row.parent : null;
  return other && other !== id ? idx.byId.get(other) : null;
}

/** The first and last month in which a row has a value at one rate: the ends of its dates. */
export function panelBounds(history, rateKey) {
  const has = (v) => v !== null && v !== undefined;
  const [a, b] = [history[rateKey].findIndex(has), history[rateKey].findLastIndex(has)];
  return a < 0
    ? { first: history.months[0], last: history.months.at(-1) }
    : { first: history.months[a], last: history.months[b] };
}

/**
 * What the panel draws for a row at the table's rate, over the months `shown` ({from, to}): {title, label, kind, reference,
 * referenceLabel, points, compare}. `history` is the row's file ({months, mm, 3m, 6m, yy});
 * `other` the compared row's; `data` gives the 2% reference ({goal, reference}).
 */
export function panel(data, row, history, s, shown, other = null, otherHistory = null) {
  const { from, to } = shown;
  const pick = (h) =>
    history.months
      .map((m, i) => ({ month: m, value: h[s.rate][i] }))
      .filter((p) => p.month >= from && p.month <= to && p.value !== null);
  const broken = (points) => (s.rate !== "mm" && !s.whole ? withGaps(points) : points);
  return {
    title: `${row.name}, ${RATES[s.rate]}`,
    label: RATES[s.rate],
    kind: s.rate === "mm" ? "columns" : "line",
    reference: data.reference?.[s.rate] ?? null,
    referenceLabel: data.reference ? referenceLabel(data, s.rate) : "",
    from,
    // a line breaks at a month never published
    points: broken(pick(history)),
    compare: other && otherHistory ? { name: other.name, points: broken(pick(otherHistory)) } : null,
  };
}

/* ---- Months: any past month for the bars, any period of up to twelve months for By month ---- */

const SPAN = { mm: 1, "3m": 3, "6m": 6, yy: 12 };

/**
 * The rows at a past month, rebuilt from the history file (rates and the share of PCE spending
 * by month): the rate, the share at the start of each window, the contribution (that share times
 * the rate) and its change from the month before, for every rate. The same arithmetic as the
 * pipeline; tests compare the two.
 */
export function atMonth(rows, history, month) {
  const i = history.months.indexOf(month);
  return rows.map((r) => {
    const h = history.rows[r.id];
    if (!h || i < 0) return r;
    const at = (k, j) => (j >= 0 ? (h[k][j] ?? null) : null);
    const contribution = (k, j) => {
      // CPI contributions add up each month at its own weight: the pipeline's own values
      if (h.points) return j >= 0 ? (h.points[k][j] ?? null) : null;
      // a row that shows a published rate (core services excluding housing) contributes at ours
      const rate = h[`contribution_${k}`] ? at(`contribution_${k}`, j) : at(k, j);
      const share = at("share", j - SPAN[k]);
      return rate === null || share === null ? null : (share * rate) / 100;
    };
    const out = { ...r, share: at("share", i), rate: {}, share_start: {}, contribution: {}, change: {} };
    for (const k of Object.keys(SPAN)) {
      out.rate[k] = at(k, i);
      out.share_start[k] = at("share", i - SPAN[k]);
      out.contribution[k] = contribution(k, i);
      const before = contribution(k, i - 1);
      out.change[k] = out.contribution[k] === null || before === null ? null : out.contribution[k] - before;
    }
    return out;
  });
}

/** The months "By month" shows: from `from` to `to`, oldest first, at most twelve (the latest
 * twelve of a longer period); `months` lists every month available. */
export function monthRange(months, from, to) {
  let [a, b] = [from, to].map((m) => months.indexOf(m));
  if (b < 0) b = months.length - 1;
  if (a < 0) a = b - MAX_MONTHS + 1;
  if (a > b) [a, b] = [b, a];
  a = Math.max(a, b - MAX_MONTHS + 1, 0);
  return months.slice(a, b + 1);
}

/**
 * From and To of By month: the end just chosen stands, and the other follows when they cross or
 * are more than twelve months apart. Call the returned function on each change of a setting.
 */
export function monthEnds(state, from = "pfrom", to = "pto") {
  let last = [state[from], state[to]];
  return (months) => {
    const [a, b] = [state[from], state[to]].map((m) => months.indexOf(m));
    if (a >= 0 && b >= 0 && (a > b || b - a >= MAX_MONTHS)) {
      if (state[from] !== last[0]) state[to] = months[Math.min(a + MAX_MONTHS - 1, months.length - 1)];
      else state[from] = months[Math.max(b - MAX_MONTHS + 1, 0)];
    }
    last = [state[from], state[to]];
  };
}

/** "Download this view" for By month: one row per category, one column per month shown. */
export function monthsTable(data, rows, s, shown, values, meta = {}) {
  const ix = INDEXES[data.index ?? "pce"];
  const source = ix.source(data);
  return {
    name: `${ix.label}-by-category-${s.from}-${s.rate}-${shown[0]}-to-${shown.at(-1)}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    columns: [
      "row",
      ix.agency === "BEA" ? "BEA line" : "BLS item",
      "category",
      "level",
      ...shown.map((m) => `${RATES[s.rate]} ${m}`),
      "source",
      "release",
    ],
    rows: rows.map(({ row, level }) => [
      row.id,
      row.line ?? (ix.agency === "BLS" ? row.id : ""),
      row.name,
      level,
      ...values(row.id),
      source,
      meta.release ?? "",
    ]),
  };
}

/** Fill a legend's shade swatches: one swatch and label per shade. */
export function drawShades(holder, list) {
  if (!holder) return;
  holder.replaceChildren(
    ...list.flatMap(({ tone: t, text }) => {
      const sw = document.createElement("span");
      sw.className = `swatch tone-${t}`;
      const label = document.createElement("span");
      label.className = "legend-item";
      label.append(sw, ` ${text}`);
      return [label, " "];
    }),
  );
}

/* ---- Change: two dates side by side ---- */

/** The numbers of one month, as the page loads them: {id: {rate, share_start, contribution}}. */
export function monthNumbers(rows, history, month) {
  const tidy = (o) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === null ? null : Number(v.toFixed(10))]));
  return Object.fromEntries(
    atMonth(rows, history, month).map((r) => [
      r.id,
      { rate: tidy(r.rate), share_start: tidy(r.share_start), contribution: tidy(r.contribution) },
    ]),
  );
}
/** The rows with the numbers of `to`, those of `from` in `was`, and `diff`: the contribution at
 * `to` minus the contribution at `from`, for every rate; null when either is missing. */
export function between(rows, from, to) {
  return rows.map((r) => {
    const [was, now] = [from[r.id], to[r.id]];
    const diff = Object.fromEntries(
      Object.keys(RATES).map((k) => [
        k,
        now.contribution[k] === null || was.contribution[k] === null
          ? null
          : now.contribution[k] - was.contribution[k],
      ]),
    );
    return { ...r, ...now, was, diff };
  });
}
/** Why a month has no contributions at a rate, in the few words of a menu; "" when it has them. */
export function cannot(data, key, m) {
  if (!data.all_months.includes(m)) return m > data.as_of ? "not published yet" : "before the first month";
  if (!data.without[key].includes(m)) return "";
  const never = data.unpublished ?? {};
  const start = shift(m, -SPAN[key]);
  if (never[m]) return "not available";
  if (never[start]) return `requires ${monthName(start)}, not available`;
  return `${RATES[key]} contributions not available`;
}
/** The two dates: {from, to}. A preset counts back from `vto`. */
export const changeDates = (s) => ({
  from: s.versus === "custom" ? s.vfrom : shift(s.vto, -Number(s.versus)),
  to: s.vto,
});
/**
 * Two different dates in order, for Custom: the end just chosen stands and the other moves twelve
 * months away, or to the end of the data. `chosen` is "vfrom" or "vto".
 */
export function orderDates(months, from, to, chosen) {
  if (from < to) return { from, to };
  const [first, last] = [months[0], months.at(-1)];
  if (chosen === "vfrom" && from < last) return { from, to: shift(from, 12) > last ? last : shift(from, 12) };
  const end = to > first ? to : months[1];
  return { from: shift(end, -12) < first ? first : shift(end, -12), to: end };
}
/** "PCE y/y: 2.7% in Nov 2025, 3.8% in Oct 2026." The change is in the table's first row. */
export function changeLine(idx, s, { from, to }) {
  const root = idx.byId.get(indexOf(idx).root);
  const d = monthDigits(s.rate);
  const [a, b] = [root.was.rate[s.rate], root.rate[s.rate]];
  const at = (v, m) =>
    v === null ? `not available for ${monthName(m)}` : `${rate(v, d)}% in ${monthName(m)}`;
  return `${indexOf(idx).label} ${RATES[s.rate]}: ${at(a, from)}, ${at(b, to)}.`;
}
/** A row's parts against the row, in the change shown: null when a part has no number. */
function partsGap(idx, id, key) {
  const kids = idx.kids.get(id).map((k) => idx.byId.get(k).diff[key]);
  const whole = idx.byId.get(id).diff[key];
  return whole === null || kids.includes(null) ? null : kids.reduce((a, b) => a + b, 0) - whole;
}
/** Food, energy and core against the change in the total, and the largest gap among the other rows
 * that are open in the table (`shown`, as `visible` returns them). */
export function changeGapText(idx, s, shown) {
  const d = digitsFor(s);
  const small = 10 ** -d;
  const { root, label } = indexOf(idx);
  const kids = idx.kids.get(root).map((id) => idx.byId.get(id));
  const gap = partsGap(idx, root, s.rate);
  if (gap === null) return "";
  const total = idx.byId.get(root).diff[s.rate];
  const names = kids
    .map((r, i) => (i ? r.name[0].toLowerCase() + r.name.slice(1) : r.name))
    .map((n) => n.replace(/^core (PCE|CPI)$/, "core"));
  const out = [
    `The changes in the contributions of ${list(names.map((n, i) => (i ? n : n[0].toLowerCase() + n.slice(1))))} sum to ${points(total + gap, d)} pp, compared with ${points(total, d)} pp for ${label}, a difference of ${Math.abs(gap) < small / 2 ? `less than ${small} pp` : `${points(gap, d)} pp`}.`,
  ];
  const others = shown
    .filter((r) => r.open && r.row.id !== root)
    .map((r) => ({ name: r.row.name, gap: partsGap(idx, r.row.id, s.rate) }));
  const known = others.filter((x) => x.gap !== null).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  if (known.length) {
    const most = Math.abs(known[0].gap);
    out.push(
      most < small / 2
        ? `The components of the other categories shown sum to their total within ${small} pp.`
        : `Among the other categories shown, the largest difference between a total and the sum of its components is ${rate(most, d)} pp (${known[0].name}).`,
    );
  }
  if (known.length < others.length) out.push("Categories with a missing component are not compared.");
  return out.join(" ");
}
/** "Download this view" for Change. */
export function changeTable(data, rows, s, { from, to }, meta = {}) {
  const ix = INDEXES[data.index ?? "pce"];
  const [r, share] = [RATES[s.rate], ix.agency === "BEA" ? "share of PCE" : "relative importance"];
  return {
    name: `${ix.label}-by-category-change-${s.from}-${s.rate}-${from}-to-${to}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    columns: [
      "row",
      ix.agency === "BEA" ? "BEA line" : "BLS item",
      "category",
      "level",
      `${r} ${from}, %`,
      `${r} ${to}, %`,
      `${share} at start of ${r} window ${from}, %`,
      `${share} at start of ${r} window ${to}, %`,
      `contribution ${from}, pp`,
      `contribution ${to}, pp`,
      "change in contribution, pp",
      "source",
      "release",
    ],
    rows: rows.map(({ row, level }) => [
      row.id,
      row.line ?? (ix.agency === "BLS" ? row.id : ""),
      row.name,
      level,
      row.was.rate[s.rate],
      row.rate[s.rate],
      row.was.share_start[s.rate],
      row.share_start[s.rate],
      row.was.contribution[s.rate],
      row.contribution[s.rate],
      row.diff[s.rate],
      ix.source(data),
      meta.release ?? "",
    ]),
  };
}

/** The table’s title: what it splits, and how. `name` is the row it starts from. */
export function title(idx, s) {
  const { root, label } = indexOf(idx);
  const what = `${s.from === root ? label : startName(idx, s.from)} inflation`;
  return s.view === "change"
    ? `Change in contributions to ${s.from === root ? label : indexOf(idx).label} inflation by category${s.from === root ? "" : `: ${startName(idx, s.from)[0].toLowerCase()}${startName(idx, s.from).slice(1)}`}, ${RATES[s.rate]}`
    : `${what} by category${s.view === "months" ? " and month" : ""}, ${RATES[s.rate]}`;
}

/* ---- How far the main parts are from the total, and why a number is a dash ---- */

/** Food, energy and core against the total, at one rate: {names, sum, total, gap}, or null. */
export function mainGap(idx, key) {
  const { root } = indexOf(idx);
  const kids = idx.kids.get(root).map((id) => idx.byId.get(id));
  const values = kids.map((r) => r.contribution[key]);
  const total = idx.byId.get(root).contribution[key];
  if (total === null || values.includes(null)) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return { names: kids.map((r) => r.name), sum, total, gap: sum - total };
}
export function mainGapText(idx, s) {
  const g = mainGap(idx, s.rate);
  if (!g) return "";
  const d = digitsFor(s);
  const small = 10 ** -d;
  const names = g.names
    .map((n, i) => (i ? n[0].toLowerCase() + n.slice(1) : n))
    .map((n) => n.replace(/^core (PCE|CPI)$/, "core"));
  return `${list(names)} sum to ${points(g.sum, d)} pp, compared with ${points(g.total, d)} pp for ${indexOf(idx).label}, a difference of ${Math.abs(g.gap) < small / 2 ? `less than ${small} pp` : `${points(g.gap, d)} pp`}.`;
}

/**
 * Why a number is not shown, or "" when it is not known: `what` is "rate", "share",
 * "contribution" or "change". An item's gaps, last month and first weight come from the pipeline.
 */
export function why(data, row, key, month, what = "rate") {
  const start = shift(month, -SPAN[key]);
  if (!row.gaps) {
    // PCE has no gaps: a dash is a window that begins before this site's data
    if (!data.all_months) return "";
    const first = shift(data.all_months[0], -1);
    return (what === "change" ? shift(start, -1) : start) < first
      ? `PCE data start in ${monthName(first)}, so the ${RATES[key]} rate cannot be calculated`
      : "";
  }
  const never = data.unpublished ?? {};
  const absent = (m) => row.gaps.includes(m) || m > row.last;
  const reason = (m) =>
    never[m]
      ? `data for ${monthName(m)} are not available because of the federal government shutdown`
      : `BLS did not publish this item for ${monthName(m)}`;
  if (what !== "rate" && !row.weight_from) return "BLS publishes no weight for this item";
  if (row.last < start) return `BLS last published this item for ${monthName(row.last)}`;
  if (what === "share")
    return absent(start)
      ? reason(start)
      : start < row.weight_from
        ? `weights are available from ${monthName(row.weight_from)}`
        : `BLS published no weight for this item for ${monthName(start)}`;
  for (const m of [month, start]) {
    if (absent(m))
      return row.last < month && !never[m]
        ? `BLS last published this item for ${monthName(row.last)}`
        : reason(m);
    if (m < row.first) return `this item is published from ${monthName(row.first)}`;
    if (what !== "rate" && never[m]) return reason(m);
  }
  if (what === "rate") return "";
  if (row.withheld?.[key]?.includes(month))
    return "the calculated contribution differs from the effect BLS publishes and is not shown";
  if (start < row.weight_from) return `weights are available from ${monthName(row.weight_from)}`;
  if (what === "change") return why(data, row, key, shift(month, -1), "contribution");
  return row.gaps.some((m) => m > start && m < month)
    ? "BLS did not publish this item in every month needed"
    : "";
}
