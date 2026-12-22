// The topic pages: one tab each. `section` is the id the old single page used, so old links
// with #section can be sent to the right page; `prefix` is the start of the page's settings.
import { normalise } from "./url.js";

export const TOPICS = [
  { id: "overview", label: "Overview", path: "", prefix: "overview-" },
  // The Chart builder replaced Inflation rates (once "pulse"), and opens the chart an old link showed
  { id: "builder", label: "Chart builder", path: "chart-builder/", section: "pulse", prefix: "chart-", was: "pulse-", group: "How high is inflation?", old: ["inflation-rates/", "pulse/"] },
  // All measures took in Underlying inflation (once "gauges"): its old addresses come here
  { id: "alternatives", label: "All measures", path: "all-measures/", section: "gauges", prefix: "alt-", group: "How high is inflation?", old: ["alternative-measures/", "underlying-inflation/", "gauges/"] },
  { id: "breakdown", label: "Breakdown", path: "breakdown/", prefix: "breakdown-", group: "What is behind it?", old: ["pce-breakdown/"] },
  { id: "parts", label: "Goods, housing and services", path: "goods-housing-services/", prefix: "parts-", group: "What is behind it?" },
  { id: "moved", label: "What moved this month", path: "what-moved-this-month/", section: "moved", prefix: "moved-", group: "What is behind it?", old: ["what-moved/"] },
  { id: "breadth", label: "How widespread", path: "how-widespread/", section: "breadth", prefix: "breadth-", group: "What is behind it?", old: ["breadth/"] },
  { id: "supply", label: "Supply and demand", path: "supply-and-demand/", prefix: "supply-", group: "What is behind it?" },
  { id: "expect", label: "Expectations", path: "expectations/", prefix: "expect-", group: "What could come next?" },
  { id: "path", label: "Path to 2%", path: "path-to-2-percent/", section: "path", prefix: "path-", group: "What could come next?", old: ["path/"] },
  { id: "notes", label: "Release notes", path: "release-notes/", section: "release-note", group: "Reference", old: ["notes/"] },
  { id: "methods", label: "Methods and glossary", path: "methods/", group: "Reference" },
];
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
