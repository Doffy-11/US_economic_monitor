// Build a chart, at build time: the catalog of every series (names, groups, valid rates, sources)
// and one small data file per series, which the page loads only when the series is chosen.
// Every number comes from data/processed; nothing is computed here.
import { origin } from "./alternatives-view.js";
import { shortNames } from "./chart-labels.js";
import { readJson } from "./data.js";
import { chartId, industries } from "./jobs-data.js";
import { measures as activityMeasures } from "./activity-data.js";
import { compareView } from "./alternatives-view.js";
import { PART_IDS, SOURCE, names as partNames, rows as partRows } from "./parts-view.js";
import * as spending from "./spending-data.js";
import { COMPARE } from "./compare-settings.js";
import { measures as laborMeasures } from "./labor-data.js";
import { measures as allMeasures } from "./measures-data.js";

const MONTHLY = ["mm", "3m", "6m", "yy"];
const WHY = {
  level: "not a price change: shown as published",
  own: "not a price change: a level, author’s calculations",
  share: "not a price change: a share, author’s calculations",
  bank: "not published by the source",
  quarterly: "a quarterly series",
  index: "no published price index",
  bankQuarter: "monthly series, not averaged",
  ownQuarter: "no quarterly index",
};
// expected inflation comes from two kinds of source, which never share a chart (docs/DECISIONS.md)
const EXPECTS = { ny_sce: "households", michigan: "households", treasury_yields: "markets" };
// firms' own costs and prices are not inflation: each kind has its own chart
const OWN_PRICES = { atlanta_bie: "cost", richmond: "own" };
const UNITS = { "%": "pct", pp: "pp", index: "points" };
const TAG = { pce: "PCE", cpi: "CPI", ppi: "PPI" };

// next to core, the total is called headline
const HEADLINE = { pce: "Headline PCE prices", core: "Core PCE prices", cpi: "Headline CPI" };
/** A name that says which index it belongs to: "Energy (CPI)"; PCE names say "prices", as real consumer spending is here too. */
const named = (name, section) =>
  !TAG[section] || name.includes(TAG[section]) || /Fed\)$/.test(name)
    ? name
    : `${name} (${section === "pce" ? "PCE prices" : TAG[section]})`;

/* Labor market and Real activity: each series by its unit, in the few ways it has (docs/METHODS.md) */
const LABOR_UNITS = {
  real: "real",
  nowcast: "real",
  jobs: "jobs",
  change: "jobs",
  percent: "level",
  growth: "pct",
  ratio: "ratio",
  pp: "rule",
  index: "hours",
  wage: "pct",
};
function addMonitor(catalog, files, monitor, { file, history }, units, more = {}) {
  for (const g of file.groups)
    for (const r of g.rows) {
      const quarterly = r.frequency === "quarterly";
      const from = origin(r, file.publishers);
      const own = from.text.startsWith("Author’s calculations") || undefined;
      // the page's name for a way to be shown, and the column of the history that holds it
      const row = { ...history.rows[r.id], ...more[r.id] };
      const points = r.unit === "ratio" ? "" : ", points";
      const all =
        r.unit === "jobs"
          ? {
              val: ["Change in 1 month", "d1"],
              a3: ["Average per month, 3 months", "d3"],
              a12: ["Average per month, 12 months", "d12"],
              yy: ["y/y", "yy"],
              lvl: ["Level", "lv"],
            }
          : r.unit === "change"
            ? { val: ["Change in 1 month", "d1"] }
            : r.unit === "homes"
              ? { val: ["Level", "lv"], yy: ["y/y", "d12"], mm: ["m/m", "d1"] }
              : ["index", "wage", "real", "nominal", "pace"].includes(r.unit)
                ? {
                    yy: ["y/y", "d12"],
                    "6m": ["6m ann.", "d6"],
                    "3m": [quarterly ? "q/q ann." : "3m ann.", "d3"],
                    mm: ["m/m", "d1"],
                  }
                : r.unit === "nowcast"
                  ? { val: ["Estimate, q/q ann.", "lv"] }
                  : {
                      val: [own ? "Level, author’s calculations" : "As published", "lv"],
                      c1: [`Change in 1 month${points}`, "d1"],
                      c3: [`Change in ${quarterly ? "1 quarter" : "3 months"}${points}`, "d3"],
                      c12: [`Change in 12 months${points}`, "d12"],
                    };
      const ways = Object.fromEntries(
        Object.entries(all).filter(([, [, k]]) => row[k]?.some((v) => v !== null)),
      ); // only what the series has
      const columns = Object.values(ways).map(([, k]) => row[k]);
      const keep = history.months.map((_, i) => columns.some((c) => c[i] !== null));
      const [a, b] = [keep.indexOf(true), keep.lastIndexOf(true)];
      const data = {
        from: history.months[a],
        ...Object.fromEntries(Object.entries(ways).map(([key, [, k]]) => [key, row[k].slice(a, b + 1)])),
      };
      if (r.download !== false) files[r.id] = data; // the page carries the values of a series that is in no file
      catalog.push({
        id: r.id,
        name: r.long,
        line: r.short ?? undefined,
        monitor,
        group: g.label,
        words: r.id.startsWith("pce_") ? "real PCE personal consumption expenditures" : undefined,
        explain: r.explain,
        family: r.family,
        unit: typeof units === "function" ? units(r, g) : units[r.unit],
        own,
        ...(r.download === false ? { download: false, data } : {}),
        digits: ["percent", "growth", "nowcast"].includes(r.unit)
          ? 1
          : r.unit === "homes"
            ? 0
            : ["wage", "real", "nominal", "pace"].includes(r.unit)
              ? undefined
              : 2,
        labels: Object.fromEntries(Object.entries(ways).map(([key, [label]]) => [key, label])),
        rates: {
          ...Object.fromEntries([...MONTHLY, "qq", "idx", "val"].map((k) => [k, "not used for this series"])),
          ...Object.fromEntries(Object.keys(ways).map((k) => [k, null])),
        },
        gaps: Object.keys(r.gaps ?? {}).length ? r.gaps : undefined,
        published: quarterly ? "quarterly" : undefined,
        first: history.months[a],
        last: history.months[b],
        source: r.source,
        origin: from.text,
        anchor: from.anchor,
        credit: r.credit,
        retrieved: r.credit ? r.retrieved : undefined,
        stale: r.status === "stale" || undefined,
        advance: r.advance ? true : undefined,
        page: r.page,
      });
    }
}
/** Real activity: a stock of homes never shares a chart with yearly rates, nor percents of different things. */
const activityUnit = (r, g) =>
  ({
    homes: r.id === "housing_homes_under_construction" ? "homestock" : "homes",
    nominal: "nominal",
    pace: "real",
    percent: { capacity: "capacity", plants: "plants" }[g.id] ?? "saving",
  })[r.unit] ?? LABOR_UNITS[r.unit];

/** Adds one series with ways of its own to be shown: `columns` [[key, label, values]]. */
const adder = (catalog, files, common, publishers) => (entry, columns, months) => {
  const has = (i) => columns.some(([, , c]) => c[i] !== null);
  const [a, b] = [months.findIndex((_, i) => has(i)), months.findLastIndex((_, i) => has(i)) + 1];
  files[entry.id] = {
    from: months[a],
    ...Object.fromEntries(columns.map(([key, , c]) => [key, c.slice(a, b)])),
  };
  const from = origin({ gaps: {}, ...entry }, publishers);
  const { publisher, ...rest } = entry;
  catalog.push({
    ...common,
    ...rest,
    own: from.text.startsWith("Author’s calculations") || undefined,
    labels: Object.fromEntries(columns.map(([key, label]) => [key, label])),
    rates: {
      ...Object.fromEntries([...MONTHLY, "qq", "idx", "val"].map((k) => [k, "not used for this series"])),
      ...Object.fromEntries(columns.map(([key]) => [key, null])),
    },
    first: months[a],
    last: months[b - 1],
    origin: from.text,
    anchor: from.anchor,
  });
};
/** What each part adds to headline inflation: the first split of the PCE and CPI pages. */
function addParts(catalog, files) {
  const { headline } = readJson("core_parts.json");
  for (const index of ["pce", "cpi"]) {
    const add = adder(
      catalog,
      files,
      {
        family: index,
        monitor: "Inflation",
        group: `Contributions to headline ${TAG[index]}`,
        unit: "pp",
        digits: 2,
      },
      {},
    );
    const [yy, m3] = ["yy", "3m"].map(
      (rate) =>
        new Map(partRows({ headline }, { split: "headline", index, rate }).map((r) => [r.month, r.values])),
    );
    const months = [...new Set([...m3.keys(), ...yy.keys()])].sort();
    const names = partNames({ split: "headline", index });
    PART_IDS.forEach((p, i) =>
      add(
        {
          id: `${index}_part_${p}`,
          name: `${names[i]}, contribution to headline ${TAG[index]}`,
          line: `${names[i]}, pp of ${TAG[index]}`,
          explain: `Contribution to headline ${TAG[index]} inflation`,
          source: `Author’s calculations from ${SOURCE[index].split(";")[0]} data`,
        },
        [
          ["yy", "Contribution to y/y", months.map((m) => yy.get(m)?.[i] ?? null)],
          ["3m", "Contribution to 3m ann.", months.map((m) => m3.get(m)?.[i] ?? null)],
        ],
        months,
      ),
    );
  }
}
/** Real spending on the categories of What moved, and the Board's diffusion indexes. */
function addActivity(catalog, files) {
  const { months, table, rows } = spending.spendingHistory();
  const add = adder(catalog, files, { monitor: "Real activity" }, activityMeasures().file.publishers);
  const low = (name) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
  for (const r of rows.filter((x) => !spending.isMeasure(x)))
    add(
      {
        id: spending.chartId(r),
        family: "pce",
        name: `Real consumer spending, ${low(r.name)}`,
        line: `Real spending, ${low(r.name)}`,
        group: "Real consumer spending by category",
        explain: `In ${low(r.group)}, adjusted for inflation`,
        words: r.full_name,
        unit: "real",
        source: `BEA Table ${table}, line ${r.line}`,
      },
      [
        ["yy", "y/y", r.d12],
        ["6m", "6m ann.", r.d6],
        ["3m", "3m ann.", r.d3],
        ["mm", "m/m", r.d1],
      ],
      months,
    );
  const breadth = spending.productionBreadth();
  for (const r of breadth.rows)
    add(
      {
        id: r.id,
        name: r.name,
        line: `Output breadth, ${r.span} month${r.span === 1 ? "" : "s"}`,
        group: "Breadth of production",
        explain: "Above 50, more series of industrial production rise than fall",
        unit: "output",
        digits: 1,
        publisher: "frb_g17_diffusion",
        family: "activity",
        source: breadth.credit.replace(/^Source: /, ""),
        credit: breadth.credit,
        retrieved: breadth.retrieved,
        stale: breadth.status === "stale" || undefined,
        page: breadth.page,
      },
      [["val", "As published", r.values]],
      breadth.months,
    );
}

/** The industries of the payroll survey that are not in the Compare table, the totals we calculate from them,
 * and the diffusion indexes (config/industries.yaml). */
function addIndustries(catalog, files) {
  const { file, history } = industries();
  const { publishers } = laborMeasures().file;
  const byId = new Map(file.rows.map((r) => [r.id, r]));
  for (const e of catalog)
    if (e.unit === "jobs") e.digits = file.rows.find((r) => r.alias === e.id)?.digits ?? 0;
  const put = adder(catalog, files, { family: "jobs", monitor: "Labor market" }, publishers);
  const add = (entry, columns) => put(entry, columns, history.months);
  const jobs = (id) =>
    [
      ["val", "Change in 1 month", "d1"],
      ["a3", "Average per month, 3 months", "d3"],
      ["a12", "Average per month, 12 months", "d12"],
      ["yy", "y/y", "yy"],
      ["lvl", "Level", "lv"],
    ].map(([key, label, k]) => [key, label, history.rows[id][k]]);
  const group = "Jobs by industry";
  for (const r of file.rows.filter((x) => !x.alias)) {
    const top = [];
    for (let p = byId.get(r.parent); p?.parent; p = byId.get(p.parent)) top.unshift(p.name);
    add(
      {
        id: chartId(r),
        name: `Jobs: ${r.name}`,
        line: r.name,
        group,
        explain: top.length > 1 ? `In ${top.slice(1).join(" › ")}` : "Total nonfarm",
        words: r.official ?? "",
        unit: "jobs",
        digits: r.digits,
        source: r.rest
          ? "Author’s calculations: the industry total less the components BLS publishes"
          : `BLS series ${r.series}`,
      },
      jobs(r.id),
    );
  }
  for (const d of file.derived)
    add(
      {
        id: chartId(d),
        name: d.name,
        group,
        explain: d.explain,
        unit: "jobs",
        digits: d.digits,
        source: `Author’s calculations from BLS series ${[d.of, ...d.less].map((c) => byId.get(c).series).join(", ")}`,
      },
      jobs(d.id),
    );
  const breadth = "Breadth of hiring";
  for (const d of file.diffusion)
    add(
      {
        id: d.id,
        name: d.name,
        group: breadth,
        explain: `Above 50, more industries add jobs than cut them${d.adjusted ? "" : "; not seasonally adjusted"}`,
        unit: "hiring",
        digits: 1,
        source: `BLS series ${d.series}`,
      },
      [["val", "As published", history.diffusion[d.id]]],
    );
}

let cache = null;
function build() {
  if (cache) return cache;
  const { file: measures, held } = allMeasures();
  const measuresHistory = readJson("pce_alternatives_history.json");
  const tree = readJson("pce_breakdown.json");
  const treeHistory = readJson("pce_breakdown_history.json");
  const extra = readJson("chart_series.json");
  const cpi = readJson("cpi_breakdown.json");
  const cpiHistory = readJson("cpi_breakdown_history.json");
  const names = new Map([...tree.rows, ...cpi.rows].map((r) => [r.id, r]));
  const rowOf = Object.fromEntries(Object.entries(extra.alias).map(([row, id]) => [id, row]));
  const catalog = [];
  const files = {};

  const add = (entry, history, months, kind) => {
    const more = extra.rows[entry.id];
    const has = (list) => Boolean(list?.some((v) => v !== null && v !== undefined));
    const file = {};
    const rates = {};
    if (kind === "level") {
      for (const k of [...MONTHLY, "qq", "idx"])
        rates[k] = entry.unit === "share" ? WHY.share : entry.own ? WHY.own : WHY.level;
      rates.val = null;
    } else {
      for (const k of MONTHLY)
        rates[k] = has(history[k])
          ? null
          : entry.bank
            ? WHY.bank
            : entry.quarterly && k === "mm"
              ? WHY.quarterly
              : "not available";
      rates.idx = more ? null : entry.bank ? WHY.bank : WHY.index;
      rates.qq = more ? null : entry.bank ? WHY.bankQuarter : WHY.ownQuarter;
    }
    // months from the first to the last with any value
    const keep = months.map((_, i) => MONTHLY.some((k) => (history[k]?.[i] ?? null) !== null));
    const [a, b] = [keep.indexOf(true), keep.lastIndexOf(true)];
    file.from = months[a];
    if (kind === "level") file.val = [...history.yy.slice(a, b + 1)];
    else for (const k of MONTHLY) if (rates[k] === null) file[k] = history[k].slice(a, b + 1);
    if (more)
      Object.assign(file, {
        level_from: more.from,
        level: more.level,
        q_from: more.q_from,
        q_level: more.q_level,
        qq: more.qq,
        q_yy: more.yy,
      });
    // a series that is in no file: the page carries its values
    if (entry.download !== false) files[entry.id] = file;
    catalog.push({
      monitor: "Inflation",
      ...entry,
      first: months[a],
      last: months[b],
      rates,
      ...(entry.download === false ? { data: file } : {}),
    });
  };

  const only = (g) => measures.groups.filter((x) => x.section === g.section).length === 1;
  for (const g of measures.groups) {
    for (const r of g.rows) {
      const kind = r.unit === "rate" ? "rate" : "level";
      const from = origin(r, measures.publishers);
      const row = names.get(rowOf[r.id]);
      add(
        {
          id: r.id,
          name: HEADLINE[r.id] ?? named(r.name, g.section),
          group: only(g) ? measures.sections[g.section] : `${measures.sections[g.section]}: ${g.label}`,
          explain: r.explain,
          words: [row?.bea, row?.official, row?.name].filter(Boolean).join(" "),
          family: r.family,
          quarterly: r.frequency === "quarterly" || undefined,
          // what the values are, so that only like is drawn with like
          unit:
            r.unit === "share"
              ? "share"
              : OWN_PRICES[r.publisher]
                ? OWN_PRICES[r.publisher]
                : r.index
                  ? "diffusion"
                  : r.unit === "level"
                    ? UNITS[r.unit_label]
                    : "pct",
          expects: r.unit === "level" ? EXPECTS[r.publisher] : undefined,
          own: (kind === "level" && from.text.startsWith("Author’s calculations")) || undefined,
          digits: r.unit === "level" ? r.digits : undefined,
          bank: r.publisher ? true : undefined,
          source: r.source,
          origin: from.text,
          anchor: from.anchor,
          credit: r.credit,
          retrieved: r.credit ? r.retrieved : undefined,
          stale: r.status === "stale" || undefined,
          to_date: r.to_date ? r.through : undefined,
          page: r.page,
          published: r.published,
          preliminary: r.preliminary || undefined,
          download: r.download,
        },
        measuresHistory.rows[r.id] ?? { yy: measuresHistory.months.map((m) => held[r.id][m] ?? null) },
        measuresHistory.months,
        kind,
      );
    }
  }
  for (const r of tree.rows) {
    if (extra.alias[r.id]) continue; // listed above as a measure
    const top = [];
    for (
      let p = r.parent === null ? null : names.get(r.parent);
      p && p.parent !== null;
      p = p.parent === null ? null : names.get(p.parent)
    )
      top.unshift(p.name);
    add(
      {
        id: `pce-${r.id}`,
        name: named(r.name, "pce"),
        group: `PCE categories: ${top[0] === "Core PCE" ? (top[1] ?? "Core PCE") : (top[0] ?? r.name)}`,
        explain: top.length ? `In ${top.join(" › ")}` : "",
        words: [r.bea, `line ${r.line}`].join(" "),
        family: "pce",
        unit: "pct",
        source: `BEA Table ${tree.tables.prices}, line ${r.line}`,
        origin: "Published by the U.S. Bureau of Economic Analysis",
        anchor: "data-sources",
      },
      treeHistory.rows[r.id],
      treeHistory.months,
      "rate",
    );
  }
  for (const r of cpi.rows) {
    if (extra.alias[r.id]) continue;
    const top = [];
    for (let p = names.get(r.parent); p && p.parent !== null; p = names.get(p.parent)) top.unshift(p.name);
    add(
      {
        id: `cpi-${r.id}`,
        name: named(r.name, "cpi"),
        group: `CPI categories: ${top[0] === "Core CPI" ? (top[1] ?? "Core CPI") : (top[0] ?? r.name)}`,
        explain: top.length ? `In ${top.join(" › ")}` : "",
        words: [r.official, r.id].join(" "),
        family: "cpi",
        unit: "pct",
        source: r.adjusted
          ? `BLS series CUSR0000${r.id} (m/m, 3m, 6m) and CUUR0000${r.id} (y/y)`
          : `BLS series CUUR0000${r.id}, not seasonally adjusted`,
        origin: "Published by the U.S. Bureau of Labor Statistics",
        anchor: "data-sources",
      },
      cpiHistory.rows[r.id],
      cpiHistory.months,
      "rate",
    );
  }
  addParts(catalog, files);
  // the y/y of payroll jobs comes with the industries
  const { file: jobs, history: jobsHistory } = industries();
  addMonitor(
    catalog,
    files,
    "Labor market",
    laborMeasures(),
    LABOR_UNITS,
    Object.fromEntries(
      jobs.rows.filter((r) => r.alias).map((r) => [r.alias, { yy: jobsHistory.rows[r.id].yy }]),
    ),
  );
  addIndustries(catalog, files);
  const { file, history } = activityMeasures();
  addMonitor(
    catalog,
    files,
    "Real activity",
    { file, history: compareView(COMPARE.activity).ready(file, history) },
    activityUnit,
  );
  addActivity(catalog, files);
  const short = shortNames(catalog);
  for (const e of catalog) if (short.get(e.id) !== e.name) e.short = short.get(e.id);
  cache = { catalog, files, alias: extra.alias, goal: tree.goal, pace: tree.reference.mm };
  return cache;
}

export const catalog = () => build().catalog;
/** The id of each category by its agency's name, for "Add to chart" on What moved: {pce: {name: id}}. */
export function catalogIds() {
  const { alias } = build();
  const items = readJson("cpi_breakdown.json").rows;
  // the item's official name, or the short name this site gives it
  const cpi = Object.fromEntries(
    items
      .flatMap((r) => [
        [r.official, r],
        [r.name, r],
      ])
      .map(([name, r]) => [name, alias[r.id] ?? `cpi-${r.id}`]),
  );
  return {
    cpi,
    pce: Object.fromEntries(
      readJson("pce_breakdown.json").rows.map((r) => [r.bea, alias[r.id] ?? `pce-${r.id}`]),
    ),
  };
}
export const files = () => build().files;
export const settings = () => ({ alias: build().alias, goal: build().goal, pace: build().pace });
