// The Compare tables: the table, its sorting and the CSV; and "Make your own inflation measure". What differs between
// the monitors is in compare-settings.js: compareView(settings) gives a monitor's functions.
// "Make your own" uses the pipeline's arithmetic (pipeline/measures/alternatives.py): start from
// published PCE, or PCE excluding food, energy or both when those are left out, then take the
// other ticked categories out by spending share at the start of each window. Tests check it
// gives the pipeline's numbers (AGENTS.md rule 9).
import { quarter, shift, shortMonth } from "./format.js";
import { lacking } from "./labor-format.js";
import { statusOf } from "./status.js";

/* ---- Make your own (Inflation only) ---- */

const ANNUALIZED = { 3: true, 6: true };
const KEY = { 1: "mm", 3: "3m", 6: "6m", 12: "yy" };
const asRate = (change, h) =>
  change === null ? null : ANNUALIZED[h] ? ((1 + change) ** (12 / h) - 1) * 100 : change * 100;

/** Below this share of spending (0.01%), what is left is rounding, not a measure. */
const LEFT_AT_LEAST = 1e-4;
/** Change of `base` without the parts: parts are [share of base at the start, change]. Null when
 * the parts are all of it. */
export function leaveOut(whole, parts) {
  const taken = parts.reduce((s, [w]) => s + w, 0);
  if (1 - taken < LEFT_AT_LEAST) return null;
  return (whole - parts.reduce((s, [w, c]) => s + w * c, 0)) / (1 - taken);
}

/** The starting point and the lines still to take out, for a set of left-out ids. */
export function baseFor(custom, outs) {
  const ids = [...outs].map(String);
  const big = ["73", "371"].filter((k) => ids.includes(k));
  const base = String(custom.bases[big.join(",")]);
  return { base, rest: ids.filter((k) => !big.includes(k)) };
}

/** One window: the change of the custom measure, or null when an input is missing. */
function windowChange(custom, base, rest, w) {
  const [spendBase, changeBase] = custom.items[base][w];
  if (spendBase === null || changeBase === null || !spendBase) return null;
  const parts = [];
  for (const id of rest) {
    const [spend, change] = custom.items[id][w];
    if (spend === null || change === null) return null;
    parts.push([((custom.signs[id] ?? 1) * spend) / spendBase, change]);
  }
  return leaveOut(changeBase, parts);
}

/** {base, rest, rate: {mm, 3m, 6m, yy}} of PCE with the `outs` categories left out. */
export function custom(customData, outs) {
  const { base, rest } = baseFor(customData, outs);
  const out = { base, rest, rate: {} };
  customData.windows.forEach(([, h], w) => {
    out.rate[KEY[h]] = asRate(windowChange(customData, base, rest, w), h);
  });
  return out;
}

/** Make your own: your measure minus core PCE at each rate, in percentage points, from full
 * precision (rounded once, on the page). Null where either is missing. */
export const difference = (mine, core) =>
  Object.fromEntries(
    Object.values(KEY).map((k) => [
      k,
      mine[k] === null || mine[k] === undefined || core[k] === null || core[k] === undefined
        ? null
        : mine[k] - core[k],
    ]),
  );

/* ---- The table ---- */

/** Every row, with its group and section, in page order. */
export const rows = (data) =>
  data.groups.flatMap((g) =>
    g.rows.map((r) => ({ ...r, group: g.id, groupLabel: g.label, section: g.section })),
  );

/** Sections that hold at least one row, in order: [{id, label}]. Empty ones are left out. */
export const sections = (data) =>
  Object.entries(data.sections ?? {})
    .filter(([id]) => data.groups.some((g) => g.section === id && g.rows.length))
    .map(([id, label]) => ({ id, label }));

/* ---- The month a value is for, and whether it is final ---- */

/** "to date", "preliminary" or "" for a row's value at a month. */
export const statusAt = (r, month) => statusOf(r, r.as_of, month);
/**
 * The Month column and the file, for a row at the month chosen (null: its own latest month):
 * {month: "2026-11", "Q3 2026" or null, text: "Nov 26", "Q3 2026" or "–", status, latest}. A row
 * with no value has no month; `latest` names its own latest one when its data end earlier.
 */
export function dated(r, chosen = null) {
  const quarterly = r.frequency === "quarterly";
  const name = (m) => (quarterly ? quarterLabel(m) : shortMonth(m));
  const at = chosen ?? r.as_of ?? null;
  if (!at || (chosen && Object.values(r.rate).every((v) => v === null || v === undefined)))
    return {
      month: null,
      text: "–",
      status: "",
      latest: chosen && r.as_of && r.as_of < chosen ? `latest ${name(r.as_of)}` : "",
    };
  return { month: quarterly ? quarterLabel(at) : at, text: name(at), status: statusAt(r, at), latest: "" };
}

/** One measure's values over some months, at one rate. */
export const monthValues = (history, id, key, months) =>
  months.map((m) => {
    const i = history.months.indexOf(m);
    return i < 0 ? null : (history.rows[id]?.[key]?.[i] ?? null);
  });

const back = (key, by) => {
  const t = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 - by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};
/** A reason that comes with the kind of series rather than with a gap in the data. */
export const structural = (why) =>
  why.startsWith("a share of") ||
  why.startsWith("quarterly series") ||
  why.startsWith("a level") ||
  why.startsWith("published ") ||
  why.startsWith("not in the") ||
  why.startsWith("not seasonally adjusted, y/y");

/** The month, the status and, for a month chosen, the latest month the table names instead. */
function datedCells(r, chosen) {
  const d = dated(r, chosen);
  return [
    d.month,
    d.status,
    ...(chosen ? [d.latest ? (r.frequency === "quarterly" ? quarterLabel(r.as_of) : r.as_of) : null] : []),
  ];
}

/* ---- Two levels that open and close: main groups (sections) and their subheadings (groups).
   Each main group keeps one or two key rows in view, also while it is closed ---- */

const list_ = (text) => new Set(text.split(".").filter(Boolean));
/** The subheadings of each main group: {section: [group]}, those with a row beyond the key rows. */
function subheadings(data) {
  const out = {};
  for (const g of data.groups) if (restOf(data, g).length) (out[g.section] ??= []).push(g);
  return out;
}
const restOf = (data, g) => g.rows.filter((r) => !data.key_rows[g.section]?.includes(r.id));
/** Whether a main group has more to show than its key rows. */
export const hasMore = (data, section) => Boolean(subheadings(data)[section]);
/** A main group with one subheading shows its rows without that subheading. */
const isSingle = (data, section) =>
  data.groups.filter((g) => g.section === section && g.rows.length).length === 1;

/** What the reader opened: {sections, groups}, two sets of ids. Nothing at first. */
export const nothingOpen = () => ({ sections: new Set(), groups: new Set() });
export function everythingOpen(data) {
  const subs = subheadings(data);
  const sections = Object.keys(subs);
  return {
    sections: new Set(sections),
    groups: new Set(sections.filter((s) => !isSingle(data, s)).flatMap((s) => subs[s].map((g) => g.id))),
  };
}
/** The address value: "none", "all", or the ids that are open, joined by dots. */
export function encodeOpen(data, open) {
  const all = everythingOpen(data);
  const ids = [...open.sections, ...open.groups].sort();
  if (!ids.length) return "none";
  return ids.length === all.sections.size + all.groups.size ? "all" : ids.join(".");
}
export function decodeOpen(data, text) {
  if (text === "all") return everythingOpen(data);
  const all = everythingOpen(data);
  const ids = list_(text ?? "");
  return {
    sections: new Set([...all.sections].filter((s) => ids.has(s))),
    groups: new Set([...all.groups].filter((g) => ids.has(g))),
  };
}
/** Rows whose name, explanation or publisher holds the text. */
export function search(data, list, query) {
  const q = query.trim().toLowerCase();
  return q
    ? list.filter((r) =>
        [r.name, r.long ?? "", r.groupLabel ?? "", r.explain, data.publishers?.[r.publisher] ?? ""].some(
          (t) => t.toLowerCase().includes(q),
        ),
      )
    : list;
}

/** The table's lines when grouped: for each main group its heading, its key rows, then, when open,
 * a heading for each subheading (unless there is only one) and its other rows. A main group's count
 * is all its measures; a subheading's, the rows listed under it. With `searching`, `list` holds the
 * matches, every heading with a match is open, and `found` counts them. `tree` (rows of a group in the
 * order of a tree, each `depth` steps in) is {group, compare}: an open group keeps that order, and the
 * group being sorted, if any, has its rows by `compare`, without steps.
 * [{kind: "section"|"group"|"row", id, label, count, found, open, more, level, row}] */
export function layout(data, list, open, searching = false, tree = null) {
  const byId = new Map(list.map((r) => [r.id, r]));
  const subs = subheadings(data);
  const out = [];
  for (const { id, label } of sections(data)) {
    const mine = list.filter((r) => r.section === id);
    if (!mine.length) continue;
    const count = data.groups.filter((g) => g.section === id).reduce((n, g) => n + g.rows.length, 0);
    const more = hasMore(data, id);
    const isOpen = searching || (more && open.sections.has(id));
    out.push({ kind: "section", id, label, count, found: mine.length, open: isOpen, more, level: 0 });
    if (tree) {
      const sorted = tree.group === id;
      const rows = isOpen || sorted ? mine : mine.filter((r) => data.key_rows[id]?.includes(r.id));
      for (const r of sorted ? [...rows].sort(tree.compare) : rows)
        out.push({ kind: "row", id: r.id, row: r, level: 1 + (sorted || searching ? 0 : (r.depth ?? 0)) });
      continue;
    }
    for (const k of data.key_rows[id] ?? [])
      if (byId.has(k)) out.push({ kind: "row", id: k, row: byId.get(k), level: 1 });
    if (!isOpen) continue;
    const single = isSingle(data, id);
    for (const g of subs[id] ?? []) {
      const rest = restOf(data, g);
      const shown = rest.filter((r) => byId.has(r.id));
      if (!shown.length) continue;
      const groupOpen = searching || single || open.groups.has(g.id);
      if (!single)
        out.push({
          kind: "group",
          id: g.id,
          label: g.label,
          count: rest.length,
          found: shown.length,
          open: groupOpen,
          more: true,
          level: 1,
        });
      if (groupOpen)
        for (const r of shown)
          out.push({ kind: "row", id: r.id, row: byId.get(r.id), level: single ? 1 : 2 });
    }
  }
  return out;
}

/** Quarterly rows: their month is the quarter's last month, written "Q3 2026". */
export const quarterLabel = quarter;

/** Where a measure's numbers come from, for its panel: published by an agency or a Bank, or our
 * calculation; with the Methods section that explains it. {text, anchor} */
export function origin(row, publishers = {}) {
  const src = row.source ?? "";
  if (row.publisher) {
    if (/author’s calculations/i.test(src))
      return {
        text: "Author’s calculations from U.S. Department of the Treasury yields",
        anchor: "series-from-other-publishers",
      };
    return {
      text: `Published by the ${publishers[row.publisher] ?? src.split(";")[0]}`
        .replace("the the ", "the ")
        .replace("the Indeed", "Indeed"),
      anchor: "series-from-other-publishers",
    };
  }
  if (/^Author’s calculations/i.test(src))
    return {
      text: "Author’s calculations",
      anchor:
        row.unit === "real" ? "real-activity" : row.gaps ? "labor-market" : "our-calculations-page-by-page",
    };
  if (/^FHFA/.test(src))
    return {
      text: "Published by the Federal Housing Finance Agency. This product uses FHFA data but is neither endorsed nor certified by FHFA",
      anchor: "real-activity",
    };
  if (/^U\.S\. Census Bureau/.test(src))
    return { text: "Published by the U.S. Census Bureau", anchor: "real-activity" };
  if (/^Board of Governors/.test(src))
    return { text: "Published by the Federal Reserve Board", anchor: "real-activity" };
  if (/^BEA|Bureau of Economic Analysis/.test(src))
    return { text: "Published by the U.S. Bureau of Economic Analysis", anchor: "data-sources" };
  if (/^BLS|Bureau of Labor Statistics/.test(src))
    return { text: "Published by the U.S. Bureau of Labor Statistics", anchor: "data-sources" };
  return { text: "Author’s calculations", anchor: "our-calculations-page-by-page" };
}

/* ---- One monitor's table: everything above, and what its settings decide ---- */

export function compareView(settings) {
  const RATES = settings.rates;
  const VIEWS = {
    rates: settings.quarters ? "One period" : settings.mixed ? "One month" : "Rates",
    months: "By month",
    ...(settings.quarters ? { quarters: "By quarter" } : {}),
  };
  const MONTH_RATES = settings.monthRates;
  const SORTS = { groups: "By group", release: "Latest release first" };
  /** The controls' settings in the address. */
  const SETTINGS = {
    view: { name: "alt-view", values: Object.keys(VIEWS), fallback: "rates" },
    mrate: { name: "alt-mrate", values: Object.keys(MONTH_RATES), fallback: settings.rate },
    rate: {
      name: "alt-rate",
      values: [...new Set([...Object.keys(RATES), settings.rate])],
      fallback: settings.rate,
    },
    // rows of different units are sorted inside one group: "jobs.d12"
    sort: {
      name: "alt-sort",
      values: settings.mixed
        ? (v) => v === "groups" || /^[a-z0-9_]+\.(lv|d1|d3|d6|d12)$/.test(v ?? "")
        : [...Object.keys(SORTS), ...Object.keys(RATES)],
      fallback: "groups",
    },
    avg: { name: "alt-avg", values: ["off", "on"], fallback: "off" },
    color: { name: "alt-color", values: ["on", "off"], fallback: "on" },
    compare: { name: "alt-compare", values: ["none", settings.compare.id], fallback: "none" },
  };
  /** The columns in words: "m/m, 3m ann., 6m ann. and y/y". */
  const COLUMNS = `${Object.values(RATES).slice(0, -1).join(", ")} and ${Object.values(RATES).at(-1)}`;

  /** Rows in the chosen order: grouped as published; by latest release (the most recently
   * released index first, groups kept in order within it); or fastest first at one rate.
   * `list` defaults to the latest month's rows; `released` is release.json's dates by family. */
  function sorted(data, sort, list = rows(data), released = {}) {
    if (sort === "groups") return list;
    if (sort === "release") {
      // newest data first (each row's own latest month), then the most recent release date
      const key = (r) => `${r.as_of ?? ""}|${released[r.family ?? settings.family] ?? ""}`;
      return list
        .map((r, i) => [r, i])
        .sort(([a, i], [b, j]) => (key(b) < key(a) ? -1 : key(b) > key(a) ? 1 : i - j))
        .map(([r]) => r);
    }
    // inflation rates only (`leftOut` counts the others); those with no value at this rate come last
    const value = (r) => r.rate[sort] ?? null;
    return list
      .filter((r) => kindOf(r) === null)
      .sort((a, b) =>
        value(a) === null || value(b) === null
          ? (value(a) === null) - (value(b) === null)
          : value(b) - value(a),
      );
  }
  /** What a row is when it is not an inflation rate (a key of `settings.kinds`), or null. A Bank's own inflation
   * measure in percent is a rate, whichever column it is shown in. */
  const kindOf = (r) =>
    settings.levels[r.section] ??
    (r.unit === "share" ? "share" : r.unit === "level" && r.unit_label !== "%" ? r.unit_label : null);
  /** What a sort by a rate leaves out of `list`, and why, as a sentence; "" when nothing is. */
  function leftOut(sort, list) {
    if (!Object.hasOwn(RATES, sort)) return "";
    const parts = Object.entries(settings.kinds)
      .map(([k, names]) => [list.filter((r) => kindOf(r) === k).length, names])
      .filter(([n]) => n);
    if (!parts.length) return "";
    const total = parts.reduce((n, [k]) => n + k, 0);
    const words = parts.map(([n, [one, more]]) => `${n} ${n === 1 ? one : more}`);
    return `${total} ${total === 1 ? "is" : "are"} not sorted, because ${total === 1 ? `it is not ${settings.rateName[0]}` : `they are not ${settings.rateName[1]}`}: ${words.length < 2 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`}.`;
  }

  /** The served history with the page's own copy of the series that are in no file (`held`). */
  const withHeld = (history, held = {}) => ({
    ...history,
    rows: {
      ...history.rows,
      ...Object.fromEntries(
        Object.entries(held).map(([id, h]) => [
          id,
          Object.fromEntries(
            Object.keys(RATES).map((k) => [
              k,
              history.months.map((m) => (k === "yy" ? (h[m] ?? null) : null)),
            ]),
          ),
        ]),
      ),
    },
  });
  /** The history a page works with: the series in no file put back, and each row's main figure. */
  const ready = (data, history) => {
    if (!settings.mixed) return withHeld(history, data.held);
    const none = history.months.map(() => null); // a figure the row does not have
    const own = (id) =>
      data.held?.[id] ? { lv: history.months.map((m) => data.held[id][m] ?? null) } : history.rows[id];
    return {
      ...history,
      rows: Object.fromEntries(
        rows(data).map((r) => {
          const has = { ...Object.fromEntries(Object.keys(RATES).map((k) => [k, none])), ...own(r.id) };
          return [
            r.id,
            {
              ...has,
              ...Object.fromEntries(
                Object.entries(settings.mixed.FIGURES).map(([id, key]) => [id, has[key(r)]]),
              ),
            },
          ];
        }),
      ),
    };
  };
  const inFiles = (r) => r.download !== false;

  /** Every measure at one month, from the history file (`history.rows[id][rate][i]`). */
  function atMonth(data, history, month) {
    const i = history.months.indexOf(month);
    return rows(data).map((r) => ({
      ...r,
      rate: Object.fromEntries(
        Object.keys(RATES).map((k) => [k, i < 0 ? null : (history.rows[r.id]?.[k]?.[i] ?? null)]),
      ),
    }));
  }

  /**
   * Why a value is missing, in a few words: the month was never published, or the rate needs a
   * month that was not ("requires data for Oct 2025, which are not available …"), or the series starts later.
   * `unpublished` is release.json's {family: {month: reason}}; `name(month)` formats a month.
   */
  function reason(row, month, key, unpublished, name, first = null) {
    if (settings.mixed) return settings.mixed.reason(row, month, key, first);
    if (row.unit === "level" && key !== row.only)
      return `a level (${row.unit_label}), not a rate, shown in the last column`;
    if (row.only && key !== row.only)
      return `a share of ${settings.shareOf}, available at ${RATES[row.only]} only`;
    // a quarterly or yearly survey has values at its own dates only
    if (row.published && month <= (row.as_of ?? month))
      return `published ${row.published === "yearly" ? "annually" : row.published}, not available for this month`;
    // a Bank's series: the columns it does not publish stay empty
    if (row.credit && month <= (row.as_of ?? month)) return "not in the source's data";
    if (row.frequency === "quarterly" && key === "mm") return "quarterly series, with no m/m";
    if (row.frequency === "quarterly" && !/-(03|06|09|12)$/.test(month))
      return "quarterly series, dated to the last month of the quarter";
    if (row.as_of && month > row.as_of) return "not yet released";
    const gaps = unpublished?.[row.family ?? settings.family] ?? {};
    if (gaps[month]) return `${gaps[month][0].toLowerCase()}${gaps[month].slice(1)}`;
    const needed = back(month, settings.back[key]);
    if (gaps[needed]) return lacking(name(needed), gaps[needed]);
    if (first && month < first) return "not available before the series starts";
    return "not available";
  }

  /** A mixed table, grouped or with one group sorted ("jobs.d12"), highest first, rows without a value last. */
  const tree = (sort) => {
    const [group, key] = sort === "groups" ? [null] : sort.split(".");
    const v = (r) => r.rate[key] ?? null;
    return { group, compare: (a, b) => (v(a) === null) - (v(b) === null) || v(b) - v(a) };
  };

  const unitsOf = (r) =>
    r.unit === "level" ? r.unit_label : r.unit === "share" ? `percent of ${settings.shareOf}` : "percent";

  /** "Download this view" for Rates: the rows in the order shown, at all four rates for the month
   * chosen, the 2016-2019 average when shown, with source and release. */
  function table(data, shown, meta = {}) {
    if (settings.mixed) return mixedTable(shown.filter(inFiles), meta);
    const avg = meta.avg ? [`average y/y ${data.average_years.join("-")}`] : [];
    return {
      name: `${settings.files.name}-${meta.month ?? "latest"}`,
      // third-party rows carry their publisher's credit; they are not under our CC BY license
      columns: [
        "group",
        "measure",
        "explanation",
        ...Object.values(RATES),
        ...avg,
        "month",
        "status",
        ...(meta.month ? ["latest month, where the month chosen has no value"] : []),
        "source",
        "release",
        "units",
        "credit (third-party data, not under our CC BY license)",
      ],
      // each row's own month when showing the latest; the release date of its index where known
      rows: shown.filter(inFiles).map((r) => [
        r.groupLabel,
        r.long ?? r.name,
        r.explain,
        ...Object.keys(RATES).map((k) => r.rate[k]),
        ...(meta.avg ? [r.average] : []),
        // quarterly rows name their quarter, and say which quarterly rate each column holds
        ...datedCells(r, meta.month ?? null),
        r.source,
        r.credit
          ? `retrieved ${r.retrieved}`
          : (meta.released?.[r.family ?? settings.family] ?? meta.release ?? ""),
        r.unit === "rate" && r.frequency === "quarterly"
          ? `percent; quarterly: the ${RATES["3m"]} column holds q/q ann., the ${RATES["6m"]} column two quarters annualized, no m/m`
          : unitsOf(r),
        r.credit ?? "",
      ]),
    };
  }

  /** The same for rows of different units: a column for each kind of figure on show, named with its unit. */
  function mixedTable(shown, meta) {
    const name = settings.mixed.fileName;
    const columns = [...new Set(shown.flatMap((r) => settings.mixed.columnsOf(r).map(([k]) => name(r, k))))];
    return {
      name: `${settings.files.name}-${meta.month ?? "latest"}`,
      columns: [
        "group",
        "measure",
        "explanation",
        ...columns,
        "month",
        "status",
        ...(meta.month ? ["latest month, where the month chosen has no value"] : []),
        "source",
        "release",
        "credit (third-party data, not under our CC BY license)",
      ],
      rows: shown.map((r) => {
        const own = new Map(settings.mixed.columnsOf(r).map(([k]) => [name(r, k), r.rate[k]]));
        return [
          r.groupLabel,
          r.long ?? r.name,
          r.explain,
          ...columns.map((c) => own.get(c) ?? null),
          ...datedCells(r, meta.month ?? null),
          r.source,
          r.credit ? `retrieved ${r.retrieved}` : (meta.released?.[r.family] ?? ""),
          r.credit ?? "",
        ];
      }),
    };
  }

  /** "Download this view" for By month: one row per measure, one column per month, the average when
   * shown; `status` is about the one month named beside it (a row's latest). */
  function monthsTable(data, shown, key, months, values, meta = {}) {
    return {
      name: `${settings.files.name}-${key}-${months[0]}-to-${months.at(-1)}`,
      columns: [
        "group",
        "measure",
        ...(settings.mixed ? ["figure"] : []),
        ...months.map((m) => (settings.mixed ? m : `${MONTH_RATES[key]} ${m}`)),
        ...(meta.avg ? [`average y/y ${data.average_years.join("-")}`] : []),
        "status",
        "month of the status",
        ...(settings.mixed ? [] : ["units"]),
        "source",
        "release",
        "credit (third-party data, not under our CC BY license)",
      ],
      rows: shown.filter(inFiles).map((r) => {
        const v = values(r.id);
        const state = months.map((m, i) => (v[i] === null || v[i] === undefined ? "" : statusAt(r, m)));
        const i = state.findIndex(Boolean);
        return [
          r.groupLabel,
          r.long ?? r.name,
          ...(settings.mixed ? [settings.mixed.figureOf(r, key)] : []),
          ...v,
          ...(meta.avg ? [r.average] : []),
          state[i] ?? "",
          months[i] ?? null,
          ...(settings.mixed ? [] : [unitsOf(r)]),
          r.source,
          r.credit
            ? `retrieved ${r.retrieved}`
            : (meta.released?.[r.family ?? settings.family] ?? meta.release ?? ""),
          r.credit ?? "",
        ];
      }),
    };
  }

  /** An address written before December 2026 named what was closed; without a name, PCE and CPI were
   * open except for their breadth shares. */
  function openFromOld(data, shut, closed) {
    const all = everythingOpen(data);
    const [s, c] = [shut ?? settings.old.shut, closed ?? settings.old.closed].map((t) =>
      t === "none" ? new Set() : list_(t),
    );
    return {
      sections: new Set([...all.sections].filter((x) => !s.has(x))),
      groups: new Set([...all.groups].filter((x) => !c.has(x))),
    };
  }

  /** The index of a row, beside its name where the group headings are gone or far: two rows are "Energy". */
  const indexOf = (row) => settings.tags[row.section];

  /** The latest month of the main groups (`settings.anchor`): the newest month of their own rows. */
  const lastCoreMonth = (data, groups = settings.anchor) =>
    rows(data)
      .filter((r) => groups.includes(r.section) && !r.publisher && r.as_of)
      .map((r) => r.as_of)
      .sort()
      .at(-1) ?? data.all_months.at(-1);

  return {
    settings,
    COLUMNS,
    MONTH_RATES,
    RATES,
    SETTINGS,
    SORTS,
    VIEWS,
    atMonth,
    indexOf,
    lastCoreMonth,
    leftOut,
    monthsTable,
    openFromOld,
    ready,
    reason,
    sorted,
    table,
    tree,
    withHeld,
    baseFor,
    custom,
    dated,
    decodeOpen,
    difference,
    encodeOpen,
    everythingOpen,
    hasMore,
    layout,
    leaveOut,
    monthValues,
    nothingOpen,
    origin,
    quarterLabel,
    rows,
    search,
    sections,
    statusAt,
    structural,
  };
}

/** A line's points with the months it lacks, between its first and last, as empty: the line breaks there. */
export function withGaps(points, quarterly = false) {
  const has = points.filter((p) => p.value !== null && (!quarterly || /-(03|06|09|12)$/.test(p.month)));
  const out = [];
  for (const p of has) {
    if (out.length)
      for (let m = shift(out.at(-1).month, quarterly ? 3 : 1); m < p.month; m = shift(m, quarterly ? 3 : 1))
        out.push({ month: m, value: null });
    out.push(p);
  }
  return out;
}
