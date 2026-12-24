// The Real activity monitor's files, at build time (data/processed/activity/, written by pipeline/export/activity.py).
// GDPNow is shown but in no file the site offers: its numbers come from display_only.json, are written into the
// pages that show them, and each row says `download: false` (config/sources.yaml).
import { readJson } from "./data.js";

let cache = null;
/** {file: groups and rows, with `held`: {id: {month: value}} of the rows in no file; history; release} */
export function measures() {
  if (cache) return cache;
  const [file, only] = [readJson("activity/compare.json"), readJson("activity/display_only.json")];
  const groups = file.groups.map((g) => {
    const rows = [...g.rows];
    for (const { place, ...row } of only.groups[g.id] ?? [])
      rows.splice(place, 0, { ...row, download: false });
    return { ...g, rows };
  });
  cache = {
    file: { ...file, groups, held: only.history },
    history: readJson("activity/history.json"),
    release: readJson("activity/release.json"),
  };
  return cache;
}

/** The nowcasts: {quarter, first, gaps, models: {gdpnow, ny_nowcast}, publishers}, GDPNow included. */
export function nowcasts() {
  const file = readJson("activity/nowcasts.json");
  const sources = {
    ...readJson("activity/external.json").sources,
    ...readJson("activity/display_only.json").sources,
  };
  return { ...file, models: { ...readJson("activity/display_only.json").nowcasts, ...file.models }, sources };
}
export const gdp = () => readJson("activity/gdp.json");
