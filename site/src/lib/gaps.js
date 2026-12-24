// The sentences for values that are not available, made from the reasons the data give
// (`reason` in alternatives-view.js and labor-format.js). They disappear when nothing is missing.
import { inline, list, longMonth, month, quarter } from "./format.js";

const SHORT = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [
    month(`2000-${String(i + 1).padStart(2, "0")}`).slice(0, 3),
    String(i + 1).padStart(2, "0"),
  ]),
);
const long = (name) => {
  const [a, y] = name.split(" ");
  return SHORT[a] ? longMonth(`${y}-${SHORT[a]}`) : name;
};
const capital = (s) => s[0].toUpperCase() + s.slice(1);

/** The period whose data were not collected during the shutdown, in full ("October 2025"), or null for
 * any other reason. `m`: the month of the missing value, which is that period where no other is named; a quarter
 * is not, as only some of its data were lost. */
export function lost(why, m, quarterly = false) {
  if (!why.includes("federal government shutdown")) return null;
  const named = why.match(/requires data for (\w+ \d{4})/)?.[1] ?? (quarterly ? quarter(m) : month(m));
  return /^Q/.test(named) ? null : long(named);
}
const shutdown = (period, why = "") =>
  `because data for ${period} were not ${/not published/.test(why) ? "published as a result of" : "collected during"} the federal government shutdown`;

// dashes that come with the kind of series: how each reason ends a sentence that starts "because the series is"
const KINDS = [
  [/^quarterly series, dated to/, "quarterly and dated to"],
  [/^quarterly series, with/, "quarterly and has"],
  [/^published (.+), not available for this month$/, "published $1"],
  [/^(a level .+), shown in the last column$/, "$1"],
  [/^not seasonally adjusted, y\/y only$/, "not seasonally adjusted, and only its y/y is shown"],
  [/^(?=a share of|published as)/, ""],
];
const REGULAR = /^(quarterly series, dated|published .+, not available for this month)/; // on every other month

/** What follows "is" or "are" for a reason: "not available because …". */
function because(why, m, quarterly) {
  const period = lost(why, m, quarterly);
  if (period) return `not available ${shutdown(period, why)}`;
  if (/federal government shutdown/.test(why))
    return "not available because of the federal government shutdown";
  if (/^not yet released/.test(why)) return "not yet released";
  if (/^not available before/.test(why)) return "not available because the series starts later";
  if (/^publication stopped/.test(why)) return `not available because ${why}`;
  if (/^not in the source/.test(why)) return "not published by the source";
  const kind = KINDS.find(([test]) => test.test(why));
  return kind
    ? `not available because the series is ${why.replace(...kind)}`
    : why === "not available"
      ? why
      : `not available: ${why}`;
}

/** Under a Compare table: `missing` holds each dash's [reason, month, quarterly]. */
export function dashNote(missing) {
  if (!missing.length) return "";
  const by = Map.groupBy(missing, (x) => lost(...x));
  const [period, cells] = [...by].filter(([p]) => p).sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  const most = period && cells.length > missing.length / 2;
  return `A dash marks a value that is not available${most ? `, in most cases ${shutdown(period)}` : ""}. Select a measure for the reason.`;
}

/** In a measure's panel: why each dash of its row is one. `cells`: [{ why, month, what }], `what` the
 * figure's name where the table shows several, null By month. */
export function rowNote(cells, quarterly = false) {
  const when = (m) => (quarterly && /-(03|06|09|12)$/.test(m) ? quarter(m) : month(m));
  const by = Map.groupBy(cells, (c) => because(c.why, c.month, quarterly));
  return [...by]
    .map(([text, on]) => {
      const months = [...new Set(on.map((c) => c.month))];
      const dates =
        months.length > 6
          ? `${months.length} ${quarterly ? "quarters" : "months"} from ${when(months[0])} to ${when(months.at(-1))}`
          : list(months.map(when));
      const figure = (n) => inline(n).replace(/^average per month, (\d+) months$/, "average over $1 months");
      const others = !on[0].what && REGULAR.test(on[0].why);
      const names = on[0].what
        ? list([...new Set(on.map((c) => figure(c.what)))])
        : `value${others || months.length > 1 ? "s" : ""}`;
      const many = on[0].what ? new Set(on.map((c) => c.what)).size > 1 : others || months.length > 1;
      return `The ${names} for ${others ? "the other months" : dates} ${many ? "are" : "is"} ${text}.`;
    })
    .join(" ");
}

/* ---- Under a table of latest figures ---- */

// "openings per unemployed person" and "housing starts" are plural, "saving rate" is not
const plural = (what) => /s$/.test(what.split(/ (?:per|of|in|for) /)[0]);
/** One missing value in words. `noun`: what the row measures; `key`: its figure. */
function phrase({ noun, key, quarterly }, m) {
  const when = quarterly ? quarter(m) : longMonth(m);
  if (key === "yy" || key === "d12")
    return `changes in ${noun} over the ${quarterly ? "four quarters" : "12 months"} to ${when}`;
  return key === "lv"
    ? `${noun} for ${when}`
    : `the change in ${noun.replace(/^change in /, "")} for ${when}`;
}
/** The sentences for a table's dashes, "" when no value is missing. */
export function missingNote(rows) {
  const by = new Map();
  for (const r of rows)
    for (const { month: m, why } of r.missing) {
      const text = because(why, m, r.quarterly);
      by.set(text, (by.get(text) ?? new Set()).add(phrase(r, m)));
    }
  return [...by]
    .map(([text, set]) => {
      const all = [...set];
      const subject = all.length === 1 ? all[0] : `${all.slice(0, -1).join(", ")}, and ${all.at(-1)},`;
      return ` ${capital(subject)} ${all.length > 1 || plural(all[0]) ? "are" : "is"} ${text}.`;
    })
    .join("");
}
