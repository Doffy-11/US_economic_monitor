// The topic pages: one tab each. `section` is the id the old single page used, so old links
// with #section can be sent to the right page; `prefix` is the start of the page's settings.
import { normalise } from "./url.js";

export const TOPICS = [
  { id: "overview", label: "Overview", path: "" },
  { id: "pulse", label: "Inflation rates", path: "inflation-rates/", section: "pulse", prefix: "pulse-", group: "Where inflation is", old: ["pulse/"] },
  { id: "breakdown", label: "PCE breakdown", path: "pce-breakdown/", prefix: "breakdown-", group: "Where inflation is" },
  { id: "alternatives", label: "All measures", path: "all-measures/", prefix: "alt-", group: "Where inflation is", old: ["alternative-measures/"] },
  { id: "gauges", label: "Underlying inflation", path: "underlying-inflation/", section: "gauges", prefix: "gauges-", group: "Where inflation is", old: ["gauges/"] },
  { id: "moved", label: "What moved this month", path: "what-moved-this-month/", section: "moved", prefix: "moved-", group: "What drives it", old: ["what-moved/"] },
  { id: "breadth", label: "How widespread", path: "how-widespread/", section: "breadth", prefix: "breadth-", group: "What drives it", old: ["breadth/"] },
  { id: "path", label: "Path to 2%", path: "path-to-2-percent/", section: "path", prefix: "path-", group: "Where it could go", old: ["path/"] },
  { id: "notes", label: "Release notes", path: "release-notes/", section: "release-note", group: "Reference", old: ["notes/"] },
  { id: "methods", label: "Methods and glossary", path: "methods/", group: "Reference" },
];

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
  const topic = bySection ?? (first && TOPICS.find((t) => t.prefix && first.startsWith(t.prefix)));
  if (!topic) return null;
  const kept = new URLSearchParams([...params].filter(([k]) => topic.prefix && k.startsWith(topic.prefix)));
  const query = kept.toString();
  return { path: topic.path, search: query ? `?${query}` : "" };
}
