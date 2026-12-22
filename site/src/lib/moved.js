// Text and rows of "What moved this month", from contributions.json. Facts only.
import { longMonth, month, points } from "./format.js";
import { short, spelled } from "./labels.js";

export const label = (m) => `${m.measure} ${m.family.toUpperCase()}`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const byGap = (rows) => [...rows].sort((a, b) => b.gap - a.gap);

const fact = (m, i) =>
  `${capital(label(m))}, ${longMonth(m.as_of)}: ${i ? short("mm") : spelled("mm")} ${points(m.total.now)}%; ` +
  `contributions ${m.groups.map((g) => `${g.tag} ${points(g.now, true)}`).join(", ")} percentage points (pp); ` +
  `average m/m of the prior 12 months ${points(m.total.usual)}%.`;

/** The first line of the page; m/m is spelled out once. */
export const facts = (measures) => [measures.cpi_core, measures.pce_core].map(fact).join(" ");

export const groupTitle = (m) => `Contributions to ${label(m)} by group`;
export const componentTitle = (m) => `Contributions to ${label(m)} by component`;

export const subtitle = (m) => `Contributions to m/m in ${label(m)}, ${month(m.as_of)}, in pp.`;

/** Missing data in the averages, as method: how many of the prior 12 months they use. */
export function averageNote(m) {
  return m.total.months < 12 ? `Averages use the ${m.total.months} of the prior 12 months that have a published change. ` : "";
}

/** Collapsible table: items whose average uses fewer than `few` months, [name, months]. */
export const fewRows = (m, few) => m.components.filter((c) => c.months < few).map((c) => [c.name, String(c.months)]);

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
  `${r.full_name ?? r.name}: ${points(r.now)} pp of m/m this month, ${points(r.usual)} on average` +
  (r.low === undefined ? "." : `, between ${points(r.low)} and ${points(r.high)} over the prior 12 months.`);
