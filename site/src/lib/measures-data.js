// Compare inflation measures' rows at build time, with the series we may show but not offer as a
// file (config/sources.yaml, `download: false`) put back in their places. They are kept apart in
// display_only.json, so that no CSV and no file under data/ holds them: a page carries their
// history itself (`held`: {id: {month: value}}).
import { readJson } from "./data.js";

export function measures() {
  const file = readJson("pce_alternatives.json");
  const apart = readJson("display_only.json");
  for (const g of file.groups) {
    for (const { place, ...row } of apart.groups[g.id] ?? [])
      g.rows.splice(place, 0, { ...row, download: false });
  }
  return { file, held: apart.history };
}
