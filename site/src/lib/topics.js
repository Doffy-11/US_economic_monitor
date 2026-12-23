// The topic pages, in the order of the menu. `label` is the menu's name for a page and `name` the
// one used everywhere else (titles, tabs, links in text), where the two differ. `section` is the id
// the old single page used, so old links with #section can be sent to the right page; `prefix` is
// the start of the page's settings.
import { normalise } from "./url.js";

const MEASURES = "Inflation rates";
const PARTS = "Inflation decomposition";
const MOVERS = "Movers and breadth";
export const TOPICS = [
  { id: "overview", label: "Overview", path: "", prefix: "overview-" },
  // took in Underlying inflation (once "gauges"): its old addresses come here
  { id: "alternatives", label: "Compare inflation measures", path: "all-measures/", section: "gauges", prefix: "alt-", group: MEASURES, old: ["alternative-measures/", "underlying-inflation/", "gauges/"] },
  // replaced the Inflation rates page (once "pulse"), and opens the chart an old link showed
  { id: "builder", label: "Build a chart", path: "chart-builder/", section: "pulse", prefix: "chart-", was: "pulse-", group: MEASURES, old: ["inflation-rates/", "pulse/"] },
  { id: "breakdown", label: "By category", name: "Inflation by category", path: "breakdown/", prefix: "breakdown-", group: PARTS, old: ["pce-breakdown/"] },
  { id: "parts", label: "By goods, housing and services", name: "Inflation by goods, housing and services", path: "goods-housing-services/", prefix: "parts-", group: PARTS },
  { id: "supply", label: "By supply and demand", name: "Inflation by supply and demand", path: "supply-and-demand/", prefix: "supply-", group: PARTS },
  { id: "moved", label: "What moved this month", path: "what-moved-this-month/", section: "moved", prefix: "moved-", group: MOVERS, old: ["what-moved/"] },
  { id: "breadth", label: "Inflation breadth", path: "how-widespread/", section: "breadth", prefix: "breadth-", group: MOVERS, old: ["breadth/"] },
  { id: "expect", label: "Inflation expectations", path: "expectations/", prefix: "expect-", group: "Outlook" },
  { id: "path", label: "Path to 2%", path: "path-to-2-percent/", section: "path", prefix: "path-", group: "Outlook", old: ["path/"] },
  { id: "notes", label: "Release notes", path: "release-notes/", section: "release-note", group: "Reference", old: ["notes/"] },
  { id: "methods", label: "Methods and glossary", path: "methods/", group: "Reference" },
];
/** A page's name outside the menu, by its id. */
export const nameOf = (id) => {
  const t = TOPICS.find((x) => x.id === id);
  return t.name ?? t.label;
};
/** Whether a setting belongs to a page, under its current or its former name. */
export const owns = (t, name) => Boolean((t.prefix && name.startsWith(t.prefix)) || (t.was && name.startsWith(t.was)));

/** The sidebar: [{ group (null for Overview), items }], in order. */
export function groups() {
  const out = [];
  for (const t of TOPICS) {
    const last = out.at(-1);
    if (last && last.group === (t.group ?? null)) last.items.push(t);
    else out.push({ group: t.group ?? null, items: [t] });
  }
  return out;
}

/**
 * Where an address of the old one-page site belongs: the page named by its #section, or else
 * the page of its first setting. Only that page's settings are kept, under their current names.
 * Returns { path, search } or null when the address is already right for the overview.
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
