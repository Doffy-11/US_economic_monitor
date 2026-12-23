// The San Francisco Fed's series of Contributions over time, at build time, exactly as in
// pce_alternatives_history.json, with BEA's published y/y beside them.
import { bankSeries } from "./bank-data.js";
import { readJson } from "./data.js";
import { BANK_IDS } from "./parts-view.js";

export function bankFile() {
  const { months, rows } = bankSeries(BANK_IDS);
  const history = readJson("pce_alternatives_history.json");
  const published = (id) => months.map((m) => history.rows[id].yy[history.months.indexOf(m)] ?? null);
  return { months, rows, totals: { core: published("core"), headline: published("pce") } };
}
