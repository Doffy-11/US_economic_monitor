// Text and rows of "What moved this month", from contributions.json. Facts only.
import { inline, list, longMonth, month, points } from "./format.js";

export const label = (m) => `${m.measure} ${m.family.toUpperCase()}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const byGap = (rows) => [...rows].sort((a, b) => b.gap - a.gap);

const fact = (m) =>
  `${capital(label(m))}, ${longMonth(m.as_of)}: ${points(m.total.now)}% over one month ` +
  `(${m.groups.map((g) => `${g.tag} ${points(g.now, true)}`).join(", ")} points); ` +
  `average of the prior 12 months ${points(m.total.usual)}%.`;

export const facts = (measures) => [measures.cpi_core, measures.pce_core].map(fact).join(" ");

export const groupTitle = (m) => `Contributions to ${label(m)} by group`;
export const componentTitle = (m) => `Contributions to ${label(m)} by component`;

export const subtitle = (m) =>
  `Percentage points of the one-month change in ${label(m)}, ${month(m.as_of)}, not annualized.`;

/** How many months the averages use, and which items use fewer. */
export function averageNote(m, few) {
  const short = m.components.filter((c) => c.months < few);
  const parts = [];
  if (m.total.months < 12) parts.push(`Averages use the ${m.total.months} of the prior 12 months that have a published change.`);
  if (short.length) parts.push(`Fewer than ${few} months: ${list(short.map((c) => `${inline(c.name)} (${c.months})`))}.`);
  return parts.length ? `${parts.join(" ")} ` : "";
}

const EDGE = 6;

/** The components furthest from their averages, then one row for everything else. */
export function componentRows(m, all) {
  const rows = byGap(m.components);
  const other = { ...m.other, name: "Not published separately", marked: false, rest: true };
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
