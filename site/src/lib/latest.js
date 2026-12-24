// The short tables of the latest figures, on the home page and the Labor market overview: the latest
// value, the month before and the year before, each measure at its own month. Built with the pages.
import { compareView, quarterLabel } from "./alternatives-view.js";
import { COMPARE } from "./compare-settings.js";
import { inline, month, rateOf, shift, shortMonth } from "./format.js";
import { cell, mainOf, reason } from "./labor-format.js";

const chart = (id, key) => `chart-builder/?chart-series=${id}*${key}`;

/** One row: `at(month)` gives a value, `write` its text, `why(month)` the reason it has none; `tip` is the
 * measure's description; `noun` and `key` name a missing value in a sentence (gaps.js). */
function row({ name, href, last, step, at, write, why, key, tip, noun = inline(name.split(",")[0]) }) {
  const quarterly = step === 3;
  const months = [last, shift(last, -step), shift(last, -12)];
  return {
    name,
    href,
    tip,
    noun,
    key,
    quarterly,
    values: months.map((m) => write(at(m))),
    long: quarterly ? quarterLabel(last) : month(last),
    short: quarterly ? quarterLabel(last) : shortMonth(last),
    missing: months.filter((m) => at(m) === null).map((m) => ({ month: m, why: why(m) })),
  };
}

/** Rows of the Labor market and of Real activity: `list` holds [series, name, Build a chart's key, the figure
 * where it is not the one people quote]. */
export function latest({ file, history }, list) {
  const byId = new Map(file.groups.flatMap((g) => g.rows).map((r) => [r.id, r]));
  return list.map(([id, name, key, figure]) => {
    const r = byId.get(id);
    const k = figure ?? mainOf(r);
    return row({
      name,
      key: k,
      tip: r.explain,
      href: chart(id, key),
      last: r.as_of,
      step: r.frequency === "quarterly" ? 3 : 1,
      at: (m) => history.rows[id][k][history.months.indexOf(m)] ?? null,
      write: (v) => cell(r, v, k),
      why: (m) => reason(r, m, k),
    });
  });
}

/** Rows of Inflation: y/y of headline and core PCE and CPI. `unpublished`: release.json's. */
export function latestRates(data, history, unpublished) {
  const alt = compareView(COMPARE.inflation);
  const byId = new Map(alt.rows(data).map((r) => [r.id, r]));
  return [
    ["pce", "Headline PCE, y/y, %"],
    ["core", "Core PCE, y/y, %"],
    ["cpi", "Headline CPI, y/y, %"],
    ["cpi_core", "Core CPI, y/y, %"],
  ].map(([id, name]) =>
    row({
      name,
      key: "yy",
      noun: id.startsWith("cpi") ? "the CPI" : "the PCE price index",
      tip: byId.get(id).explain,
      href: chart(id, "yy"),
      last: byId.get(id).as_of,
      step: 1,
      at: (m) => history.rows[id].yy[history.months.indexOf(m)] ?? null,
      write: (v) => (v === null ? "–" : rateOf("yy", v)),
      why: (m) => alt.reason(byId.get(id), m, "yy", unpublished, month),
    }),
  );
}
