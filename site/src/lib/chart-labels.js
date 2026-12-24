// Short names for the ends of a chart's lines: at most MOST letters, one per series, no two
// alike. Measures with long names have one written here; a category's name is shortened in the
// middle, and keeps its index: "Meals … employees (PCE)". The full name is in the list of series.
export const MOST = 28;

const SHORT = {
  dallas_trimmed: "Trimmed PCE (Dallas Fed)",
  services_ex_housing: "Core serv. ex housing (PCE)",
  core_ex_health: "Core PCE ex health care",
  core_ex_both: "Core PCE ex housing, health",
  core_ex_housing_used: "Core PCE ex housing, cars",
  core_ex_housing: "Core PCE ex housing",
  sf_cyclical: "Cyclical core PCE (SF Fed)",
  sf_acyclical: "Acyclical core PCE (SF Fed)",
  sf_cyclical_contribution: "Cyclical contrib. (SF Fed)",
  sf_acyclical_contribution: "Acyclical contrib. (SF Fed)",
  sf_supply_headline: "Supply, PCE (SF Fed)",
  sf_demand_headline: "Demand, PCE (SF Fed)",
  sf_ambiguous_headline: "Ambiguous, PCE (SF Fed)",
  sf_supply_core: "Supply, core PCE (SF Fed)",
  sf_demand_core: "Demand, core PCE (SF Fed)",
  sf_ambiguous_core: "Ambiguous, core PCE (SF Fed)",
  sf_ismi: "Shock Momentum (SF Fed)",
  ny_mct: "Core Trend (NY Fed)",
  cpi_services_ex_energy: "Services ex energy (CPI)",
  cpi_services_ex_shelter: "Core serv. ex shelter (CPI)",
  atl_sticky: "Sticky CPI (Atlanta Fed)",
  atl_core_sticky: "Core sticky CPI (Atl. Fed)",
  atl_flexible: "Flexible CPI (Atlanta Fed)",
  atl_core_flexible: "Core flexible CPI (Atl. Fed)",
  ppi_fd_core: "PPI ex food, energy, trade",
  import_ex_fuels: "Import prices ex fuels",
  domestic_purchases: "Domestic purchases prices",
  ny_sce_1y: "Households, 1 year (NY Fed)",
  ny_sce_3y: "Households, 3 years (NY Fed)",
  ny_sce_5y: "Households, 5 years (NY Fed)",
  mich_1y: "Households, 1 year (Mich.)",
  mich_5y: "Households, 5–10 y (Mich.)",
  ny_sce_gas: "Expected: gas (NY Fed)",
  ny_sce_food: "Expected: food (NY Fed)",
  ny_sce_rent: "Expected: rent (NY Fed)",
  ny_sce_medical: "Expected: medical (NY Fed)",
  ny_sce_college: "Expected: college (NY Fed)",
  ny_sce_home: "Expected: homes (NY Fed)",
  ny_sce_age_u40: "Ages under 40 (NY Fed)",
  ny_sce_age_40_60: "Ages 40 to 60 (NY Fed)",
  ny_sce_age_o60: "Ages over 60 (NY Fed)",
  ny_sce_edu_hs: "High school or less (NY Fed)",
  ny_sce_edu_some: "Some college (NY Fed)",
  ny_sce_edu_ba: "Bachelor’s or more (NY Fed)",
  ny_sce_inc_u50: "Under $50,000 (NY Fed)",
  ny_sce_inc_50_100: "$50,000–$100,000 (NY Fed)",
  ny_sce_inc_o100: "Over $100,000 (NY Fed)",
  sofie_1y: "CEOs, 12 months (Clev. Fed)",
  sofie_5y: "CEOs, 5 years (Clev. Fed)",
  atl_bie_long: "Unit costs, 5–10 y (Atl. Fed)",
  ric_mfg_paid_next: "Mfg paid, next 12m (Rich.)",
  ric_mfg_paid_past: "Mfg paid, last 12m (Rich.)",
  ric_mfg_received_next: "Mfg received, next 12m",
  ric_mfg_received_past: "Mfg received, last 12m",
  ric_svc_paid_next: "Non-mfg paid, next 12m",
  ric_svc_paid_past: "Non-mfg paid, last 12m",
  ric_svc_received_next: "Non-mfg received, next 12m",
  ric_svc_received_past: "Non-mfg received, last 12m",
  esms_paid_now: "NY mfg paid",
  esms_paid_next: "NY mfg paid, 6m ahead",
  esms_received_now: "NY mfg received",
  esms_received_next: "NY mfg received, 6m ahead",
  bls_paid_now: "NY services paid",
  bls_paid_next: "NY services paid, 6m ahead",
  bls_received_now: "NY services received",
  bls_received_next: "NY serv. received, 6m ahead",
  tmos_paid_now: "Texas mfg paid",
  tmos_paid_next: "Texas mfg paid, 6m ahead",
  tmos_received_now: "Texas mfg received",
  tmos_received_next: "Texas mfg rec., 6m ahead",
  tssos_paid_now: "Texas services paid",
  tssos_paid_next: "Texas serv. paid, 6m ahead",
  tssos_received_now: "Texas services selling",
  tssos_received_next: "Texas serv. selling, 6m ahead",
  spf_cpi_1y: "Forecasters: CPI, 1 year",
  spf_cpi_10y: "Forecasters: CPI, 10 years",
  spf_pce_q: "Forecasters: PCE, next qtr",
  spf_core_q: "Forecasters: core PCE, qtr",
  spf_pce_10y: "Forecasters: PCE, 10 years",
  fomc_pce_y0: "Fed: PCE this year",
  fomc_pce_y1: "Fed: PCE next year",
  fomc_pce_y2: "Fed: PCE in 2 years",
  fomc_pce_y3: "Fed: PCE in 3 years",
  fomc_pce_long: "Fed: PCE longer run",
  fomc_core_y0: "Fed: core PCE this year",
  fomc_core_y1: "Fed: core PCE next year",
  fomc_core_y2: "Fed: core PCE in 2 years",
  fomc_core_y3: "Fed: core PCE in 3 years",
  cle_1y: "Model, 1 year (Clev. Fed)",
  cle_5y: "Model, 5 years (Clev. Fed)",
  cle_10y: "Model, 10 years (Clev. Fed)",
  dkw_5y: "TIPS model, 5 years",
  dkw_10y: "TIPS model, 10 years",
  cie_spf: "Common, forecasters’ scale",
  cie_mich: "Common, households’ scale",
  // Real activity: what is counted after inflation says so, beside prices
  pce_goods: "Real spending, goods",
  pce_durable_goods: "Real spending, durables",
  pce_nondurable_goods: "Real spending, nondurables",
  pce_services: "Real spending, services",
  pce_housing_and_utilities: "Real spending, housing",
  pce_health_care: "Real spending, health care",
  pce_transportation_services: "Real spending, transport",
  pce_recreation_services: "Real spending, recreation",
  pce_food_services_and_accommodations: "Real spending, food services",
  pce_financial_services_and_insurance: "Real spending, finance",
  pce_other_services: "Real spending, other serv.",
  pce_nonprofit_institutions: "Real spending, nonprofits",
  retail_real_retail_and_food_services_sales: "Real retail sales",
  income_real_disposable_personal_income: "Real disposable income",
  income_real_personal_income_excluding_transfers: "Real income ex transfers",
  housing_purchase_only_house_price_index: "House prices (FHFA)",
  // jobs and volumes say so, beside prices
  jobs_trade_transportation_and_utilities: "Trade, transp., util. jobs",
  jobs_professional_and_business_services: "Prof., business serv. jobs",
  jobs_private_education_and_health_services: "Education and health jobs",
  jobs_private_educational_services: "Private education jobs",
  jobs_health_care_and_social_assistance: "Health, social assist. jobs",
  productivity_nonfarm_business: "Labor productivity",
  government_federal: "Real govt, federal",
  government_defense: "Real govt, defense",
  government_nondefense: "Real govt, nondefense",
  government_state_and_local: "Real govt, state and local",
  investment_equipment: "Real invest., equipment",
  investment_structures: "Real invest., structures",
  investment_data_centers: "Real invest., data centers",
  investment_intellectual_property_products: "Real invest., intellectual",
  gdp_final_sales_to_domestic_purchasers: "Final sales, domestic buyers",
  gdp_final_sales_to_private_domestic_purchasers: "Final sales, private dom.",
  atl_bie: "Firms’ unit costs (Atl. Fed)",
  be5: "5-year breakeven",
  be10: "10-year breakeven",
  be5y5y: "5y5y forward breakeven",
};
// "Core PCE spending at or above 3%" and its likes, by pattern
const patterned = (name) =>
  name
    .replace(/^All-items (PCE|CPI) /, "$1 ")
    .replace(/^(PCE|CPI) (spending|categories)/, "All $1 $2")
    .replace(/at or above /, "≥")
    .replace(/below /, "<");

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
  for (const { ...e } of catalog) {
    e.name = e.name.replace("(PCE prices)", "(PCE)"); // beside real spending, whose names say so
    if (
      out.has(e.id) ||
      take(e, SHORT[e.id] ?? (e.name.startsWith("Jobs: ") ? middle(e.name, 1) : e.line)) ||
      take(e, patterned(e.name))
    )
      continue;
    const [, body, index] = e.name.match(/^(.*?)( \((?:PCE|CPI|PPI)\))?$/);
    const cut = (n) =>
      `${body.slice(0, MOST - (index?.length ?? 0) - 1 - String(n).length).trimEnd()}…${n}${index ?? ""}`;
    if (
      take(e, middle(e.name, 1)) ||
      take(e, middle(e.name, 2)) ||
      take(e, middle(e.name, 3)) ||
      take(e, cut(""))
    )
      continue;
    for (let n = 2; !take(e, cut(n)); n++);
  }
  return out;
}
