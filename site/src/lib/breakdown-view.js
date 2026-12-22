// PCE breakdown page: which rows show, in what order, and the text around the table.
// Pure functions of pce_breakdown.json and the settings. The browser computes no new numbers:
// every value shown comes from the pipeline (AGENTS.md rule 9).
import { longMonth, month, rate } from "./format.js";

export const RATES = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
export const BARS = { above: "Contribution above normal", contribution: "Contribution", difference: "Difference from normal" };
export const STARTS = { 1: "All PCE", 73: "Food and drink at home", 371: "Energy", 375: "Core goods", 153: "Housing", xh: "Core services excluding housing" };
export const ORDERS = { bea: "BEA order", bar: "Largest bar", rate: "Fastest rate" };
export const SETTINGS = {
  rate: { name: "breakdown-rate", values: Object.keys(RATES), fallback: "yy" },
  bar: { name: "breakdown-bar", values: Object.keys(BARS), fallback: "above" },
  from: { name: "breakdown-from", values: Object.keys(STARTS), fallback: "1" },
  order: { name: "breakdown-order", values: Object.keys(ORDERS), fallback: "bea" },
  layout: { name: "breakdown-layout", values: ["nested", "ranked"], fallback: "nested" },
  view: { name: "breakdown-view", values: ["bars", "months"], fallback: "bars" },
};

/** {byId, kids}: rows by id, and each row's children in BEA order. */
export function index(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const kids = new Map();
  for (const r of rows) if (r.parent !== null) kids.set(r.parent, [...(kids.get(r.parent) ?? []), r.id]);
  return { byId, kids };
}

export const barValue = (row, s) => row[s.bar][s.rate];
export const rateValue = (row, s) => row.rate[s.rate];

/** "PCE › Core PCE › Core goods": where a row sits. */
export function trail(idx, id) {
  const out = [];
  for (let r = idx.byId.get(id); r; r = r.parent === null ? null : idx.byId.get(r.parent)) out.unshift(r.name);
  return out;
}

const matches = (row, query) => !query || row.name.toLowerCase().includes(query) || String(row.line ?? "") === query;

function sorter(s) {
  if (s.order === "bar") return (a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0);
  if (s.order === "rate") return (a, b) => (rateValue(b, s) ?? -Infinity) - (rateValue(a, s) ?? -Infinity);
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

/** "By month" colour: above or below the row's own normal, or nothing when close to it. */
export function tone(value, normal, key) {
  if (value === null || value === undefined || normal === null || normal === undefined) return "";
  const near = key === "mm" ? 0.05 : 0.5; // percentage points
  if (value - normal > near) return "above";
  if (normal - value > near) return "below";
  return "";
}

export const nearLabel = (key) => (key === "mm" ? "0.05" : "0.5");

/** Plain sentences on the start row and its parts, for the settings. Facts only. */
export function reading(data, idx, s) {
  const start = idx.byId.get(s.from);
  const label = RATES[s.rate];
  const name = start.id === "1" ? "PCE prices" : `${lower(start.name)} prices`;
  const word = (v) => (v === null || v === undefined ? "had no published change" : Math.abs(v) < 0.05 ? "were unchanged" : `${v > 0 ? "rose" : "fell"} ${rate(Math.abs(v))}%`);
  const out = [`In ${longMonth(data.as_of)}, ${name} ${word(rateValue(start, s))} (${label}); the ${data.normal_years.join(" to ")} normal is ${rate(start.normals[s.rate])}%.`];
  const parts = (idx.kids.get(start.id) ?? []).map((id) => idx.byId.get(id));
  if (parts.length) {
    const what = s.bar === "difference" ? "differed from its own normal by" : s.bar === "contribution" ? "contributed" : "contributed, above its own normal,";
    const unit = s.bar === "difference" ? "points" : "percentage points of PCE";
    out.push(`By part, ${parts.map((p) => `${lower(p.name)} ${what} ${points(barValue(p, s))}`).join("; ")} ${unit}.`);
  }
  return out;
}

/** Lower-case the first letter in running text, unless the word is an acronym ("PCE"). */
const lower = (name) => (/^[A-Z]{2}/.test(name) ? name : name[0].toLowerCase() + name.slice(1));

const points = (v) => (v === null || v === undefined ? "–" : `${v < 0 ? "−" : v > 0 ? "+" : ""}${Math.abs(v).toFixed(2)}`);
export { points };

/** "Download this view": exactly the rows, rate and measure shown. */
export function table(data, rows, s) {
  return {
    name: `pce-breakdown-${s.from}-${s.rate}-${s.bar}-${s.layout}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    columns: ["row", "BEA line", "category", "level", "share of PCE, %", `${RATES[s.rate]}`, `normal ${RATES[s.rate]}`, `${BARS[s.bar]}${s.bar === "difference" ? ", points" : ", pp"}`],
    rows: rows.map(({ row, level }) => [row.id, row.line ?? "", row.name, level, row.share, rateValue(row, s), row.normals[s.rate], barValue(row, s)]),
  };
}

/** Months of the "by month" view, as short labels. */
export const monthLabels = (data) => data.months.map((m) => month(m));
