// Payroll jobs by industry, at build time (data/processed/labor/industries*.json, written by
// pipeline/export/labor.py): what the Labor market's breakdown pages and Build a chart need of it.
import { readJson } from "./data.js";
import { historyCuts } from "./tones.js";
import { COLORS, KEYS, RATES } from "./breakdown-jobs.js";

let cache = null;
/** {file: the list of industries, history: {months, rows: {code: {lv, share, d1, d3, d12, yy, cy}}}, moved} */
export const industries = () =>
  (cache ??= {
    file: readJson("labor/industries.json"),
    history: readJson("labor/industries_history.json"),
    moved: readJson("labor/industries_moved.json"),
  });

/** An industry's id in Build a chart: that of the Compare table where it is there too. */
export const chartId = (r) => r.alias ?? `jobs-${r.id.replaceAll("_", "-").replace(/^jobs-/, "")}`;

/* ---- By industry ---- */

/** What the page By industry carries: the list and the latest month; the rest loads on first use. */
export function payload(release) {
  const { file, history } = industries();
  return {
    index: "jobs",
    as_of: file.as_of,
    months: history.months.slice(-12),
    all_months: history.months,
    release: release.released.jobs,
    without: Object.fromEntries(Object.keys(RATES).map((k) => [k, []])), // no month lacks a number
    alias: Object.fromEntries(file.rows.map((r) => [r.id, chartId(r)])),
    rows: file.rows.map(({ rate, lv, share, cy, alias, ...r }) => ({
      ...r,
      now: { lv, share, ...rate, cy },
    })),
  };
}
/** By month: the last twelve months of every industry, and the cut points of its colors. */
export function recent() {
  const { file, history } = industries();
  return {
    months: history.months.slice(-12),
    rows: Object.fromEntries(
      file.rows.map((r) => [
        r.id,
        Object.fromEntries(KEYS.map((k) => [k, history.rows[r.id][k].slice(-12)])),
      ]),
    ),
    cuts: Object.fromEntries(
      file.rows.map((r) => [
        r.id,
        Object.fromEntries(KEYS.map((k) => [k, historyCuts(history.months, history.rows[r.id][k], COLORS)])),
      ]),
    ),
  };
}
/** One month's numbers of every industry, for Change and for a past month. */
export function monthNumbers(month) {
  const { file, history } = industries();
  const i = history.months.indexOf(month);
  return Object.fromEntries(
    file.rows.map((r) => [r.id, Object.fromEntries(KEYS.map((k) => [k, history.rows[r.id][k][i]]))]),
  );
}
/** One industry's history, for the panel. */
export const industryHistory = (id) => ({
  months: industries().history.months,
  ...industries().history.rows[id],
});

/* ---- What moved this month ---- */

/** The changes of the latest month, in the shape What moved reads. */
export function movedFile() {
  const { moved } = industries();
  const months = moved.months[moved.as_of];
  const plain = ([now, usual, gap, low, high, n, marked]) => ({
    now,
    usual,
    gap,
    ...(low === null ? {} : { low, high }),
    months: n,
    marked: Boolean(marked),
  });
  const rows = (list) =>
    list.map(([i, ...cells]) => ({
      name: moved.items[i].name,
      ...(moved.items[i].kind === "component" ? { full_name: moved.items[i].name } : {}),
      tag: moved.items[i].tag,
      ...plain(cells),
    }));
  return {
    few_months: moved.few_months,
    marker: moved.marker_jobs,
    measures: {
      jobs: {
        family: "jobs",
        measure: "jobs",
        as_of: moved.as_of,
        total: plain(months.total),
        other: plain(months.other),
        groups: rows(months.groups),
        components: rows(months.components),
      },
    },
  };
}
export const movedHistory = () => ({
  measures: { jobs: { items: industries().moved.items, months: industries().moved.months } },
});
/** The largest gains and the largest losses of the latest month, by industry, for the Overview. */
export function topChanges(most = 5) {
  const { components, total, as_of } = movedFile().measures.jobs;
  const sorted = [...components].sort((a, b) => b.now - a.now);
  return {
    as_of,
    total: total.now,
    gains: sorted.filter((r) => r.now > 0).slice(0, most),
    losses: sorted
      .filter((r) => r.now < 0)
      .slice(-most)
      .reverse(),
  };
}
/** Build a chart's id of each industry, by name, for "Add to chart". */
export const movedIds = () => ({
  jobs: Object.fromEntries(industries().file.rows.map((r) => [r.name, chartId(r)])),
});

/* ---- Files to download ---- */

const quote = (v) =>
  v === null || v === undefined
    ? ""
    : /[",\n]/.test(String(v))
      ? `"${String(v).replaceAll('"', '""')}"`
      : String(v);
const csv = (rows) => `${rows.map((r) => r.map(quote).join(",")).join("\n")}\n`;
const sourceOf = (r) =>
  r.rest
    ? "Author’s calculations: the industry total less its published components"
    : r.series
      ? `BLS series ${r.series}`
      : "Author’s calculations from BLS series";
/** Every industry and month, with every column of the table. */
export function industriesCsv() {
  const { file, history } = industries();
  const parent = new Map(file.rows.map((r) => [r.id, r]));
  return csv([
    [
      "industry",
      "BLS industry code",
      "part of",
      "month",
      "jobs, thousands",
      "share of all jobs, %",
      "1m change, thousands",
      "3m avg, thousands",
      "12m avg, thousands",
      "y/y, %",
      "contribution to y/y, pp",
      "source",
    ],
    ...file.rows.flatMap((r) =>
      history.months
        .map((m, i) => [
          r.name,
          r.rest ? "" : r.id,
          parent.get(r.parent)?.name ?? "",
          m,
          ...KEYS.map((k) => history.rows[r.id][k][i]),
          sourceOf(r),
        ])
        .filter((x) => x[4] !== null),
    ),
  ]);
}
export function movedCsv() {
  const { moved } = industries();
  return csv([
    [
      "industry",
      "group",
      "month",
      "change in jobs, thousands",
      "average of prior 12 months, thousands",
      "difference, thousands",
      "lowest of prior 12 months, thousands",
      "highest of prior 12 months, thousands",
      "months averaged",
      "marked",
    ],
    ...Object.entries(moved.months).flatMap(([m, x]) => [
      ["Total nonfarm", "", m, ...x.total],
      ...[...x.groups, ...x.components].map(([i, ...cells]) => [
        moved.items[i].name,
        moved.items[i].tag,
        m,
        ...cells,
      ]),
      ["Rounding", "", m, ...x.other],
    ]),
  ]);
}
