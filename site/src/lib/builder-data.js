// Chart builder, at build time: the catalog of every series (names, groups, valid rates, sources)
// and one small data file per series, which the page loads only when the series is chosen.
// Every number comes from data/processed; nothing is computed here.
import { origin } from "./alternatives-view.js";
import { readJson } from "./data.js";

const MONTHLY = ["mm", "3m", "6m", "yy"];
const WHY = {
  level: "not a price change: shown as published",
  bank: "not published by the source",
  quarterly: "a quarterly series",
  index: "no published price index",
  bankQuarter: "monthly series, not averaged",
  ownQuarter: "no quarterly index",
};
const UNITS = { "%": "pct", pp: "pp", index: "points" };
const TAG = { pce: "PCE", cpi: "CPI", ppi: "PPI" };

// next to core, the total is called headline
const HEADLINE = { pce: "Headline PCE", cpi: "Headline CPI" };
/** A name that says which index it belongs to: "Energy (CPI)". */
const named = (name, section) => (!TAG[section] || name.includes(TAG[section]) || /Fed\)$/.test(name) ? name : `${name} (${TAG[section]})`);

let cache = null;
function build() {
  if (cache) return cache;
  const measures = readJson("pce_alternatives.json");
  const measuresHistory = readJson("pce_alternatives_history.json");
  const tree = readJson("pce_breakdown.json");
  const treeHistory = readJson("pce_breakdown_history.json");
  const extra = readJson("chart_series.json");
  const names = new Map(tree.rows.map((r) => [r.id, r]));
  const rowOf = Object.fromEntries(Object.entries(extra.alias).map(([row, id]) => [id, row]));
  const catalog = [];
  const files = {};

  const add = (entry, history, months, kind) => {
    const more = extra.rows[entry.id];
    const has = (list) => Boolean(list?.some((v) => v !== null && v !== undefined));
    const file = {};
    const rates = {};
    if (kind === "level") {
      for (const k of [...MONTHLY, "qq", "idx"]) rates[k] = WHY.level;
      rates.val = null;
    } else {
      for (const k of MONTHLY) rates[k] = has(history[k]) ? null : entry.bank ? WHY.bank : entry.quarterly && k === "mm" ? WHY.quarterly : "not available";
      rates.idx = more ? null : entry.bank ? WHY.bank : WHY.index;
      rates.qq = more ? null : entry.bank ? WHY.bankQuarter : WHY.ownQuarter;
    }
    // months from the first to the last with any value
    const keep = months.map((_, i) => MONTHLY.some((k) => (history[k]?.[i] ?? null) !== null));
    const [a, b] = [keep.indexOf(true), keep.lastIndexOf(true)];
    file.from = months[a];
    if (kind === "level") file.val = history.yy.slice(a, b + 1);
    else for (const k of MONTHLY) if (rates[k] === null) file[k] = history[k].slice(a, b + 1);
    if (more) Object.assign(file, { level_from: more.from, level: more.level, q_from: more.q_from, q_level: more.q_level, qq: more.qq, q_yy: more.yy });
    files[entry.id] = file;
    catalog.push({ ...entry, first: months[a], last: months[b], rates });
  };

  const only = (g) => measures.groups.filter((x) => x.section === g.section).length === 1;
  for (const g of measures.groups) {
    for (const r of g.rows) {
      const kind = r.unit === "rate" ? "rate" : "level";
      const from = origin(r, measures.publishers);
      const row = names.get(rowOf[r.id]);
      add({
        id: r.id, name: HEADLINE[r.id] ?? named(r.name, g.section), group: only(g) ? measures.sections[g.section] : `${measures.sections[g.section]}: ${g.label}`, explain: r.explain,
        words: [row?.bea, row?.name].filter(Boolean).join(" "), family: r.family, quarterly: r.frequency === "quarterly" || undefined,
        // what the values are, so that only like is drawn with like
        unit: r.unit === "share" ? "share" : r.publisher === "atlanta_bie" ? "cost" : r.unit === "level" ? UNITS[r.unit_label] : "pct",
        digits: r.unit === "level" ? r.digits : undefined, bank: r.publisher ? true : undefined,
        source: r.source, origin: from.text, anchor: from.anchor, credit: r.credit, retrieved: r.credit ? r.retrieved : undefined,
        stale: r.status === "stale" || undefined, to_date: r.to_date ? r.through : undefined,
      }, measuresHistory.rows[r.id], measuresHistory.months, kind);
    }
  }
  for (const r of tree.rows) {
    if (extra.alias[r.id]) continue; // listed above as a measure
    const top = [];
    for (let p = r.parent === null ? null : names.get(r.parent); p && p.parent !== null; p = p.parent === null ? null : names.get(p.parent)) top.unshift(p.name);
    add({
      id: `pce-${r.id}`, name: named(r.name, "pce"), group: `PCE categories: ${top[0] === "Core PCE" ? top[1] ?? "Core PCE" : top[0] ?? r.name}`,
      explain: top.length ? `In ${top.join(" › ")}` : "", words: [r.bea, `line ${r.line}`].join(" "), family: "pce", unit: "pct",
      source: `BEA Table ${tree.tables.prices}, line ${r.line}`, origin: "Published by the U.S. Bureau of Economic Analysis", anchor: "data-sources",
    }, treeHistory.rows[r.id], treeHistory.months, "rate");
  }
  cache = { catalog, files, alias: extra.alias, goal: tree.goal, pace: tree.reference.mm };
  return cache;
}

export const catalog = () => build().catalog;
/** The id of each category by its agency's name, for "Add to chart" on What moved: {pce: {name: id}}. */
export function catalogIds() {
  const { alias } = build();
  return { pce: Object.fromEntries(readJson("pce_breakdown.json").rows.map((r) => [r.bea, alias[r.id] ?? `pce-${r.id}`])) };
}
export const files = () => build().files;
export const settings = () => ({ alias: build().alias, goal: build().goal, pace: build().pace });
