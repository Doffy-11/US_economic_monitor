// By industry, the Labor market's side of the shared breakdown table (breakdown.js, Breakdown.astro): its
// figures, menus, formats and files. Every number shown comes from the pipeline
// (data/processed/labor/industries*.json), except Change: the difference of two published levels.
import { COMPARE } from "./compare-settings.js";
import { count, list, month, rate, shift, signed } from "./format.js";

/** The figures of an industry, as the pipeline names them. */
export const KEYS = ["lv", "share", "d1", "d3", "d12", "yy", "cy"];
export const COLORS = COMPARE.labor.colors; // by its own history, as on the Compare table

/** What the breakdown table knows of an index (breakdown-view.js, INDEXES): total nonfarm at the top, the
 * rows the table can start from, and those open at first: down to the main industries. */
export const JOBS = {
  label: "total nonfarm",
  root: "00000000",
  core: "00000000",
  starts: ["00000000", "05000000", "06000000", "08000000", "90000000"],
  open: ["00000000", "05000000", "06000000", "08000000"],
  agency: "BLS",
  all: "Total nonfarm",
};

/** The table's columns: [key, heading, full meaning, left out on phones]. Shares and contributions are in the panel
 * and the files, so that the table fits beside the open panel. */
export const COLUMNS = [
  ["lv", "Jobs", "Payroll jobs, thousands", true],
  ["d1", "1m change", "Change from the previous month, thousands", false],
  ["d3", "3m avg", "Average change per month over 3 months, thousands", true],
  ["d12", "12m avg", "Average change per month over 12 months, thousands", true],
  ["yy", "y/y, %", "Change from a year earlier, percent", false],
];
const NAMES = {
  lv: "Jobs",
  share: "Share of all jobs",
  d1: "1m change",
  d3: "3m avg",
  d12: "12m avg",
  yy: "y/y",
  cy: "Contribution to y/y",
};
export const RATES = { d1: "1m change", d3: "3m avg", d12: "12m avg", yy: "y/y" }; // By month
export const FIGURES = {
  d1: "1m change",
  d3: "3m avg",
  d12: "12m avg",
  yy: "y/y",
  lv: "Level",
  share: "Share of all jobs",
}; // the panel's chart
export const VIEWS = { bars: "One month", months: "By month", change: "Change" };
export const ORDERS = {
  bea: "Published order",
  d1: "Largest 1m change",
  d3: "Largest 3m avg",
  d12: "Largest 12m avg",
  yy: "Fastest y/y",
  cy: "Largest contribution",
};
export const COMPARES = { none: "Nothing", core: "Total nonfarm", parent: "The group above" };
/** Every setting, by its name in the address, over those of the shared table. */
export const settings = (shared) => ({
  ...shared,
  index: { name: "breakdown-index", values: ["jobs"], fallback: "jobs" },
  rate: { name: "breakdown-rate", values: Object.keys(RATES), fallback: "d1" },
  bar: { name: "breakdown-bar", values: ["cy"], fallback: "cy" },
  from: { name: "breakdown-from", values: JOBS.starts, fallback: JOBS.root },
  order: { name: "breakdown-order", values: Object.keys(ORDERS), fallback: "bea" },
  figure: { name: "breakdown-figure", values: Object.keys(FIGURES), fallback: "d1" },
});

/* ---- Numbers ---- */

const UNITS = {
  lv: " thousand",
  share: "%",
  d1: " thousand",
  d3: " thousand",
  d12: " thousand",
  yy: "%",
  cy: " pp",
};
/** A figure without its unit. Levels and monthly changes have the decimals BLS publishes for the
 * industry (some are in thousands, others in tenths of a thousand); averages have one. */
export function number(row, k, v) {
  if (v === null || v === undefined) return "–";
  if (k === "lv") return count(v, row.digits);
  if (k === "d1") return count(v, row.digits, true);
  if (k === "d3" || k === "d12") return count(v, 1, true);
  if (k === "cy") return signed(v, 2);
  return rate(v, k === "share" && Math.abs(v) < 1 ? 2 : 1);
}
export const text = (row, k, v) => (v === null || v === undefined ? "–" : `${number(row, k, v)}${UNITS[k]}`);

/** The value the rows are sorted by, and the one the bar shows. */
export const barValue = (row, s) => (s.view === "change" ? (row.diff?.lv ?? null) : row.now.cy);
/** A sorter by the menu's choice, largest first; null for the published order. */
export function sorter(s) {
  const by = (value) => (a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity);
  if (s.view === "change")
    return s.corder === "size"
      ? (a, b) => Math.abs(barValue(b, s) ?? 0) - Math.abs(barValue(a, s) ?? 0)
      : null;
  return s.order === "bea" ? null : by((r) => r.now[s.order]);
}

/** The rows at one month: `numbers` is that month's file. */
export const atMonth = (rows, numbers) => rows.map((r) => ({ ...r, now: numbers[r.id] }));
/** The rows at two dates, with the change in jobs between them, in thousands and in percent. */
export function between(rows, from, to) {
  return rows.map((r) => {
    const [was, now] = [from[r.id], to[r.id]];
    const known = was.lv !== null && now.lv !== null;
    // both are rounded to the decimals BLS publishes: their difference has no more of them
    return {
      ...r,
      was,
      now,
      diff: {
        lv: known ? Number((now.lv - was.lv).toFixed(1)) : null,
        pct: known ? 100 * (now.lv / was.lv - 1) : null,
      },
    };
  });
}

/** Why a number is missing. */
export function why(data, row, k, m) {
  const back = { d1: 1, d3: 3, d12: 12, yy: 12, cy: 12 }[k] ?? 0;
  return row.first > data.all_months[0] && shift(m, -back) < row.first
    ? `BLS publishes this industry from ${month(row.first)}`
    : "";
}

/* ---- Words ---- */

export const title = (name, s) =>
  `${s.view === "change" ? "Change in payroll employment by industry" : "Payroll employment by industry"}${name === JOBS.all ? "" : `: ${name[0].toLowerCase()}${name.slice(1)}`}${s.view === "months" ? `, ${RATES[s.rate]}` : ""}`;
export function subtitle(s, dates, period) {
  if (s.view === "change") return `Thousands of jobs, ${month(dates.from)} to ${month(dates.to)}.`;
  if (s.view === "months")
    return `${s.rate === "yy" ? "Percent" : `Thousands of jobs${s.rate === "d1" ? "" : ", average change per month"}`}, ${month(period[0])} to ${month(period.at(-1))}.`;
  return `Thousands of jobs; average changes are per month. ${month(s.month)}.`;
}
export const changeLine = (root, { from, to }) =>
  `Total nonfarm: ${text(root, "lv", root.was.lv)} jobs in ${month(from)}, ${text(root, "lv", root.now.lv)} in ${month(to)}.`;
/** The parts of the rows open in the table against the row: rounding only. */
export function gapText(idx, s, shown) {
  if (s.view === "months") return "";
  const value = (r) => (s.view === "change" ? r.diff.lv : r.now.lv);
  const gaps = shown
    .filter((r) => r.open)
    .map(({ row }) => ({ row, kids: idx.kids.get(row.id).map((id) => value(idx.byId.get(id))) }))
    .filter(({ row, kids }) => value(row) !== null && !kids.includes(null))
    .map(({ row, kids }) => ({ name: row.name, gap: kids.reduce((a, b) => a + b, 0) - value(row) }));
  const rest = shown.filter((r) => r.row.rest).map((r) => r.row.name);
  const most = [...gaps].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  return [
    most
      ? `The components of each industry shown sum to its total within ${rate(Math.max(0.1, Math.abs(most.gap)), 1)} thousand jobs, because BLS rounds each number.`
      : "",
    rest.length
      ? `${list(rest)}: author’s calculations, the industry total less the components BLS publishes.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/* ---- The panel ---- */

export function facts(data, row, s, dates) {
  if (s.view === "change")
    return [
      ...[
        [dates.from, row.was],
        [dates.to, row.now],
      ].flatMap(([m, x]) => [
        [`Jobs, ${month(m)}`, text(row, "lv", x.lv), x.lv === null ? why(data, row, "lv", m) : ""],
        [`Share of all jobs, ${month(m)}`, text(row, "share", x.share), ""],
      ]),
      ["Change in jobs", row.diff.lv === null ? "–" : `${count(row.diff.lv, row.digits, true)} thousand`, ""],
      ["Change in percent", row.diff.pct === null ? "–" : `${rate(row.diff.pct, 1)}%`, ""],
    ];
  return KEYS.map((k) => [
    NAMES[k],
    text(row, k, row.now[k]),
    row.now[k] === null ? why(data, row, k, s.month) : "",
  ]);
}
export const source = (row) =>
  row.rest
    ? "Author’s calculations: the industry total less the components BLS publishes."
    : `BLS series ${row.series}, seasonally adjusted.`;
export const partValue = (p, s) =>
  s.view === "change"
    ? p.diff.lv === null
      ? "–"
      : `${count(p.diff.lv, p.digits, true)} thousand`
    : text(p, "d1", p.now.d1);
export const partsTitle = (s) =>
  `Largest components, ${s.view === "change" ? "change in jobs" : "1m change"}`;
export function parts(idx, id, s, most = 6) {
  const size = (r) => Math.abs((s.view === "change" ? r.diff.lv : r.now.d1) ?? 0);
  return (idx.kids.get(id) ?? [])
    .map((k) => idx.byId.get(k))
    .sort((a, b) => size(b) - size(a))
    .slice(0, most);
}
/** What the panel draws: one figure over the months shown, beside another industry's y/y when asked. */
export function panel(row, history, s, { from, to }, other = null, otherHistory = null) {
  const pick = (h) =>
    history.months
      .map((m, i) => ({ month: m, value: h[s.figure][i] }))
      .filter((p) => p.month >= from && p.month <= to && p.value !== null);
  return {
    title: `${row.name}, ${FIGURES[s.figure]}`,
    label: FIGURES[s.figure],
    kind: s.figure === "d1" ? "columns" : "line",
    unit: UNITS[s.figure],
    level: s.figure === "lv" || s.figure === "share",
    write: (v) => number(row, s.figure, v),
    reference: null,
    referenceLabel: "",
    from,
    points: pick(history),
    compare: other && otherHistory ? { name: other.name, points: pick(otherHistory) } : null,
  };
}
/** How Build a chart shows the same figure. */
export const chartRate = (k) => ({ lv: "lvl", d3: "a3", d12: "a12" })[k] ?? "val";

/* ---- "Download this view" ---- */

const sourceOf = (r) =>
  r.rest
    ? "Author’s calculations: the industry total less its published components"
    : `U.S. Bureau of Labor Statistics, series ${r.series}`;
const code = (r) => (r.rest ? "" : r.id);
const name = (...parts_) => ["jobs-by-industry", ...parts_].join("-");
export function table(data, shown, s, { dates, period, values }) {
  const lead = ({ row, level }) => [code(row), row.name, level];
  const heads = ["BLS industry code", "industry", "level"];
  const tail = ({ row }) => [sourceOf(row), data.release ?? ""];
  if (s.view === "months")
    return {
      name: name(s.rate, period[0], "to", period.at(-1)),
      columns: [
        ...heads,
        ...period.map((m) => `${RATES[s.rate]} ${m}, ${s.rate === "yy" ? "%" : "thousands"}`),
        "source",
        "release",
      ],
      rows: shown.map((r) => [...lead(r), ...values(r.row.id), ...tail(r)]),
    };
  if (s.view === "change")
    return {
      name: name("change", dates.from, "to", dates.to),
      columns: [
        ...heads,
        `jobs ${dates.from}, thousands`,
        `jobs ${dates.to}, thousands`,
        `share ${dates.from}, %`,
        `share ${dates.to}, %`,
        "change, %",
        "change, thousands",
        "source",
        "release",
      ],
      rows: shown.map((r) => [
        ...lead(r),
        r.row.was.lv,
        r.row.now.lv,
        r.row.was.share,
        r.row.now.share,
        r.row.diff.pct,
        r.row.diff.lv,
        ...tail(r),
      ]),
    };
  return {
    name: name(s.month),
    columns: [
      ...heads,
      "month",
      "jobs, thousands",
      "share of all jobs, %",
      "1m change, thousands",
      "3m avg, thousands",
      "12m avg, thousands",
      "y/y, %",
      "contribution to y/y, pp",
      "source",
      "release",
    ],
    rows: shown.map((r) => [...lead(r), s.month, ...KEYS.map((k) => r.row.now[k]), ...tail(r)]),
  };
}
