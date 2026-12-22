// Short names for the ends of a chart's lines: at most MOST letters, one per series, no two
// alike. Measures with long names have one written here; a category's name is shortened in the
// middle, and keeps its index: "Meals … employees (PCE)". The full name is in the list of series.
export const MOST = 28;

const SHORT = {
  dallas_trimmed: "Trimmed PCE (Dallas Fed)",
  services_ex_housing: "Core serv. ex housing (PCE)", core_ex_health: "Core PCE ex health care", core_ex_both: "Core PCE ex housing, health",
  core_ex_housing_used: "Core PCE ex housing, cars", core_ex_housing: "Core PCE ex housing",
  sf_cyclical: "Cyclical core PCE (SF Fed)", sf_acyclical: "Acyclical core PCE (SF Fed)",
  sf_supply_headline: "Supply, PCE (SF Fed)", sf_demand_headline: "Demand, PCE (SF Fed)", sf_ambiguous_headline: "Ambiguous, PCE (SF Fed)",
  sf_supply_core: "Supply, core PCE (SF Fed)", sf_demand_core: "Demand, core PCE (SF Fed)", sf_ambiguous_core: "Ambiguous, core PCE (SF Fed)",
  sf_ismi: "Shock Momentum (SF Fed)", ny_mct: "Core Trend (NY Fed)",
  cpi_services_ex_energy: "Services ex energy (CPI)", cpi_services_ex_shelter: "Core serv. ex shelter (CPI)",
  atl_sticky: "Sticky CPI (Atlanta Fed)", atl_core_sticky: "Core sticky CPI (Atl. Fed)", atl_flexible: "Flexible CPI (Atlanta Fed)", atl_core_flexible: "Core flexible CPI (Atl. Fed)",
  ppi_fd_core: "PPI ex food, energy, trade", import_ex_fuels: "Import prices ex fuels", domestic_purchases: "Domestic purchases prices",
  ny_sce_1y: "Households, 1 year (NY Fed)", ny_sce_3y: "Households, 3 years (NY Fed)", ny_sce_5y: "Households, 5 years (NY Fed)",
  atl_bie: "Firms’ unit costs (Atl. Fed)", be5: "5-year breakeven", be10: "10-year breakeven", be5y5y: "5y5y forward breakeven",
};
// "Core PCE spending at or above 3%" and its likes, by pattern
const patterned = (name) => name.replace(/^All-items (PCE|CPI) /, "$1 ").replace(/^(PCE|CPI) (spending|categories)/, "All $1 $2").replace(/at or above /, "≥").replace(/below /, "<");

/** The start and the last word or words of a name, joined by "…", with its "(PCE)" kept. */
function middle(name, tail) {
  const [, body, index] = name.match(/^(.*?)( \((?:PCE|CPI|PPI)\))?$/);
  const words = body.split(" ");
  const end = words.slice(-tail).join(" ");
  const room = MOST - (index?.length ?? 0) - end.length - 3;
  let start = "";
  for (const w of words.slice(0, -tail)) {
    if (`${start} ${w}`.trim().length > room) break;
    start = `${start} ${w}`.trim();
  }
  return room > 0 && start ? `${start.replace(/[,;]$/, "")} … ${end}${index ?? ""}` : null;
}

/** {id: short name} for the whole catalog. */
export function shortNames(catalog) {
  const used = new Set();
  const out = new Map();
  const take = (e, label) => {
    if (!label || label.length > MOST || used.has(label)) return false;
    used.add(label);
    out.set(e.id, label);
    return true;
  };
  // whole names first, so that a shortened one never takes the name of another series
  for (const e of catalog) if (!SHORT[e.id]) take(e, e.name);
  for (const e of catalog) {
    if (out.has(e.id) || take(e, SHORT[e.id]) || take(e, patterned(e.name))) continue;
    const [, body, index] = e.name.match(/^(.*?)( \((?:PCE|CPI|PPI)\))?$/);
    const cut = (n) => `${body.slice(0, MOST - (index?.length ?? 0) - 1 - String(n).length).trimEnd()}…${n}${index ?? ""}`;
    if (take(e, middle(e.name, 1)) || take(e, middle(e.name, 2)) || take(e, middle(e.name, 3)) || take(e, cut(""))) continue;
    for (let n = 2; !take(e, cut(n)); n++);
  }
  return out;
}
