// The overview: one compact table of the latest rates, facts only. No verdicts.
import { readings } from "./pulse.js";
import { HORIZON_KEY } from "./labels.js";

export const ROWS = ["cpi_headline", "cpi_core", "pce_headline", "pce_core"];
export const HORIZONS = [1, 3, 6, 12];
export const columns = () => HORIZONS.map((h) => HORIZON_KEY[h]);

/** [{id, name, asOf, values: [m/m, 3m ann., 6m ann., y/y]}], in the pipeline's numbers. */
export function rows(file) {
  const data = readings(file);
  return ROWS.map((id) => ({ id, name: data[id].name, asOf: data[id].asOf, values: HORIZONS.map((h) => data[id].latest[h]) }));
}
