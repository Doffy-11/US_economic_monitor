// Inflation by goods, housing and services: what each adds to core inflation. Pure functions of
// core_parts.json and the settings.
import { month, rate, signed } from "./format.js";
import { short } from "./labels.js";

export const INDEXES = { pce: "PCE", cpi: "CPI" };
export const RATES = { yy: short("yy"), "3m": short("ann3") };
export const SHOWS = { contribution: "Contributions", rate: "Each part's own rate" };
/** The three parts by index: CPI's housing is the published shelter index. */
export const NAMES = {
  pce: ["Core goods", "Housing", "Core services excluding housing"],
  cpi: ["Core goods", "Shelter", "Core services excluding shelter"],
};
export const SHORT = { pce: ["Goods", "Housing", "Other services"], cpi: ["Goods", "Shelter", "Other services"] };
export const CORE = { pce: "Core PCE", cpi: "Core CPI" };
/** The same series in Build a chart: core and its three parts. */
export const BUILDER = {
  pce: ["core", "core_goods", "housing", "services_ex_housing"],
  cpi: ["cpi_core", "cpi_core_goods", "cpi_shelter", "cpi_services_ex_shelter"],
};
export const SOURCE = {
  pce: "U.S. Bureau of Economic Analysis; contributions are our calculation",
  cpi: "U.S. Bureau of Labor Statistics; contributions, and core services excluding shelter, are our calculation",
};

/** [{month, core, contribution: [3], rate: [3], gap}] for one index and rate. */
export const rows = (file, s) => file.series[s.index][s.rate].map(([m, core, a, b, c, x, y, z, gap]) => ({ month: m, core, contribution: [a, b, c], rate: [x, y, z], gap }));

export function title(s) {
  const what = `${CORE[s.index]}, ${RATES[s.rate]}`;
  return s.what === "rate" ? `${what}: core and each part's own rate` : `${what}: what goods, ${s.index === "cpi" ? "shelter" : "housing"} and other services add`;
}

/** The gap between the three contributions and the published rate, latest month and largest shown. */
export function gapText(shown, s) {
  const known = shown.filter((r) => r.gap !== null);
  if (!known.length || s.what === "rate") return "";
  const last = known.at(-1);
  const most = known.reduce((a, b) => (Math.abs(b.gap) > Math.abs(a.gap) ? b : a));
  const sum = last.contribution.reduce((a, b) => a + b, 0);
  return `${month(last.month)}: the three parts add up to ${rate(sum, 2)}, against ${rate(last.core, 2)}% published for ${CORE[s.index].replace("Core", "core")}: a gap of ${signed(last.gap, 2)} pp. Largest gap in the months shown: ${signed(most.gap, 2)} pp (${month(most.month)}).`;
}
