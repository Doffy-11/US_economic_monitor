// The sources of each page and their dates, at build time (components/SourceDates.astro). The next date is worked
// out in the browser (calendar.js). A page's list is that of its figures; test/calendar.test.js checks it.
import { measures as activity } from "./activity-data.js";
import { quarterLabel } from "./alternatives-view.js";
import { periodOf } from "./calendar.js";
import { readJson } from "./data.js";
import { day, month } from "./format.js";
import { measures as labor } from "./labor-data.js";
import { measures as inflation } from "./measures-data.js";

export const calendar = () => readJson("calendar.json");

/** The outside sources, by their id in config/sources.yaml, with the names of the box. */
export const OUTSIDE = {
  dallas_trimmed: "Dallas Fed, trimmed mean PCE",
  sf_cyclical: "San Francisco Fed, cyclical and acyclical PCE inflation",
  sf_supply_demand: "San Francisco Fed, supply- and demand-driven PCE inflation",
  sf_ismi: "San Francisco Fed, Inflation Shock Momentum Index",
  ny_mct: "New York Fed, Multivariate Core Trend",
  atlanta_sticky: "Atlanta Fed, sticky-price CPI",
  ny_sce: "New York Fed, Survey of Consumer Expectations",
  michigan: "University of Michigan, Surveys of Consumers",
  cleveland_sofie: "Cleveland Fed, Survey of Firms’ Inflation Expectations",
  atlanta_bie: "Atlanta Fed, Business Inflation Expectations",
  richmond: "Richmond Fed, business surveys",
  ny_empire: "New York Fed, Empire State Manufacturing Survey",
  ny_leaders: "New York Fed, Business Leaders Survey",
  dallas_tmos: "Dallas Fed, Texas Manufacturing Outlook Survey",
  dallas_tssos: "Dallas Fed, Texas Service Sector Outlook Survey",
  philly_spf: "Philadelphia Fed, Survey of Professional Forecasters",
  fomc_sep: "FOMC, Summary of Economic Projections",
  cleveland_infexp: "Cleveland Fed, inflation expectations",
  frb_dkw: "Federal Reserve Board, TIPS model",
  frb_cie: "Federal Reserve Board, Index of Common Inflation Expectations",
  treasury_yields: "U.S. Treasury, yield curves",
  atlanta_wgt: "Atlanta Fed, Wage Growth Tracker",
  indeed: "Indeed Hiring Lab, Indeed Wage Tracker",
  sf_weather: "San Francisco Fed, weather-adjusted employment",
  plant_capacity: "Census Bureau, Quarterly Survey of Plant Capacity Utilization",
  gdpnow: "Atlanta Fed, GDPNow",
  ny_nowcast: "New York Fed, Staff Nowcast",
  sf_tfp: "San Francisco Fed, total factor productivity",
  trade_sales: "BEA, real manufacturing and trade sales",
};
/** The release or source a row of the Labor market or Real activity comes from, by its `family`. */
export const FAMILY = {
  gdp_detail: "gdp",
  wgt: "atlanta_wgt",
  weather: "sf_weather",
  plant: "plant_capacity",
  tfp: "sf_tfp",
};

const LABOR = ["jobs", "jolts", "eci", "weekly", "productivity", "real_earnings"];
const LABOR_MORE = ["atlanta_wgt", "indeed", "sf_weather", "plant_capacity"];
const ACTIVITY = [
  "gdp",
  "pce",
  "retail",
  "construction",
  "home_sales",
  "durable",
  "factory",
  "ip",
  "hpi",
  "productivity",
];
const ACTIVITY_MORE = ["trade_sales", "gdpnow", "ny_nowcast", "sf_tfp", "plant_capacity"];
const EXPECT = [
  "ny_sce",
  "michigan",
  "philly_spf",
  "cleveland_sofie",
  "atlanta_bie",
  "richmond",
  "ny_empire",
  "ny_leaders",
  "dallas_tmos",
  "dallas_tssos",
  "fomc_sep",
  "cleveland_infexp",
  "frb_dkw",
  "frb_cie",
  "treasury_yields",
];
const INFLATION = ["pce", "cpi", "ppi", "imports", "gdp"];
const INFLATION_MORE = [
  "dallas_trimmed",
  "sf_cyclical",
  "sf_supply_demand",
  "sf_ismi",
  "ny_mct",
  "atlanta_sticky",
  ...EXPECT,
];

/** The sources used on each page. Releases with a date first: of those that came out last on the same day, the first is named. */
export const SOURCES = {
  home: ["pce", "cpi", "jobs", "jolts", "gdp"],
  builder: [
    ...new Set([...INFLATION, ...LABOR, ...ACTIVITY, ...INFLATION_MORE, ...LABOR_MORE, ...ACTIVITY_MORE]),
  ],
  overview: ["pce", "cpi"],
  alternatives: [...INFLATION, ...INFLATION_MORE],
  pce: ["pce", "sf_cyclical", "sf_supply_demand"],
  cpi: ["cpi"],
  expect: EXPECT,
  moved: ["pce", "cpi"],
  breadth: ["pce", "cpi"],
  path: ["pce", "cpi"],
  own: ["pce"],
  labor: ["jobs", "jolts", "eci", "atlanta_wgt", "indeed", "fomc_sep"],
  labor_compare: [...LABOR, ...LABOR_MORE],
  jobs: ["jobs"],
  unemployment: ["jobs", "fomc_sep"],
  openings: ["jolts", "jobs"],
  wages: ["jobs", "eci", "real_earnings", "weekly", "productivity", "atlanta_wgt", "indeed"],
  jobs_moved: ["jobs"],
  hiring: ["jobs"],
  // real retail sales are divided by the CPI, real orders by producer prices
  activity: ["gdp", "pce", "retail", "cpi", "construction", "ip", "gdpnow", "ny_nowcast", "fomc_sep"],
  activity_compare: [...ACTIVITY, "cpi", "ppi", ...ACTIVITY_MORE],
  gdp: ["gdp", "fomc_sep"],
  nowcasts: ["gdp", "gdpnow", "ny_nowcast"],
  consumers: ["pce", "retail", "cpi"],
  housing: ["construction", "home_sales", "hpi", "gdp"],
  business: [
    "gdp",
    "durable",
    "factory",
    "ip",
    "ppi",
    "productivity",
    "trade_sales",
    "sf_tfp",
    "plant_capacity",
  ],
  spending_moved: ["pce"],
  production: ["ip"],
};
export const hasSources = (topic) => Boolean(SOURCES[topic]);

const last = (list) => list.filter(Boolean).sort().at(-1);
let cache = null;
/** What the data hold: the last month of each release, in each monitor, and of each outside source. */
function held() {
  if (cache) return cache;
  const monitors = { inflation: inflation().file, labor: labor().file, activity: activity().file };
  const rows = Object.values(monitors).flatMap((f) => f.groups.flatMap((g) => g.rows));
  const one = (id) => rows.find((r) => r.id === id).as_of;
  const asOf = {
    inflation: { ...readJson("release.json").as_of, ppi: one("ppi_fd"), imports: one("import_all") },
    labor: labor().release.as_of,
    activity: activity().release.as_of,
  };
  const outside = {};
  for (const id of Object.keys(OUTSIDE)) {
    const mine = rows.filter((r) => r.publisher === id || (FAMILY[r.family] ?? r.family) === id);
    const through = last(mine.map((r) => r.through));
    const at = last(mine.map((r) => r.as_of));
    outside[id] = {
      page: mine.find((r) => r.page)?.page,
      latest: through
        ? day(through)
        : mine.every((r) => r.frequency === "quarterly")
          ? quarterLabel(at)
          : month(at),
    };
  }
  // read with BEA's other tables, on no schedule of its own
  Object.assign(outside.trade_sales, { page: "https://www.bea.gov/itable/national-gdp-and-personal-income" });
  const inputs = Object.fromEntries(
    ["inflation", "labor", "activity"].map((m) => [
      m,
      last(readJson(m === "inflation" ? "rates.json" : `${m}/release.json`).inputs.map((i) => i.retrieved)),
    ]),
  );
  return (cache = { asOf, outside, inputs });
}

/** { latest: { name, date } or null, retrieved, rows: [{ id, name, page, latest, released, retrieved }] } of a page of `monitor`. */
export function sourceDates(topic, monitor) {
  const [file, { asOf, outside, inputs }] = [calendar(), held()];
  const months = { ...asOf.activity, ...asOf.labor, ...asOf.inflation, ...asOf[monitor] };
  const until = last(Object.values(inputs));
  const rows = SOURCES[topic].map((id) => {
    const r = file.releases[id];
    if (!r)
      return {
        id,
        name: OUTSIDE[id],
        page: outside[id].page,
        latest: outside[id].latest,
        retrieved: file.retrieved[id] ?? inputs.activity,
      };
    // the last estimate of the period that was out when the data were read
    const out = r.dates.filter(([period, date]) => period === months[id] && date <= until);
    return {
      id,
      name: r.name,
      short: r.short ?? r.name,
      page: r.page,
      latest: periodOf(id, months[id]),
      released: last(out.map(([, date]) => date)) ?? null,
    };
  });
  const newest = last(rows.map((r) => r.released));
  return {
    rows,
    latest: newest ? { name: rows.find((r) => r.released === newest).short, date: newest } : null,
    retrieved: last(rows.map((r) => r.retrieved)),
  };
}
