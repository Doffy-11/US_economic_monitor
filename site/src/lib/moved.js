// Text and rows of "What moved this month", from contributions.json. Facts only.
import { longMonth, month, points, shift } from "./format.js";
import { short, spelled } from "./labels.js";
import { MOVED, settingsOf } from "./moved-settings.js";

export const label = (m) => `${m.measure} ${m.family.toUpperCase()}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const byGap = (rows) => [...rows].sort((a, b) => b.gap - a.gap);

const fact = (m, i) =>
  `${capital(label(m))}, ${longMonth(m.as_of)}: ${i ? short("mm") : spelled("mm")} ${points(m.total.now)}%; ` +
  `contributions ${m.groups.map((g) => `${g.tag} ${points(g.now, true)}`).join(", ")} percentage points (pp); ` +
  `average m/m of the previous 12 months ${points(m.total.usual)}%.`;

/** The first line of the page; m/m is spelled out once. */
export const facts = (measures) => [measures.cpi_core, measures.pce_core].map(fact).join(" ");

export const componentTitle = (m) => settingsOf(m).title(m);

export const subtitle = (m) => settingsOf(m).subtitle(m, month(m.as_of));

/** Missing data in the averages, as method: how many of the prior 12 months they use. */
export function averageNote(m) {
  return m.total.months < 12
    ? `Averages cover the ${m.total.months} of the previous 12 months for which data are available. `
    : "";
}

/** Collapsible table: items whose average uses fewer than `few` months, [name, months]. */
export const fewRows = (m, few) =>
  m.components.filter((c) => c.months < few).map((c) => [c.name, String(c.months)]);

const EDGE = 6;

/** The components furthest from their averages, then one row for everything else. */
export function componentRows(m, all) {
  const rows = byGap(m.components);
  const other = { ...m.other, name: settingsOf(m).other, marked: false, rest: true };
  if (all) return [...rows, other];
  const shown = [...rows.slice(0, EDGE), ...rows.slice(-EDGE)];
  const hidden = rows.slice(EDGE, -EDGE);
  const sum = (f) => hidden.reduce((total, r) => total + r[f], other[f]);
  return [
    ...shown,
    {
      name: `All ${hidden.length} others`,
      now: sum("now"),
      usual: sum("usual"),
      gap: sum("gap"),
      rest: true,
      sum: true,
    },
  ];
}

export const totalRow = (m) => ({ ...m.total, name: settingsOf(m).total(m), total: true });

export const readout = (r, s = MOVED.inflation) =>
  `${r.full_name ?? r.name}: ${s.readout(r.now)} this month, ${s.number(r.usual)} on average` +
  (r.low === undefined
    ? "."
    : `, between ${s.number(r.low)} and ${s.number(r.high)} over the previous 12 months.`) +
  (s.extra?.(r) ?? "");

/* ---- What moved this month page: month, sort, group filter, history ---- */

export const SORTS = MOVED.inflation.sorts;

/** One month of contributions_history.json in the shape of contributions.json's measure. */
export function fromHistory(history, key, monthKey, base) {
  const h = history.measures[key];
  const row = h.months[monthKey];
  if (!row) return null;
  const unpack = ([i, now, usual, gap, low, high, months, marked, real, price]) => {
    const item = h.items[i];
    return {
      name: item.name,
      ...(item.kind === "component" ? { full_name: item.full_name } : {}),
      tag: item.tag,
      now,
      usual,
      gap,
      low,
      high,
      months,
      marked: Boolean(marked),
      ...(real === undefined ? {} : { real, price }),
    };
  };
  const plain = ([now, usual, gap, low, high, months, marked, real, price]) => ({
    now,
    usual,
    gap,
    low,
    high,
    months,
    marked: Boolean(marked),
    ...(real === undefined ? {} : { real, price }),
  });
  return {
    ...base,
    as_of: monthKey,
    total: plain(row.total),
    other: plain(row.other),
    groups: row.groups.map(unpack),
    components: row.components.map(unpack),
  };
}

/** Components for the chart: filtered to a group, sorted; with no filter and no "all", the largest differences. */
export function chartRows(m, { group = "all", sort = "gap", all = false } = {}) {
  const order = {
    gap: (a, b) => b.gap - a.gap,
    now: (a, b) => b.now - a.now,
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  if (group !== "all") return [...m.components.filter((c) => c.tag === group)].sort(order);
  const rows = componentRows(m, all);
  const rest = rows.filter((r) => r.rest);
  return [...rows.filter((r) => !r.rest).sort(order), ...rest];
}

/** Category history panel: [month, contribution, average, marked] for one item, oldest first. */
export function itemHistory(history, key, fullName) {
  const h = history.measures[key];
  const i = h.items.findIndex((it) => (it.full_name ?? it.name) === fullName);
  if (i < 0) return [];
  // every month from the first to the last, so a month never published shows as a gap
  const keys = Object.keys(h.months).sort();
  const all = [];
  for (let k = keys[0]; k <= keys.at(-1); k = shift(k, 1)) all.push(k);
  return all.map((monthKey) => {
    const row = h.months[monthKey];
    const cell = row && [...row.components, ...row.groups].find((c) => c[0] === i);
    return {
      month: monthKey,
      now: cell ? cell[1] : null,
      usual: cell ? cell[2] : null,
      marked: cell ? Boolean(cell[7]) : false,
    };
  });
}

/** The Item menu: each component's short name as in the chart (with its group when two share
 * one), sorted by it, and BEA's full name, which identifies it. [{short, full}] */
export function itemChoices(components) {
  const count = new Map();
  for (const c of components) count.set(c.name, (count.get(c.name) ?? 0) + 1);
  return components
    .map((c) => ({ short: count.get(c.name) > 1 ? `${c.name} (${c.tag})` : c.name, full: c.full_name }))
    .sort((a, b) => a.short.localeCompare(b.short));
}
