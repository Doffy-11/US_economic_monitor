// The monitors, in the order of the top bar: only those with live pages.
// The pages: those of a monitor, in the order of its left menu, and those shared by every monitor
// (no `monitor`), in the top bar only. `label` is the menu's name for a page and `name` the
// one used everywhere else (titles, tabs, links in text), where the two differ. `section` is the id
// the old single page used, so old links with #section can be sent to the right page; `prefix` is
// the start of the page's settings, `also` other starts that are its own; `old` lists its former
// addresses that only moved. An address whose settings decide where it goes is in FORMER.
import { normalise } from "./url.js";

export const SITE = "US Economic Monitor";
export const MONITORS = [
  { id: "inflation", label: "Inflation", path: "inflation/" },
  { id: "labor", label: "Labor market", path: "labor/" },
  { id: "activity", label: "Real activity", path: "activity/" },
];

// Data holds the topics, Breakdown the pages that look across all categories or industries, and Tools
// what readers play with; a heading is there only if it has pages (docs/DESIGN.md)
const DATA = "Data";
const PARTS = "Breakdown";
const TOOLS = "Tools";
const INFLATION = [
  {
    id: "overview",
    label: "Overview",
    name: "Inflation overview",
    path: "inflation/",
    prefix: "overview-",
    old: ["release-notes/", "notes/"],
  },
  // took in Underlying inflation (once "gauges"): its old addresses come here
  {
    id: "alternatives",
    label: "Compare inflation measures",
    path: "inflation/all-measures/",
    section: "gauges",
    prefix: "alt-",
    group: DATA,
  },
  // took in Inflation by category and Contributions over time, as CPI did: the two share these settings
  {
    id: "pce",
    label: "PCE",
    name: "PCE inflation",
    path: "inflation/pce/",
    prefix: "pce-",
    also: ["breakdown-", "parts-", "supply-"],
    group: DATA,
  },
  { id: "cpi", label: "CPI", name: "CPI inflation", path: "inflation/cpi/", prefix: "cpi-", group: DATA },
  {
    id: "expect",
    label: "Inflation expectations",
    path: "inflation/expectations/",
    prefix: "expect-",
    group: DATA,
    old: ["expectations/"],
  },
  {
    id: "moved",
    label: "What moved this month",
    name: "What moved in prices this month",
    path: "inflation/what-moved-this-month/",
    section: "moved",
    prefix: "moved-",
    group: PARTS,
    old: ["what-moved-this-month/", "what-moved/"],
  },
  {
    id: "breadth",
    label: "Inflation breadth",
    path: "inflation/how-widespread/",
    section: "breadth",
    prefix: "breadth-",
    group: PARTS,
    old: ["how-widespread/", "breadth/"],
  },
  {
    id: "path",
    label: "Path to 2%",
    path: "inflation/path-to-2-percent/",
    section: "path",
    prefix: "path-",
    group: TOOLS,
    old: ["path-to-2-percent/", "path/"],
  },
  {
    id: "own",
    label: "Make your own measure",
    name: "Make your own inflation measure",
    path: "inflation/make-your-own-measure/",
    group: TOOLS,
  }, // its setting is "alt-out", from when it was on the Compare page
];
const LABOR = [
  { id: "labor", label: "Overview", name: "Labor market overview", path: "labor/", prefix: "labor-" },
  { id: "labor_compare", label: "Compare labor market measures", path: "labor/all-measures/", group: DATA }, // its settings are those of the shared table ("alt-")
  { id: "jobs", label: "Jobs", path: "labor/jobs/", prefix: "jobs-", group: DATA }, // took in Jobs by industry (settings "breakdown-") and Contributions to job growth
  {
    id: "unemployment",
    label: "Unemployment and participation",
    path: "labor/unemployment-and-participation/",
    prefix: "people-",
    group: DATA,
  },
  {
    id: "openings",
    label: "Openings, hiring and quits",
    path: "labor/openings-hiring-and-quits/",
    prefix: "openings-",
    group: DATA,
  },
  {
    id: "wages",
    label: "Wages and labor costs",
    path: "labor/wages-and-labor-costs/",
    prefix: "wages-",
    group: DATA,
  },
  // shares its settings with Inflation's page ("moved-")
  {
    id: "jobs_moved",
    label: "What moved this month",
    name: "What moved in jobs this month",
    path: "labor/what-moved-this-month/",
    group: PARTS,
  },
  {
    id: "hiring",
    label: "Breadth of hiring",
    path: "labor/breadth-of-hiring/",
    prefix: "hiring-",
    group: PARTS,
  },
];
const ACTIVITY = [
  {
    id: "activity",
    label: "Overview",
    name: "Real activity overview",
    path: "activity/",
    prefix: "activity-",
  },
  {
    id: "activity_compare",
    label: "Compare real activity measures",
    path: "activity/all-measures/",
    group: DATA,
  }, // the shared table's settings ("alt-")
  { id: "gdp", label: "GDP", path: "activity/gdp/", prefix: "gdp-", group: DATA },
  { id: "nowcasts", label: "GDP nowcasts", path: "activity/gdp-nowcasts/", prefix: "nowcast-", group: DATA },
  { id: "consumers", label: "Consumers", path: "activity/consumers/", prefix: "consumers-", group: DATA },
  { id: "housing", label: "Housing", path: "activity/housing/", prefix: "housing-", group: DATA },
  {
    id: "business",
    label: "Business and industry",
    path: "activity/business-and-industry/",
    prefix: "business-",
    group: DATA,
  },
  {
    id: "spending_moved",
    label: "What moved this month",
    name: "What moved in consumer spending this month",
    path: "activity/what-moved-this-month/",
    group: PARTS,
  }, // settings "moved-"
  {
    id: "production",
    label: "Breadth of production",
    path: "activity/breadth-of-production/",
    prefix: "production-",
    group: PARTS,
  },
];
const SHARED = [
  // replaced the Inflation rates page (once "pulse"), and opens the chart an old link showed
  {
    id: "builder",
    label: "Build a chart",
    path: "chart-builder/",
    section: "pulse",
    prefix: "chart-",
    was: "pulse-",
    old: ["inflation-rates/", "pulse/"],
  },
  {
    id: "calendar",
    label: "Calendar",
    name: "Release calendar",
    path: "release-calendar/",
    prefix: "calendar-",
  },
  { id: "methods", label: "Methods", name: "Methods and glossary", path: "methods/" },
];
export const TOPICS = [
  ...INFLATION.map((t) => ({ monitor: "inflation", ...t })),
  ...LABOR.map((t) => ({ monitor: "labor", ...t })),
  ...ACTIVITY.map((t) => ({ monitor: "activity", ...t })),
  ...SHARED,
];
export const shared = () => TOPICS.filter((t) => !t.monitor);
export const pathOf = (id) => TOPICS.find((t) => t.id === id).path;

/* ---- Former addresses ---- */

/**
 * Former addresses whose settings decide the page and the view. Each has rules, and the first whose `if` holds
 * counts (a value, or true: the setting is there). `add`: settings the old page had without writing them in its
 * address; `drop` and `rename`: settings with no use, or another name, on the new page; `keep`: the only ones it reads.
 */
const [PCE, CPI, JOBS, HIRING, OWN, MEASURES] = ["pce", "cpi", "jobs", "hiring", "own", "alternatives"].map(
  (id) => pathOf(id),
);
const BY_CATEGORY = [
  { if: { "breakdown-index": "cpi" }, to: CPI, add: { "cpi-show": "categories" }, drop: ["breakdown-index"] },
  { to: PCE, add: { "pce-show": "categories" }, drop: ["breakdown-index"] },
];
// these pages opened on core inflation; the San Francisco Fed's splits are of PCE only
const OVER_TIME = [
  ...[
    { "parts-split": "supply" },
    { "parts-split": "cyclical" },
    { "supply-scope": true },
    { "supply-range": true },
  ].map((x) => ({ if: x, to: PCE, drop: ["parts-index"] })),
  { if: { "parts-index": "cpi" }, to: CPI, add: { "parts-split": "goods" }, drop: ["parts-index"] },
  { to: PCE, add: { "parts-split": "goods" }, drop: ["parts-index"] },
];
const JOBS_OVER_TIME = [
  {
    if: { "jobs-split": "hiring" },
    to: HIRING,
    drop: ["jobs-split", "jobs-figure"],
    rename: { "jobs-range": "hiring-range" },
  },
  { to: JOBS, drop: ["hiring-scope", "hiring-span"] },
];
/** Compare inflation measures held "Make your own" until December 2026. */
export const COMPARE_RULES = [{ if: { "alt-out": true }, to: OWN, keep: ["alt-out"] }, { to: MEASURES }];
const FORMER = {
  "breakdown/": BY_CATEGORY,
  "pce-breakdown/": BY_CATEGORY,
  "inflation/breakdown/": BY_CATEGORY,
  "contributions-over-time/": OVER_TIME,
  "goods-housing-services/": OVER_TIME,
  "inflation/contributions-over-time/": OVER_TIME,
  "supply-and-demand/": [{ to: PCE, add: { "supply-scope": "headline" } }],
  "labor/by-industry/": [{ to: JOBS, add: { "jobs-show": "industries" } }],
  "labor/contributions-over-time/": JOBS_OVER_TIME,
  ...Object.fromEntries(
    ["all-measures/", "alternative-measures/", "underlying-inflation/", "gauges/"].map((from) => [
      from,
      COMPARE_RULES,
    ]),
  ),
};
/** Where an address goes: { path, search }. Alone and without imports: the redirect pages carry its text (Redirect.astro). */
export function resolve(rules, search) {
  const asked = new URLSearchParams(search);
  const rule = rules.find((r) =>
    Object.entries(r.if ?? {}).every(([k, v]) => (v === true ? asked.has(k) : asked.get(k) === v)),
  );
  const out = new URLSearchParams();
  for (const [k, v] of asked)
    if (!(rule.drop ?? []).includes(k) && (!rule.keep || rule.keep.includes(k)))
      out.set(rule.rename?.[k] ?? k, v);
  for (const [k, v] of Object.entries(rule.add ?? {})) if (!out.has(k)) out.set(k, v);
  const query = out.toString();
  return { path: rule.to, search: query ? `?${query}` : "" };
}
/** Every former address: [{ from, rules }]. */
export const moves = () => [
  ...TOPICS.flatMap((t) => (t.old ?? []).map((from) => ({ from, rules: [{ to: t.path }] }))),
  ...Object.entries(FORMER).map(([from, rules]) => ({ from, rules })),
];

/** A page's name outside the menu, by its id. */
export const nameOf = (id) => {
  const t = TOPICS.find((x) => x.id === id);
  return t.name ?? t.label;
};
/** Whether a setting belongs to a page, under its current or its former name. */
export const owns = (t, name) => [t.prefix, t.was, ...(t.also ?? [])].some((p) => p && name.startsWith(p));

/** A monitor's left menu: [{ group (null for Overview), items }], in order. */
export function groups(monitor) {
  const out = [];
  for (const t of TOPICS.filter((x) => x.monitor === monitor)) {
    const last = out.at(-1);
    if (last && last.group === (t.group ?? null)) last.items.push(t);
    else out.push({ group: t.group ?? null, items: [t] });
  }
  return out;
}

/**
 * Where an address of the old one-page site belongs: the page named by its #section, or else
 * the page of its first setting. Only that page's settings are kept, under their current names.
 * A setting of a page that has moved since goes where that page's address would go.
 * Returns { path, search } or null when the address names no page, or the overview.
 */
export function redirect(search, hash) {
  const params = normalise(search);
  const bySection = TOPICS.find((t) => t.section && `#${t.section}` === hash);
  const first = [...params.keys()][0];
  const topic = bySection ?? (first && TOPICS.find((t) => owns(t, first)));
  if (!topic || topic.id === "overview") return null;
  const kept = new URLSearchParams([...params].filter(([k]) => owns(topic, k)));
  const rules =
    topic.id === "pce" && first
      ? first.startsWith("breakdown-")
        ? BY_CATEGORY
        : first.startsWith("pce-")
          ? null
          : OVER_TIME
      : { jobs: JOBS_OVER_TIME, alternatives: COMPARE_RULES }[topic.id];
  return resolve(rules ?? [{ to: topic.path }], kept);
}
