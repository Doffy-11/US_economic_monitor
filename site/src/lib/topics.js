// The monitors, in the order of the top bar: only those with live pages.
// The pages: those of a monitor, in the order of its left menu, and those shared by every monitor
// (no `monitor`), in the top bar only. `label` is the menu's name for a page and `name` the
// one used everywhere else (titles, tabs, links in text), where the two differ. `section` is the id
// the old single page used, so old links with #section can be sent to the right page; `prefix` is
// the start of the page's settings; `old` lists its former addresses, each one alone or with the
// settings the old page had without writing them in its address.
import { normalise } from "./url.js";

export const SITE = "US Economic Monitor";
export const MONITORS = [
  { id: "inflation", label: "Inflation", path: "inflation/" },
  { id: "labor", label: "Labor market", path: "labor/" },
  { id: "activity", label: "Real activity", path: "activity/" },
];

const DATA = "Data";
const PARTS = "Breakdown";
const TOOLS = "Tools";
const INFLATION = [
  { id: "overview", label: "Overview", path: "inflation/", prefix: "overview-", old: ["release-notes/", "notes/"] },
  // took in Underlying inflation (once "gauges"): its old addresses come here
  { id: "alternatives", label: "Compare inflation measures", path: "inflation/all-measures/", section: "gauges", prefix: "alt-", group: DATA, old: ["all-measures/", "alternative-measures/", "underlying-inflation/", "gauges/"] },
  { id: "expect", label: "Inflation expectations", path: "inflation/expectations/", prefix: "expect-", group: DATA, old: ["expectations/"] },
  { id: "breakdown", label: "By category", name: "Inflation by category", path: "inflation/breakdown/", prefix: "breakdown-", group: PARTS, old: ["breakdown/", "pce-breakdown/"] },
  // took in Inflation by goods, housing and services and Inflation by supply and demand, and reads the settings of both
  { id: "parts", label: "Contributions over time", path: "inflation/contributions-over-time/", prefix: "parts-", was: "supply-", group: PARTS, old: ["contributions-over-time/", "goods-housing-services/", ["supply-and-demand/", "supply-scope=headline"]] },
  { id: "moved", label: "What moved this month", path: "inflation/what-moved-this-month/", section: "moved", prefix: "moved-", group: PARTS, old: ["what-moved-this-month/", "what-moved/"] },
  { id: "breadth", label: "Inflation breadth", path: "inflation/how-widespread/", section: "breadth", prefix: "breadth-", group: PARTS, old: ["how-widespread/", "breadth/"] },
  { id: "path", label: "Path to 2%", path: "inflation/path-to-2-percent/", section: "path", prefix: "path-", group: TOOLS, old: ["path-to-2-percent/", "path/"] },
];
const LABOR = [
  { id: "labor", label: "Overview", name: "Labor market overview", path: "labor/", prefix: "labor-" },
  { id: "labor_compare", label: "Compare labor market measures", path: "labor/all-measures/", group: DATA }, // its settings are those of the shared table ("alt-")
  { id: "unemployment", label: "Unemployment and participation", path: "labor/unemployment-and-participation/", prefix: "people-", group: DATA },
  { id: "openings", label: "Openings, hiring and quits", path: "labor/openings-hiring-and-quits/", prefix: "openings-", group: DATA },
  { id: "wages", label: "Wages and labor costs", path: "labor/wages-and-labor-costs/", prefix: "wages-", group: DATA },
  // the first and the third share their settings with Inflation's pages ("breakdown-", "moved-")
  { id: "industries", label: "By industry", name: "Jobs by industry", path: "labor/by-industry/", group: PARTS },
  { id: "jobs_parts", label: "Contributions over time", name: "Contributions to job growth", path: "labor/contributions-over-time/", prefix: "jobs-", was: "hiring-", group: PARTS, old: [["labor/breadth-of-hiring/", "jobs-split=hiring"]] }, // took in Breadth of hiring
  { id: "jobs_moved", label: "What moved this month", name: "What moved in jobs this month", path: "labor/what-moved-this-month/", group: PARTS },
];
// one list, without headings: each monitor has the pages its topic needs
const ACTIVITY = [
  { id: "activity", label: "Overview", name: "Real activity overview", path: "activity/", prefix: "activity-" },
  { id: "activity_compare", label: "Compare real activity measures", path: "activity/all-measures/" }, // the shared table's settings ("alt-")
  { id: "gdp", label: "GDP", path: "activity/gdp/", prefix: "gdp-" },
  { id: "nowcasts", label: "GDP nowcasts", path: "activity/gdp-nowcasts/", prefix: "nowcast-" },
  { id: "consumers", label: "Consumers", path: "activity/consumers/", prefix: "consumers-" },
  { id: "housing", label: "Housing", path: "activity/housing/", prefix: "housing-" },
  { id: "business", label: "Business and industry", path: "activity/business-and-industry/", prefix: "business-" },
];
const SHARED = [
  // replaced the Inflation rates page (once "pulse"), and opens the chart an old link showed
  { id: "builder", label: "Build a chart", path: "chart-builder/", section: "pulse", prefix: "chart-", was: "pulse-", old: ["inflation-rates/", "pulse/"] },
  { id: "methods", label: "Methods", name: "Methods and glossary", path: "methods/" },
];
export const TOPICS = [...INFLATION.map((t) => ({ monitor: "inflation", ...t })), ...LABOR.map((t) => ({ monitor: "labor", ...t })), ...ACTIVITY.map((t) => ({ monitor: "activity", ...t })), ...SHARED];
export const shared = () => TOPICS.filter((t) => !t.monitor);
export const pathOf = (id) => TOPICS.find((t) => t.id === id).path;
/** Every former address: [{ from, to, add }]. */
export const moves = () => TOPICS.flatMap((t) => (t.old ?? []).map((o) => ({ from: [o].flat()[0], to: t.path, add: Array.isArray(o) ? o[1] : "" })));
/** A page's name outside the menu, by its id. */
export const nameOf = (id) => {
  const t = TOPICS.find((x) => x.id === id);
  return t.name ?? t.label;
};
/** Whether a setting belongs to a page, under its current or its former name. */
export const owns = (t, name) => Boolean((t.prefix && name.startsWith(t.prefix)) || (t.was && name.startsWith(t.was)));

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
 * Returns { path, search } or null when the address names no page, or the overview.
 */
export function redirect(search, hash) {
  const params = normalise(search);
  const bySection = TOPICS.find((t) => t.section && `#${t.section}` === hash);
  const first = [...params.keys()][0];
  const topic = bySection ?? (first && TOPICS.find((t) => owns(t, first)));
  if (!topic || topic.id === "overview") return null;
  const kept = new URLSearchParams([...params].filter(([k]) => owns(topic, k)));
  const query = kept.toString();
  return { path: topic.path, search: query ? `?${query}` : "" };
}
