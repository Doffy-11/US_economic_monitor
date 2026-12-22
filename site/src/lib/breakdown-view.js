// PCE breakdown page: which rows show, in what order, and the text around the table.
// Pure functions of pce_breakdown.json and the settings. The browser computes no new numbers:
// every value shown comes from the pipeline (AGENTS.md rule 9).
import { rate, signed } from "./format.js";

/** "By month" shows at most this many months. */
export const MAX_MONTHS = 12;
export const RATES = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
export const BARS = { contribution: "Contribution", change: "Change from last month" };
// Rows the table can start from; their names come from the data.
export const STARTS = ["1", "73", "371", "375", "153", "xh"];
export const startName = (idx, id) => (id === "1" ? "All PCE" : idx.byId.get(id).name);
export const ORDERS = { bea: "BEA order", bar: "Largest bar", rate: "Fastest rate", change: "Largest change from last month" };
// An array, not an object: a numeric key ("2016") would be listed first.
export const RANGES = [["2y", "2 years"], ["5y", "5 years"], ["2016", "Since 2016"], ["all", "All"]];
export const COMPARES = { none: "Nothing", core: "Core PCE", parent: "The group above" };
export const SETTINGS = {
  rate: { name: "breakdown-rate", values: Object.keys(RATES), fallback: "yy" },
  bar: { name: "breakdown-bar", values: Object.keys(BARS), fallback: "contribution" },
  from: { name: "breakdown-from", values: STARTS, fallback: "1" },
  order: { name: "breakdown-order", values: Object.keys(ORDERS), fallback: "bea" },
  layout: { name: "breakdown-layout", values: ["nested", "ranked"], fallback: "nested" },
  view: { name: "breakdown-view", values: ["bars", "months"], fallback: "bars" },
  compare: { name: "breakdown-compare", values: Object.keys(COMPARES), fallback: "none" },
};

/** The panel's period: chosen by the reader, or 2 years for m/m and 5 years for the others. */
export const defaultRange = (rateKey) => (rateKey === "mm" ? "2y" : "5y");

/** {byId, kids}: rows by id, and each row's children in BEA order. */
export function index(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kids = new Map();
  for (const r of rows) if (r.parent !== null) kids.set(r.parent, [...(kids.get(r.parent) ?? []), r.id]);
  return { byId, kids };
}

export const barValue = (row, s) => row[s.bar][s.rate];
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
  return { left: (value >= 0 ? scale.zero * 100 : scale.zero * 100 - width), width };
}

/** Where a row sits, as [{id, name}] from the top, for the panel's breadcrumb. */
export function trailIds(idx, id) {
  const out = [];
  for (let r = idx.byId.get(id); r; r = r.parent === null ? null : idx.byId.get(r.parent)) out.unshift({ id: r.id, name: r.name });
  return out;
}

/** "PCE › Core PCE › Core goods": where a row sits. */
export function trail(idx, id) {
  const out = [];
  for (let r = idx.byId.get(id); r; r = r.parent === null ? null : idx.byId.get(r.parent)) out.unshift(r.name);
  return out;
}

// search finds the plain name, BEA's official name, or the line number
const matches = (row, query) => !query || row.name.toLowerCase().includes(query) || (row.bea ?? "").toLowerCase().includes(query) || String(row.line ?? "") === query;

function sorter(s) {
  if (s.order === "bar") return (a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0);
  if (s.order === "rate") return (a, b) => (rateValue(b, s) ?? -Infinity) - (rateValue(a, s) ?? -Infinity);
  if (s.order === "change") return (a, b) => Math.abs(b.change[s.rate] ?? 0) - Math.abs(a.change[s.rate] ?? 0);
  return null; // BEA order, as stored
}

/**
 * Rows to show: [{row, level, hasKids, open}]. Nested: the start row and the children of every
 * open row (a search opens the way to each match). Ranked: the lowest-level rows under the
 * start row, one flat list.
 */
export function visible(data, idx, s, open, query = "") {
  const q = query.trim().toLowerCase();
  const start = idx.byId.get(s.from) ?? idx.byId.get("1");
  const order = sorter(s);
  const sortIds = (ids) => (order ? [...ids].sort((a, b) => order(idx.byId.get(a), idx.byId.get(b))) : ids);
  if (s.layout === "ranked") {
    const leaves = [];
    const walk = (id) => {
      const k = idx.kids.get(id);
      if (!k) leaves.push(id);
      else k.forEach(walk);
    };
    walk(start.id);
    return sortIds(leaves).map((id) => idx.byId.get(id)).filter((r) => matches(r, q)).map((row) => ({ row, level: 0, hasKids: false, open: false }));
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

/** Ids opened by default: from all PCE, the top of the tree (food, energy's two parts, core's
 * three parts); from any other start, its own parts. */
export function defaultOpen(idx, from) {
  return new Set(from === "1" ? ["1", "371", "374"] : [from]);
}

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
export const referenceLabel = (data, key) => `${data.goal}%${key === "mm" ? " a year" : ""}`;

/** The by-month legend for a rate: [above, falling, between]. */
export function legend(data, key) {
  const pace = key === "mm" ? `above ${rate(data.reference.mm, 2)}% m/m, the monthly pace of ${data.goal}% a year` : `above ${data.goal}%`;
  return { above: `Prices rising ${pace}`, falling: "Prices falling", between: `No color: 0 to ${data.goal}%`, shades: shades(data, key) };
}

/** The legend's three orange shades: "Above 2%", "Above 3%", "Above 5%"; on m/m, the monthly
 * pace with its yearly rate ("Above 0.17% (2% a year)"). [{tone, text}] */
export function shades(data, key) {
  const pcts = data.shades?.percent ?? [data.goal];
  const cuts = data.shades?.[key] ?? [data.reference[key]];
  return pcts.map((p, i) => ({ tone: i ? `above${i + 1}` : "above", text: key === "mm" ? `Above ${rate(cuts[i], 2)}% (${p}% a year)` : `Above ${p}%` }));
}

/** Signed points; m/m contributions are small, so `digits` can be 3. */
const points = (v, digits = 2) => signed(v, digits);
export const digitsFor = (s) => (s.rate === "mm" ? 3 : 2);
export { points };

/** "Download this view": exactly the rows, rate and measure shown, with source and release. */
export function table(data, rows, s, meta = {}) {
  const source = `U.S. Bureau of Economic Analysis, Tables ${data.tables.prices} and ${data.tables.spending}; our calculation`;
  return {
    name: `pce-breakdown-${s.from}-${s.rate}-${s.bar}-${s.layout}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    columns: ["row", "BEA line", "category", "level", `share of PCE at start of ${RATES[s.rate]} window, %`, `${RATES[s.rate]}`, `${BARS[s.bar]}, pp`, "month", "source", "release"],
    rows: rows.map(({ row, level }) => [row.id, row.line ?? "", row.name, level, shareValue(row, s), rateValue(row, s), barValue(row, s),
      meta.month ?? data.as_of, source, meta.release ?? ""]),
  };
}

/* ---- The category panel ---- */

/** Up to six parts of a row with the largest bars, for the table's bar setting. */
export function parts(idx, id, s, most = 6) {
  return (idx.kids.get(id) ?? []).map((k) => idx.byId.get(k))
    .sort((a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0)).slice(0, most);
}

/** The row to compare with: core PCE, or the group above; null for nothing or itself. */
export function compareWith(idx, id, choice) {
  const row = idx.byId.get(id);
  const other = choice === "core" ? "374" : choice === "parent" ? row.parent : null;
  return other && other !== id ? idx.byId.get(other) : null;
}

/** First month of the panel's period, given the newest month. */
export function rangeStart(range, months) {
  const last = months.at(-1);
  const back = { "2y": 24, "5y": 60 }[range];
  if (back) {
    const [y, m] = last.split("-").map(Number);
    const t = y * 12 + m - 1 - back + 1;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  }
  return range === "2016" ? "2016-01" : months[0];
}

/**
 * What the panel draws for a row at the table's rate: {title, label, kind, reference,
 * referenceLabel, points, compare}. `history` is the row's file ({months, mm, 3m, 6m, yy});
 * `other` the compared row's; `data` gives the 2% reference ({goal, reference}).
 */
export function panel(data, row, history, s, range, other = null, otherHistory = null) {
  const from = rangeStart(range, history.months);
  const pick = (h) => history.months.map((m, i) => ({ month: m, value: h[s.rate][i] })).filter((p) => p.month >= from && p.value !== null);
  return {
    title: `${row.name}: ${RATES[s.rate]}`,
    label: RATES[s.rate],
    kind: s.rate === "mm" ? "columns" : "line",
    reference: data.reference[s.rate],
    referenceLabel: referenceLabel(data, s.rate),
    from,
    points: pick(history),
    compare: other && otherHistory ? { name: other.name, points: pick(otherHistory) } : null,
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

/** "Download this view" for By month: one row per category, one column per month shown. */
export function monthsTable(data, rows, s, shown, values, meta = {}) {
  const source = `U.S. Bureau of Economic Analysis, Tables ${data.tables.prices} and ${data.tables.spending}; our calculation`;
  return {
    name: `pce-breakdown-${s.from}-${s.rate}-${shown[0]}-to-${shown.at(-1)}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    columns: ["row", "BEA line", "category", "level", ...shown.map((m) => `${RATES[s.rate]} ${m}`), "source", "release"],
    rows: rows.map(({ row, level }) => [row.id, row.line ?? "", row.name, level, ...values(row.id), source, meta.release ?? ""]),
  };
}

/** Fill a legend's shade swatches: one swatch and label per shade. */
export function drawShades(holder, list) {
  if (!holder) return;
  holder.replaceChildren(...list.flatMap(({ tone: t, text }) => {
    const sw = document.createElement("span");
    sw.className = `swatch tone-${t}`;
    const label = document.createElement("span");
    label.className = "legend-item";
    label.append(sw, ` ${text}`);
    return [label, " "];
  }));
}
