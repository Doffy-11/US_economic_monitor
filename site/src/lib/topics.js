// The topic pages: one tab each. `section` is the id the old single page used, so old links
// with #section can be sent to the right page; `prefix` is the start of the page's settings.
import { normalise } from "./url.js";

export const TOPICS = [
  { id: "overview", label: "Overview", path: "" },
  { id: "pulse", label: "Pulse", path: "pulse/", section: "pulse", prefix: "pulse-" },
  { id: "moved", label: "What moved", path: "what-moved/", section: "moved", prefix: "moved-" },
  { id: "breadth", label: "Breadth", path: "breadth/", section: "breadth", prefix: "breadth-" },
  { id: "path", label: "Path to 2%", path: "path/", section: "path", prefix: "path-" },
  { id: "gauges", label: "Gauges", path: "gauges/", section: "gauges", prefix: "gauges-" },
  { id: "notes", label: "Notes", path: "notes/", section: "release-note" },
];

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
