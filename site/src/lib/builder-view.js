// Build a chart: the rules, as pure functions of the catalog, the series files and the settings.
// Which rates a series can show, what goes in which chart, the address, the search and the CSV.
import { statusOf } from "./status.js";
import { day, digitsOf, month, rate, shift, signed, count } from "./format.js";
import { quarterEnd, quarterName } from "./pulse.js";

export const MOST = 8;
export const RATES = {
  yy: "y/y",
  "6m": "6m ann.",
  "3m": "3m ann.",
  mm: "m/m",
  qq: "q/q ann.",
  idx: "Index",
  val: "As published",
  a3: "Average per month, 3 months",
  a12: "Average per month, 12 months",
  lvl: "Level",
  c1: "Change in 1 month",
  c3: "Change in 3 months",
  c12: "Change in 12 months",
};
const MONTHLY_KEYS = ["yy", "6m", "3m", "mm", "idx"];
const QUARTERLY_KEYS = ["yy", "qq", "idx"];
/** What the 3-, 6- and 12-month columns hold for a quarterly series. */
const QUARTER_RATES = { "3m": "q/q ann.", "6m": "2 quarters ann.", yy: "4 quarters (y/y)" };

const [PRICES, LABOR, ACTIVITY, ACROSS] = ["Inflation", "Labor market", "Real activity", "Across topics"];
/** Ready-made charts: [id, name, [series*rate], group], the groups in the order of the menu. */
export const READY = [
  ["pce", "Core and headline PCE", ["core*yy", "pce*yy"], PRICES],
  ["core", "Core CPI and core PCE", ["cpi_core*yy", "core*yy"], PRICES],
  [
    "trend",
    "Trend measures",
    [
      "median*yy",
      "trimmed*yy",
      "dallas_trimmed*yy",
      "ny_mct*val",
      "cpi_median*yy",
      "cpi_trimmed*yy",
      "atl_core_sticky*yy",
    ],
    PRICES,
  ],
  ["goods", "Goods and services", ["goods*yy", "services*yy"], PRICES],
  ["cyclical", "Cyclical and acyclical core PCE", ["sf_cyclical*yy", "sf_acyclical*yy"], PRICES],
  [
    "producer",
    "Producer and import prices",
    ["ppi_fd*yy", "ppi_fd_core*yy", "import_all*yy", "import_ex_fuels*yy"],
    PRICES,
  ],
  [
    "expect",
    "Inflation expectations",
    ["ny_sce_1y*val", "ny_sce_3y*val", "ny_sce_5y*val", "atl_bie*val", "be5*val", "be10*val", "be5y5y*val"],
    PRICES,
  ],
  ["jobs", "Payroll jobs", ["jobs_total_nonfarm*val", "jobs_total_nonfarm*a3"], LABOR],
  [
    "health",
    "Health care and other private jobs",
    ["jobs_health_care_and_social_assistance*a3", "jobs-other-private*a3"],
    LABOR,
  ],
  ["sectors", "Goods and private services jobs", ["jobs-06000000*a3", "jobs-08000000*a3"], LABOR],
  [
    "unemployment",
    "Unemployment rate and U-6",
    ["unemployment_unemployment_rate_u_3*val", "unemployment_u_6*val"],
    LABOR,
  ],
  [
    "wages",
    "Wage measures",
    [
      "ahe_total_private*yy",
      "eci_wages_and_salaries_private_industry*yy",
      "wgt_overall*val",
      "indeed_overall_3_month_average*val",
    ],
    LABOR,
  ],
  [
    "jolts",
    "Openings, hires and quits",
    ["jolts_openings_rate_total_nonfarm*val", "jolts_hires_rate*val", "jolts_quits_rate*val"],
    LABOR,
  ],
  [
    "gdp",
    "Real GDP and private domestic demand",
    ["gdp_real_gdp*3m", "gdp_final_sales_to_private_domestic_purchasers*3m"],
    ACTIVITY,
  ],
  [
    "consumers",
    "Real consumer spending and disposable income",
    ["pce_total*yy", "income_real_disposable_personal_income*yy"],
    ACTIVITY,
  ],
  [
    "retail",
    "Real retail sales and goods spending",
    ["retail_real_retail_and_food_services_sales*yy", "pce_goods*yy"],
    ACTIVITY,
  ],
  [
    "homes",
    "Housing starts and permits",
    ["housing_housing_starts*val", "housing_building_permits*val"],
    ACTIVITY,
  ],
  ["production", "Industrial production and manufacturing", ["ip_total*yy", "ip_manufacturing*yy"], ACTIVITY],
  [
    "investment",
    "Business investment in equipment and intellectual property",
    ["investment_equipment*yy", "investment_intellectual_property_products*yy"],
    ACTIVITY,
  ],
  [
    "wages-prices",
    "Wages and services prices",
    ["eci_wages_and_salaries_private_industry*yy", "services_ex_housing*yy"],
    ACROSS,
  ],
  [
    "unemployment-inflation",
    "Unemployment and core inflation",
    ["unemployment_unemployment_rate_u_3*val", "core*yy"],
    ACROSS,
  ],
  ["jobs-gdp", "Jobs and GDP", ["jobs_total_nonfarm*yy", "gdp_real_gdp*yy"], ACROSS],
  [
    "pay-spending",
    "Real pay and real spending",
    ["real_hourly_all_private_employees*yy", "pce_total*yy"],
    ACROSS,
  ],
  [
    "productivity",
    "Pay, productivity and unit labor costs",
    [
      "cost_hourly_compensation_nonfarm_business*yy",
      "productivity_nonfarm_business*yy",
      "cost_unit_labor_costs_nonfarm_business*yy",
    ],
    ACROSS,
  ],
  [
    "house-prices",
    "House prices and rents",
    ["housing_purchase_only_house_price_index*yy", "cpi_rent*yy"],
    ACROSS,
  ],
  ["goods-prices", "Goods spending and goods prices", ["pce_goods*yy", "core_goods*yy"], ACROSS],
  [
    "openings-wages",
    "Job openings and wages",
    ["jolts_openings_per_unemployed_person*val", "eci_wages_and_salaries_private_industry*yy"],
    ACROSS,
  ],
];
/** The ready-made charts by group: [[group, charts]]. */
export const readyGroups = () => [...Map.groupBy(READY, ([, , , group]) => group)];
/** The page opens on the measure the Fed's 2% target refers to, alone (docs/DECISIONS.md). */
export const DEFAULT = "pce*yy";
/** What an address with other settings but no series meant before December 2026's change. */
export const FORMER_DEFAULT = "core*yy.pce*yy";
export const readyFor = (series) => READY.find(([, , list]) => list.join(".") === series)?.[0] ?? "";

/** What the numbers of a series that is not a price change are: a level its publisher prints, or one
 * we calculate, such as a breakeven. */
export const levelName = (entry) =>
  entry.labels
    ? entry.labels.val
    : entry.unit === "share"
      ? "Share"
      : entry.own
        ? "Level, author’s calculations"
        : RATES.val;
/** The same within a sentence: "as published", "at y/y". */
export const shownAs = (entry, key) =>
  entry.labels && told({ entry, rate: key })
    ? `as “${entry.labels[key]}”`
    : key !== "val"
      ? `at ${RATES[key]}`
      : entry.unit === "share"
        ? "as a share"
        : entry.own
          ? "as a level, author’s calculations"
          : "as published";

/** Whether a line's rate is worth naming: always, but for a series with one way to be shown. */
export const told = (l) => l.rate !== "val" || l.entry.unit === "jobs";

/** One chart per unit, in this order. Never two units on one axis. Expected inflation has the
 * unit of a rate, but households' and markets' are never drawn together. */
export const UNITS = {
  growth: { title: "Percent changes", unit: "Percent", suffix: "%" }, // changes of different things together
  growthmm: { title: "Percent changes, monthly", unit: "Percent, m/m, not annualized", suffix: "%" },
  pct: { title: "Inflation rates", unit: "Percent", suffix: "%" },
  mm: { title: "Monthly changes", unit: "Percent, m/m, not annualized", suffix: "%" },
  idx: { title: "Price indexes", unit: "Index", suffix: "" },
  households: { title: "Households: expected inflation" },
  cost: { title: "Expected growth in unit costs, not inflation", unit: "Percent", suffix: "%" },
  own: { title: "Firms’ own prices paid and received", unit: "Percent over 12 months", suffix: "%" },
  markets: { title: "Bond markets: breakeven inflation" },
  share: { title: "Shares", unit: "Percent of spending or of categories", suffix: "%" },
  pp: { title: "Contributions", unit: "Percentage points", suffix: " pp" },
  points: { title: "Indexes of shocks", unit: "Index value", suffix: "" },
  diffusion: {
    title: "Prices paid and received, index",
    unit: "Index: percent of firms reporting a rise less percent reporting a fall",
    suffix: "",
  },
  // Labor market (docs/METHODS.md)
  jobs: { title: "Changes in jobs", unit: "Thousands of jobs", suffix: " thousand" },
  jobsyy: { title: "Growth in jobs", unit: "Percent", suffix: "%" },
  joblevel: { title: "Number of jobs", unit: "Thousands of jobs", suffix: " thousand" },
  level: { title: "Labor market rates", unit: "Percent", suffix: "%" },
  hiring: {
    title: "Diffusion indexes of payroll jobs",
    unit: "Index, 50 = as many industries add jobs as cut them",
    suffix: "",
  },
  output: {
    title: "Diffusion indexes of industrial production",
    unit: "Index, 50 = as many series rise as fall",
    suffix: "",
  },
  ratio: { title: "Ratios", unit: "Ratio", suffix: "" },
  rule: { title: "Sahm rule", unit: "Percentage points", suffix: " pp" },
  pts: { title: "Changes in rates", unit: "Percentage points", suffix: " pp" },
  ratiochange: { title: "Changes in ratios", unit: "Change in the ratio", suffix: "" },
  hours: { title: "Hours worked", unit: "Percent", suffix: "%" },
  // Real activity
  real: { title: "Real growth", unit: "Percent, adjusted for inflation", suffix: "%" },
  realmm: {
    title: "Real growth, monthly changes",
    unit: "Percent, m/m, adjusted for inflation, not annualized",
    suffix: "%",
  },
  nominal: {
    title: "Growth, not adjusted for inflation",
    unit: "Percent, not adjusted for inflation",
    suffix: "%",
  },
  nominalmm: {
    title: "Growth, not adjusted for inflation, monthly changes",
    unit: "Percent, m/m, not adjusted for inflation, not annualized",
    suffix: "%",
  },
  homes: { title: "Homes, annual rate", unit: "Thousands of homes, annual rate", suffix: " thousand" },
  homestock: {
    title: "Homes under construction",
    unit: "Thousands of homes, at the end of the month",
    suffix: " thousand",
  },
  homesyy: { title: "Changes in the number of homes", unit: "Percent", suffix: "%" },
  homesmm: {
    title: "Changes in the number of homes, monthly",
    unit: "Percent, m/m, not annualized",
    suffix: "%",
  },
  capacity: { title: "Capacity utilization", unit: "Percent of capacity", suffix: "%" },
  plants: { title: "Plant capacity survey", unit: "Percent of plants below full capacity", suffix: "%" },
  saving: { title: "Saving rate", unit: "Percent of disposable personal income", suffix: "%" },
  hoursmm: { title: "Hours worked, monthly changes", unit: "Percent, m/m, not annualized", suffix: "%" },
};
const isChange = (key) => /^c\d+$/.test(key);
export const unitOf = (entry, key) =>
  isChange(key)
    ? entry.unit === "ratio"
      ? "ratiochange"
      : "pts"
    : entry.unit === "jobs"
      ? key === "lvl"
        ? "joblevel"
        : key === "yy"
          ? "jobsyy"
          : "jobs"
      : entry.unit.startsWith("home")
        ? key === "val"
          ? entry.unit
          : key === "mm"
            ? "homesmm"
            : "homesyy"
        : ["hours", "real", "nominal"].includes(entry.unit)
          ? key === "mm"
            ? `${entry.unit}mm`
            : entry.unit
          : key === "mm" || key === "idx"
            ? key
            : entry.unit;

/* ---- The series list in the address: "core*yy.pce*yy*2.cpi*idx*h" ---- */

/** Items are {id, rate, slot, hidden}. A slot (0 to 7) gives the line its color and style, and
 * stays with the series when others are removed. */
export function decode(text, catalog, left = { unknown: [], rates: [], over: 0 }) {
  const out = [];
  const used = new Set();
  for (const part of String(text ?? "")
    .split(".")
    .slice(0, 40)) {
    const [id, key, ...flags] = part.split("*");
    const entry = catalog.get(id);
    if (!entry) {
      if (id && id !== "none") left.unknown.push(id);
      continue;
    }
    if (out.length >= MOST) {
      left.over++;
      continue;
    }
    const ok = key in RATES && entry.rates[key] === null ? key : firstRate(entry);
    if (key !== undefined && key !== ok) left.rates.push({ entry, asked: RATES[key] ?? key, used: ok });
    if (out.some((x) => x.id === id && x.rate === ok)) continue;
    const asked = flags.map(Number).find((n) => Number.isInteger(n) && n >= 1 && n <= MOST);
    out.push({
      id,
      rate: ok,
      slot: asked && !used.has(asked - 1) ? asked - 1 : null,
      hidden: flags.includes("h"),
    });
    if (out.at(-1).slot !== null) used.add(out.at(-1).slot);
  }
  for (const item of out) if (item.slot === null) used.add((item.slot = free(used)));
  return out;
}
/** What a link asked for and did not get, in words; "" when nothing is missing. */
export function leftOut(left) {
  const out = [];
  if (left.unknown.length)
    out.push(`Left out of this link: ${left.unknown.join(", ")}, which this site does not have.`);
  if (left.over) out.push(`Left out of this link: ${left.over} series beyond the limit of ${MOST}.`);
  for (const r of left.rates)
    out.push(`${r.entry.name} has no rate “${r.asked}”: shown ${shownAs(r.entry, r.used)}.`);
  return out.join(" ");
}
const free = (used) => [...Array(MOST).keys()].find((n) => !used.has(n));
export const encode = (items) =>
  items
    .map((x, i) =>
      [x.id, x.rate, ...(x.slot === i ? [] : [x.slot + 1]), ...(x.hidden ? ["h"] : [])].join("*"),
    )
    .join(".") || "none";
/** Whether an address value is one we can read. */
export const readable = (v) => typeof v === "string" && v.length >= 1 && v.length <= 600;

/** The rate a series opens at: y/y, or what it has; jobs open at the jobs added. */
export const firstRate = (entry, wanted = entry.unit === "jobs" ? "val" : "yy") =>
  entry.rates[wanted] === null
    ? wanted
    : entry.rates.val === null
      ? "val"
      : ["yy", "3m", "6m", "mm"].find((k) => entry.rates[k] === null);

/**
 * The rates offered for a series: [{key, label, why}]; `why` is the short reason a rate is grayed
 * out, or null when it can be chosen.
 */
export function options(entry, freq) {
  // a labor market series has its own few ways to be shown, always at its own dates
  if (entry.labels)
    return Object.entries(entry.labels).map(([key, label]) => ({
      key,
      label,
      why: freq !== "q" ? null : "shown at its own dates, under Monthly",
    }));
  const keys = freq === "q" ? QUARTERLY_KEYS : MONTHLY_KEYS;
  const out = keys.map((key) => {
    let why = entry.rates[key] ?? null;
    if (freq === "q" && !why && entry.rates.qq) why = entry.rates.qq;
    return {
      key,
      label: entry.quarterly && freq !== "q" && QUARTER_RATES[key] ? QUARTER_RATES[key] : RATES[key],
      why,
    };
  });
  if (entry.rates.val === null)
    out.unshift({
      key: "val",
      label: levelName(entry),
      why:
        freq !== "q"
          ? null
          : entry.published
            ? "shown at its own dates, under Monthly"
            : "monthly series, not averaged",
    });
  return out;
}
/** Whether a series has a line in this view: Bank series and shares have no quarterly values. */
export const drawable = (entry, key, freq) => options(entry, freq).some((o) => o.key === key && !o.why);
export const rateLabel = (entry, key, freq) =>
  options(entry, freq).find((o) => o.key === key)?.label ?? (key === "val" ? levelName(entry) : RATES[key]);

/** Add a series: {items, added, why}. */
export function add(items, entry, key) {
  const chosen = firstRate(entry, key);
  if (items.some((x) => x.id === entry.id && x.rate === chosen))
    return { items, added: false, why: `${entry.name} is already in the chart.` };
  if (items.length >= MOST)
    return {
      items,
      added: false,
      why: `The chart holds up to ${MOST} series. Remove one to add ${entry.name}.`,
    };
  return {
    items: [
      ...items,
      { id: entry.id, rate: chosen, slot: free(new Set(items.map((x) => x.slot))), hidden: false },
    ],
    added: true,
    why: null,
  };
}

/** One rate for every series that has it; the others keep theirs. Doubles are dropped. */
export function rateForAll(items, key, catalog, freq) {
  return unique(items.map((x) => (drawable(catalog.get(x.id), key, freq) ? { ...x, rate: key } : x)));
}
/** The series that cannot take a rate, with the reason: [{name, rate, why}]. */
export const without = (items, key, catalog, freq) =>
  items
    .filter((x) => !drawable(catalog.get(x.id), key, freq))
    .map((x) => ({
      name: catalog.get(x.id).name,
      rate: x.rate,
      shown: shownAs(catalog.get(x.id), x.rate),
      why: options(catalog.get(x.id), freq).find((o) => o.key === key)?.why ?? "not available",
    }));
/** Whether any of the series has quarterly values. */
export const hasQuarters = (items, catalog) => items.some((x) => catalog.get(x.id).rates.qq === null);
const unique = (items) =>
  items.filter((x, i) => items.findIndex((y) => y.id === x.id && y.rate === x.rate) === i);

/** The rate every series shares, or "" when they differ (series shown as published aside). */
export function commonRate(items) {
  const keys = [
    ...new Set(
      items.map((x) => x.rate).filter((k) => MONTHLY_KEYS.includes(k) || QUARTERLY_KEYS.includes(k)),
    ),
  ];
  return keys.length === 1 ? keys[0] : "";
}

/** Rates after a change of frequency: the shorter monthly rates become q/q ann., and back. */
export function toFrequency(items, freq, catalog) {
  return unique(
    items.map((x) => {
      if (catalog.get(x.id).rates.qq !== null) return x;
      if (freq === "q") return ["mm", "3m", "6m"].includes(x.rate) ? { ...x, rate: "qq" } : x;
      return x.rate === "qq" ? { ...x, rate: "3m" } : x;
    }),
  );
}

/* ---- Old addresses: the Inflation rates page's settings ---- */

/** The chart that a link to Inflation rates showed: one index at a rate and y/y. */
export function fromRates({ index = "pce", measure = "core", freq = "m", rate: key = "3m" }) {
  const id = { pce_core: "core", pce_headline: "pce", cpi_core: "cpi_core", cpi_headline: "cpi" }[
    `${index}_${measure}`
  ];
  if (freq === "q") return `${id}*yy.${id}*qq`;
  return key === "mm" ? `${id}*mm` : `${id}*yy.${id}*${key}`;
}

/* ---- Values ---- */

const nextQuarter = (q, by = 1) => {
  const n = Number(q.slice(0, 4)) * 4 + Number(q[5]) - 1 + by;
  return `${Math.floor(n / 4)}Q${(n % 4) + 1}`;
};
export const quarterOf = (m) => `${m.slice(0, 4)}Q${Math.ceil(Number(m.slice(5, 7)) / 3)}`;

/**
 * One line: [{key, month, value}], a value per month (or quarter, placed on its last month), null
 * where none was published. An index is the published one divided by its value in `base`, times
 * 100. `file` is the series' own data file.
 */
export function points(entry, file, key, freq, base) {
  const list = (from, values) =>
    values.map((value, i) => ({ key: shift(from, i), month: shift(from, i), value }));
  const quarters = (values) =>
    values.map((value, i) => {
      const q = nextQuarter(file.q_from, i);
      return { key: q, month: quarterEnd(q), value };
    });
  const rebase = (rows, at) => {
    const start = rows.find((r) => r.key === at)?.value ?? null;
    return rows.map((r) => ({
      ...r,
      value: start === null || r.value === null ? null : (r.value / start) * 100,
    }));
  };
  if (!drawable(entry, key, freq)) return [];
  if (freq === "q")
    return key === "idx"
      ? rebase(quarters(file.q_level), quarterOf(base))
      : quarters(key === "qq" ? file.qq : file.q_yy);
  const rows =
    key === "idx"
      ? rebase(list(file.level_from, file.level), entry.quarterly ? quarterEnd(quarterOf(base)) : base)
      : list(file.from, file[key]);
  // a quarterly or yearly survey has values at its own dates: the months between are not gaps
  // (a quarter that a labor market series lacks is one: its line breaks there)
  if (entry.published)
    return rows.filter((r) => r.value !== null || (entry.labels && /-(03|06|09|12)$/.test(r.month)));
  // a quarterly series has one value a quarter: the months between are not gaps
  return entry.quarterly
    ? rows.filter((r) => /-(03|06|09|12)$/.test(r.month)).map((r) => ({ ...r, key: quarterOf(r.month) }))
    : rows;
}

/** A value with its unit, rounded once: "3.3%", "0.25%", "104.2", "1.2 pp". */
export function text(value, entry, key) {
  if (value === null || value === undefined) return "no value";
  const unit = unitOf(entry, key);
  return `${number(value, entry, key)}${UNITS[unit].suffix}`;
}
export const number = (value, entry, key) =>
  value === null || value === undefined
    ? "–"
    : entry.unit === "jobs" && key !== "yy"
      ? count(value, entry.digits ?? 0, key !== "lvl")
      : entry.unit.startsWith("home") && key === "val"
        ? count(value)
        : isChange(key)
          ? signed(value, entry.digits ?? 1)
          : rate(value, key === "val" ? (entry.digits ?? 1) : digitsOf(key));

// yearly percent changes have one unit, whatever they measure, and so have monthly ones: they share a chart
const PERCENT = {
  growth: ["pct", "jobsyy", "hours", "real", "nominal", "homesyy"],
  growthmm: ["mm", "hoursmm", "realmm", "nominalmm", "homesmm"],
};
/** The lines on show, by chart: [{unit, lines}], in the order of UNITS. Changes of one kind keep that kind's name. */
export function charts(lines) {
  const kinds = new Set(lines.filter((l) => l.unit === "pct" && l.entry.expects).map((l) => l.entry.expects));
  const own = (l) => (l.unit === "pct" && l.entry.expects && kinds.size > 1 ? l.entry.expects : l.unit);
  const mixed = Object.keys(PERCENT).filter(
    (k) => new Set(lines.map(own).filter((u) => PERCENT[k].includes(u))).size > 1,
  );
  const keyOf = (l) => mixed.find((k) => PERCENT[k].includes(own(l))) ?? own(l);
  return Object.keys(UNITS)
    .map((key) => ({
      key,
      unit: key === "households" || key === "markets" ? "pct" : key,
      lines: lines.filter((l) => keyOf(l) === key),
    }))
    .filter((c) => c.lines.length);
}

/** Short names at the ends of the lines, no two alike; the rate is added where a chart mixes rates. */
export function labels(lines) {
  const mixed = new Set(lines.filter(told).map((l) => l.rateLabel)).size > 1;
  return lines.map((l) => `${l.entry.short ?? l.entry.name}${mixed && told(l) ? `, ${l.rateLabel}` : ""}`);
}

/** Pay and labor costs share the unit of inflation, and its chart, but not its name or its 2% line. */
const pay = (l) => Boolean(l.entry.labels) && l.entry.unit === "pct";
const titleOf = (chart) =>
  chart.unit !== "pct" || !chart.lines.some(pay)
    ? UNITS[chart.unit].title
    : chart.lines.every(pay)
      ? "Pay and labor costs"
      : "Inflation, pay and labor costs";
/** The name of a month without a value: that of the quarter for a quarterly series. */
export const gapName =
  (lines) =>
  (m, any = false) => {
    const own = lines.filter((l) => any || (l.entry.gaps && m in l.entry.gaps));
    return own.length && own.every((l) => l.entry.published === "quarterly")
      ? quarterName(quarterOf(m))
      : month(m);
  };
/** The lines a missing month concerns, by name, when it concerns only some of a chart's lines: "Atlanta Fed". */
export function gapOwners(lines, m, hasGap = (l) => Boolean(l.entry.gaps && m in l.entry.gaps)) {
  const own = lines.filter((l) => hasGap(l, m));
  if (!own.length || own.length === lines.length) return "";
  const full = (l) => l.entry.short ?? l.entry.line ?? l.entry.name;
  const lead = (l) => full(l).split(",")[0];
  const names = [
    ...new Set(
      own.map((l) => (lines.some((x) => full(x) !== full(l) && lead(x) === lead(l)) ? full(l) : lead(l))),
    ),
  ];
  return names.join(", ").length <= 40
    ? names.join(", ")
    : `${names.length} of ${new Set(lines.map(full)).size} series`;
}
/** A chart's title says what is in it: names for up to three lines, the unit beyond. */
export function title(chart) {
  if (chart.key !== chart.unit && UNITS[chart.key]) return UNITS[chart.key].title;
  const names = [...new Set(chart.lines.map((l) => l.entry.name))];
  const rates = [...new Set(chart.lines.filter(told).map((l) => l.rateLabel))];
  // names that hold commas are set apart by semicolons
  const what =
    names.length <= 3
      ? names.length < 2
        ? names[0]
        : names.some((n) => n.includes(","))
          ? names.join("; ")
          : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : `${titleOf(chart)}, ${names.length} series`;
  return chart.unit === "idx" || !rates.length
    ? what
    : `${what}${names.length < 2 ? "," : ":"} ${rates.length < 2 ? rates[0] : `${rates.slice(0, -1).join(", ")} and ${rates.at(-1)}`}`;
}

/** Whether a series has one value a quarter, named by its quarter. */
export const byQuarter = (entry) =>
  Boolean(entry.quarterly) || Boolean(entry.labels && entry.published === "quarterly");
const rhythm = (lines) =>
  lines.every((l) => byQuarter(l.entry))
    ? "quarterly"
    : lines.every((l) => l.entry.published)
      ? "at each source’s own dates"
      : lines.some((l) => byQuarter(l.entry))
        ? "monthly and quarterly"
        : "monthly";

export function subtitle(chart, s, span) {
  const unit =
    chart.unit === "idx"
      ? `Index, ${s.freq === "q" ? quarterName(quarterOf(s.base)) : month(s.base)} = 100`
      : `${UNITS[chart.unit].unit}${chart.lines.every((l) => l.rate === "val" && l.entry.own && l.unit !== "share") ? ", author’s calculations" : ""}`;
  return `${unit}, ${s.freq === "q" ? "quarterly" : rhythm(chart.lines)}, ${month(span.from)} to ${month(span.to)}.`;
}

/** Whether, and where, the 2% line is drawn: on yearly rates, and on m/m at the monthly pace of
 * 2% a year. Shares, indexes, contributions and unit costs have none, nor does a chart of pay and
 * labor costs only, nor one that mixes changes of prices and of other things: the 2% is for inflation. */
export const reference = (unit, data, lines = []) =>
  lines.length && lines.every(pay)
    ? null
    : unit === "pct"
      ? { value: data.goal, label: `${data.goal}%` }
      : unit === "mm"
        ? { value: data.pace, label: `${data.goal}% annual rate` }
        : null;

/* ---- Sources ---- */

/** Each source once, with the series it covers: [{text, anchor, names, credit}]. */
export function sources(entries) {
  const out = new Map();
  for (const e of entries) {
    const key = e.credit ?? e.origin;
    if (!out.has(key))
      out.set(key, {
        text: e.origin,
        anchor: e.anchor,
        credit: e.credit ?? null,
        page: e.page ?? null,
        retrieved: e.retrieved ?? null,
        stale: Boolean(e.stale),
        names: [],
      });
    out.get(key).names.push(e.name);
  }
  return [...out.values()];
}
/** The credit a Bank or the Treasury asks for, the date read, and the license; "" for others. */
export const creditText = (s) =>
  s.credit
    ? `${s.credit.replace(/^Source: /, "").replace(/\.$/, "")}. Retrieved ${day(s.retrieved)}${s.stale ? "; the last good data, as the source could not be read on the last update" : ""}. Not under this site's CC BY license.`
    : "";
/** One source as a sentence, for the CSV and the image. */
export const sourceText = (s) => `${s.names.join("; ")}: ${creditText(s) || `${s.text}.`}`;

/** "to date", "preliminary" or "" for a series' value at a month. */
export const statusAt = (entry, m) => statusOf(entry, entry.last, m);

/** The names, in the note under a chart, of the series shown but in no file. */
export const NO_FILE = { gdpnow: "The Atlanta Fed’s GDPNow", other: "The Philadelphia Fed survey" };

/* ---- CSV: exactly the lines and periods shown ---- */

/** The lines a file may hold: a series shown but not offered as a download is left out. */
export const inFiles = (lines) => lines.filter((l) => l.entry.download !== false);

export function table(all, freq, span) {
  const lines = inFiles(all);
  const keys = [...new Set(lines.flatMap((l) => l.points.map((p) => p.month)))]
    .filter((m) => m >= span.from && m <= span.to)
    .sort();
  const at = lines.map((l) => new Map(l.points.map((p) => [p.month, p.value])));
  const entries = [...new Map(lines.map((l) => [l.entry.id, l.entry])).values()];
  // a month still running, or a value to be revised: the column is there when a value shown is one
  const state = keys.map((m) =>
    lines
      .filter((l, i) => (at[i].get(m) ?? null) !== null && statusAt(l.entry, m))
      .map((l) => `${l.entry.name}: ${statusAt(l.entry, m)}`)
      .join("; "),
  );
  const status = state.some(Boolean);
  return {
    name: `chart-${freq === "q" ? "quarterly-" : ""}${span.from}-to-${span.to}`,
    columns: [
      freq === "q" ? "quarter" : "month",
      ...lines.map((l) => `${l.entry.name}, ${l.unitLabel}`),
      ...(status ? ["status"] : []),
    ],
    rows: [
      ...keys.map((m, i) => [
        freq === "q" ? quarterOf(m) : m,
        ...at.map((x) => x.get(m) ?? null),
        ...(status ? [state[i]] : []),
      ]),
      [],
      ["Sources"],
      ...sources(entries).map((s) => [sourceText(s)]),
    ],
  };
}
/** The unit of a line in the CSV and the numbers table: "y/y, %", "index, Jan 2020 = 100". */
export const unitLabel = (entry, key, freq, base) => {
  const unit = unitOf(entry, key);
  if (unit === "idx") return `index, ${freq === "q" ? quarterName(quarterOf(base)) : month(base)} = 100`;
  if (entry.labels)
    return [
      told({ entry, rate: key }) ? rateLabel(entry, key, freq) : "",
      {
        jobs: "thousands",
        joblevel: "thousands",
        homes: "thousands",
        homestock: "thousands",
        ratio: "ratio",
        rule: "pp",
        pp: "pp",
        hiring: "index",
        output: "index",
        pts: "",
        ratiochange: "",
      }[unit] ?? "%",
    ]
      .filter(Boolean)
      .join(", ");
  if (key === "val" && entry.own && unit !== "share") return "level, author’s calculations, %";
  return key === "val"
    ? {
        pct: "%",
        cost: "unit costs, %",
        own: "own prices, %",
        diffusion: "index",
        share: "share, %",
        pp: "pp",
        points: "index",
      }[unit]
    : `${rateLabel(entry, key, freq)}, %`;
};

/* ---- Search ---- */

/** Everyday words for what the agencies call something else. */
export const WORDS = {
  gas: ["gasoline", "natural gas", "motor fuel"],
  petrol: ["gasoline"],
  fuel: ["fuel", "gasoline"],
  groceries: ["food and drink at home", "food and nonalcoholic drinks", "food (cpi)"],
  grocery: ["food and drink at home", "food and nonalcoholic drinks", "food (cpi)"],
  car: ["motor vehicle", "vehicles", "cars"],
  cars: ["motor vehicle", "vehicles"],
  auto: ["motor vehicle", "vehicles", "car "],
  rent: ["rent", "housing (", "shelter ("],
  supercore: ["core services excluding"],
  oer: ["owners equivalent rent", "homeowners"],
  doctor: ["physician"],
  doctors: ["physician"],
  hospital: ["hospital"],
  medicine: ["drugs", "pharmaceutical", "prescription"],
  drugs: ["pharmaceutical", "prescription"],
  medical: ["health"],
  airfare: ["air passenger", "air transportation"],
  airfares: ["air passenger", "air transportation"],
  flights: ["airfare", "air passenger"],
  restaurants: ["meals", "food away"],
  restaurant: ["meals", "food away"],
  phone: ["telephone", "cellular", "telecommunication"],
  wages: ["wage", "earnings", "cost index", "compensation"],
  wage: ["wage", "earnings", "cost index", "compensation"],
  pay: ["wage", "earnings", "compensation"],
  salary: ["earnings", "salaries"],
  salaries: ["earnings", "salaries"],
  eci: ["employment cost index"],
  payrolls: ["jobs"],
  payroll: ["jobs"],
  employment: ["jobs", "employment"],
  jobless: ["unemploy"],
  joblessness: ["unemploy"],
  unemployed: ["unemploy"],
  vacancies: ["openings"],
  vacancy: ["openings"],
  jolts: ["openings", "hires", "quits", "separations"],
  layoffs: ["layoffs"],
  recession: ["sahm"],
  hiring: ["hires"],
  tips: ["breakeven"],
  bond: ["breakeven"],
  bonds: ["breakeven"],
  markets: ["breakeven", "market"],
  households: ["expected inflation"],
  survey: ["expected"],
  forecasters: ["forecasters"],
  fomc: ["fed officials"],
  ceo: ["ceos"],
  ceos: ["ceos"],
  tuition: ["college"],
  school: ["education"],
  college: ["higher education"],
  power: ["electricity"],
  clothes: ["clothing"],
  booze: ["alcoholic"],
  wholesale: ["ppi"],
  deflator: ["gdp price", "domestic purchases"],
  widespread: ["at or above"],
  breadth: ["at or above"],
  tariff: ["import"],
  tariffs: ["import"],
};
const plain = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "");
const haystacks = new WeakMap();
const haystack = (e) => {
  if (!haystacks.has(e))
    haystacks.set(e, {
      name: plain(e.name),
      all: plain(
        [e.name, e.words, e.monitor, e.group, e.explain, e.source, e.origin, e.credit]
          .filter(Boolean)
          .join(" "),
      ),
    });
  return haystacks.get(e);
};

/**
 * The catalog filtered by a query and grouped by monitor, then by topic: [{monitor, group, entries}]. Every word must be found in a
 * series' name, official name, group, description or source; an everyday word also finds what it
 * stands for. Names that match come first within the list.
 */
export function search(catalog, query = "", topic = "") {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const hit = (e) => {
    const { name, all } = haystack(e);
    let score = 0;
    for (const w of words) {
      const direct = all.includes(w);
      const meant = (WORDS[w] ?? []).some((x) => name.includes(x));
      if (!direct && !meant) return 0;
      score += name.startsWith(w)
        ? 4
        : new RegExp(`\\b${w.replace(/[^a-z0-9]/g, "\\$&")}`).test(name)
          ? 3
          : meant
            ? 2
            : 1;
    }
    return (score || 1) + (words.length > 1 && name.includes(words.join(" ")) ? 5 : 0); // the words as typed come first
  };
  const found = catalog
    .filter((e) => !topic || topicOf(e) === topic)
    .map((e) => [e, hit(e)])
    .filter(([, n]) => n);
  const groups = new Map();
  for (const [e, n] of found) {
    if (!groups.has(topicOf(e)))
      groups.set(topicOf(e), { monitor: e.monitor, group: e.group, best: 0, entries: [] });
    const g = groups.get(topicOf(e));
    g.best = Math.max(g.best, n);
    g.entries.push([e, n]);
  }
  const list = [...groups.values()];
  if (words.length) {
    const best = (g) => Math.max(...list.filter((x) => x.monitor === g.monitor).map((x) => x.best));
    list.sort(
      (a, b) => best(b) - best(a) || ORDER.indexOf(a.monitor) - ORDER.indexOf(b.monitor) || b.best - a.best,
    );
    for (const g of list) g.entries.sort((a, b) => b[1] - a[1]);
  }
  return list.map((g) => ({ monitor: g.monitor, group: g.group, entries: g.entries.map(([e]) => e) }));
}
const ORDER = ["Inflation", "Labor market", "Real activity"];
/** The heading of a topic in the list: "Real activity › House prices". */
export const topicOf = (e) => `${e.monitor} › ${e.group}`;

/** A panel's "Add to chart" link: the builder adds the series to the reader's chart. */
export const addLink = (base, id, key) => `${base}chart-builder/?chart-add=${id}*${key}`;
