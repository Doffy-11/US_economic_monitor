// Sentences and rows for "What moved this month", written from contributions.json.
import { inline, list, longMonth, month, points } from "./format.js";

export const label = (m) => `${m.measure} ${m.family.toUpperCase()}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** Outside its range of the prior 12 months, by enough to show at two decimals. */
export const unusual = (row) =>
  row.low !== undefined && (row.now < row.low || row.now > row.high) && Math.abs(row.gap) >= 0.005;

const byGap = (rows) => [...rows].sort((a, b) => b.gap - a.gap);

/** Up to `count` components furthest above (1) or below (-1) their average. */
export function standouts(m, wording, sign, count = 2) {
  const rows = byGap(m.components.filter((c) => c.gap * sign >= wording.notable_points));
  return (sign > 0 ? rows : rows.reverse()).slice(0, count);
}

/** "lodging and car insurance", or with a comma where a name has its own "and". */
function names(rows) {
  const text = rows.map((r) => inline(r.name));
  return text.some((t) => t.includes(" and ")) && text.length > 1 ? `${text.slice(0, -1).join(", ")}, and ${text.at(-1)}` : list(text);
}

/** -1 below, 0 in line with, 1 above the average of the prior 12 months. */
export const verdict = (m, wording) => (Math.abs(m.total.gap) < wording.ordinary_points ? 0 : Math.sign(m.total.gap));

const mix = (up, down) => `${names(up)} added more than usual, ${names(down)} less`;

function sentence(m, wording) {
  const [up, down] = [standouts(m, wording, 1), standouts(m, wording, -1)];
  const name = capital(label(m));
  const side = verdict(m, wording);
  if (side === 0) {
    const start = `${name} came in close to its recent average in ${longMonth(m.as_of)}`;
    if (up.length && down.length) return `${start}, but large moves cancelled out underneath: ${mix(up, down)}.`;
    if (up.length || down.length) return `${start}, though ${names(up.length ? up : down)} added ${up.length ? "more" : "less"} than usual.`;
    return `${start}, and no component strayed far from its average.`;
  }
  const [drivers, others] = side > 0 ? [up, down] : [down, up];
  const start = `${name} rose ${side > 0 ? "more" : "less"} than usual in ${longMonth(m.as_of)}`.replace("rose", m.total.now < 0 ? "fell, so it rose" : "rose");
  if (!drivers.length) return `${start}, with no single component behind it.`;
  return `${start}, mainly because of ${names(drivers)}${others.length ? `, partly offset by ${names(others)}` : ""}.`;
}

export function lead(measures, wording) {
  const both = [measures.cpi_core, measures.pce_core];
  const sides = both.map((m) => [standouts(m, wording, 1), standouts(m, wording, -1)]);
  const hidden = both.every((m, i) => verdict(m, wording) === 0 && sides[i][0].length && sides[i][1].length);
  if (!hidden) return both.map((m) => sentence(m, wording)).join(" ");
  const [cpi, pce] = both.map((m) => longMonth(m.as_of, false));
  return (
    `Core CPI in ${cpi} and core PCE in ${pce} both came in close to their recent averages, but large moves cancelled out underneath. ` +
    `In CPI, ${mix(...sides[0])}. In PCE, ${mix(...sides[1])}.`
  );
}

/** What lies behind the group furthest from its average: one component, or several. */
export function groupNote(m, wording) {
  const group = [...m.groups].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  if (Math.abs(group.gap) < wording.notable_points) return "";
  const sign = Math.sign(group.gap);
  const parts = byGap(m.components.filter((c) => c.group === group.name));
  const first = sign > 0 ? parts[0] : parts.at(-1);
  const owner = inline(group.name.replace(/ \(.*\)/, ""));
  const what = `${owner}’${owner.endsWith("s") ? "" : "s"} ${sign > 0 ? "excess" : "shortfall"}`;
  if (first.gap * sign >= group.gap * sign)
    return `All of ${what} came from ${inline(first.name)}. Taken together, the rest of the group added ${sign > 0 ? "no more" : "no less"} than usual.`;
  if (first.gap * sign >= (group.gap * sign) / 2) return `Most of ${what} came from ${inline(first.name)}.`;
  return `No single component explains ${what}; the largest part came from ${inline(first.name)}.`;
}

export function groupTitle(m, wording) {
  const rows = byGap(m.groups).map((g) => ({ ...g, name: g.name.replace(/ \(.*\)/, "") }));
  const above = rows.filter((g) => g.gap >= wording.notable_points);
  const below = rows.filter((g) => g.gap <= -wording.notable_points).reverse();
  const say = (list_) => list(list_.map((g, i) => (i ? inline(g.name) : g.name)));
  if (above.length && below.length) return `${say(above)} added more than usual to ${label(m)}, ${names(below)} less`;
  if (above.length) return `${say(above)} added more than usual to ${label(m)}`;
  if (below.length) return `${say(below)} added less than usual to ${label(m)}`;
  return `Every part of ${label(m)} was close to its usual contribution`;
}

export function componentTitle(m, wording) {
  const [up, down] = [standouts(m, wording, 1, 1)[0], standouts(m, wording, -1, 1)[0]];
  if (up && down) return `${up.name} added the most relative to average, ${inline(down.name)} the least`;
  if (up || down) return `${(up ?? down).name} added the ${up ? "most" : "least"} relative to average`;
  return `No component of ${label(m)} strayed far from its average`;
}

export const subtitle = (m) =>
  `Contribution to the one-month change in ${label(m)}, ${month(m.as_of)}. Percentage points, not annualized.`;

export function averageNote(m) {
  return m.total.months === 12 ? "" : `The average uses the ${m.total.months} of the prior 12 months that have a published change. `;
}

const EDGE = 6;

/** The components furthest from their averages, then one row for everything else. */
export function componentRows(m, all) {
  const rows = byGap(m.components);
  const other = { ...m.other, name: "Not published separately", rest: true };
  if (all) return [...rows, other];
  const shown = [...rows.slice(0, EDGE), ...rows.slice(-EDGE)];
  const hidden = rows.slice(EDGE, -EDGE);
  const sum = (f) => hidden.reduce((total, r) => total + r[f], other[f]);
  return [...shown, { name: `All ${hidden.length} others`, now: sum("now"), usual: sum("usual"), gap: sum("gap"), rest: true, sum: true }];
}

export const totalRow = (m) => ({ ...m.total, name: capital(label(m)), total: true });

export const readout = (r) =>
  `${r.full_name ?? r.name}: ${points(r.now)} this month, ${points(r.usual)} on average` +
  (r.low === undefined ? "." : `, between ${points(r.low)} and ${points(r.high)} over the prior 12 months.`);
