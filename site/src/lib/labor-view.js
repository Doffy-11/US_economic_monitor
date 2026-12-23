// What the charts of the Labor market pages show: the switch of each page, and for each choice its
// series, title, unit and note (docs/METHODS.md, "Labor market"). A series is one of Build a chart's:
// [id, key, name], where the key is one of its rates ("val", "a3").

/** The settings of each page: name in the address, choices, default, and when a menu is in view. */
export const PAGES = {
  labor: {
    show: { name: "labor-show", label: "Show", options: { jobs: "Jobs added", rate: "Unemployment rate", wages: "Wage measures" }, fallback: "jobs" },
    range: { name: "labor-range", label: "Dates" },
  },
  unemployment: {
    show: { name: "people-show", label: "Show", options: { rate: "Unemployment rate", wider: "U-1 to U-6", groups: "Unemployment by group of people", long: "Long-term unemployed", participation: "Participation rate", ratio: "Employment-population ratio", sahm: "Sahm rule" }, fallback: "rate" },
    group: { name: "people-group", label: "Group", options: { age: "Age", sex: "Men and women", race: "Race and ethnicity" }, fallback: "age", when: (s) => s.show === "groups" },
    range: { name: "people-range", label: "Dates" },
  },
  openings: {
    show: { name: "openings-show", label: "Show", options: { openings: "Openings", ratio: "Openings per unemployed person", moves: "Hires, quits and layoffs", flows: "Labor force flows", curve: "Openings against unemployment" }, fallback: "openings" },
    from: { name: "openings-from", label: "A month earlier", options: { employed: "Employed", unemployed: "Unemployed", out: "Not in the labor force", stay: "No change" }, fallback: "employed", when: (s) => s.show === "flows" },
    range: { name: "openings-range", label: "Dates" },
  },
};
PAGES.wages = {
  show: { name: "wages-show", label: "Show", options: { main: "Main wage measures", hourly: "Average hourly earnings", eci: "Employment cost index", tracker: "Atlanta Fed tracker", posted: "Posted wages", real: "Real earnings", weekly: "Weekly earnings distribution", costs: "Labor costs" }, fallback: "main" },
  who: { name: "wages-who", label: "Workers", fallback: "all", when: (s) => s.show === "hourly",
    options: { all: "All private, and nonsupervisory", goods_producing: "Goods-producing", mining_and_logging: "Mining and logging", construction: "Construction", manufacturing: "Manufacturing", trade_transportation_and_utilities: "Trade, transportation and utilities", information: "Information", financial_activities: "Financial activities", professional_and_business_services: "Professional and business services", private_education_and_health_services: "Private education and health services", leisure_and_hospitality: "Leisure and hospitality", other_services: "Other services" } },
  rate: { name: "wages-rate", label: "Rate", options: { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" }, fallback: "yy", when: (s) => s.show === "hourly" },
  employer: { name: "wages-for", label: "Employers", options: { private_industry: "Private industry", civilian_workers: "Civilian workers", state_and_local_government: "State and local government" }, fallback: "private_industry", when: (s) => s.show === "eci" },
  cut: { name: "wages-cut", label: "Group", fallback: "job", when: (s) => s.show === "tracker",
    options: { job: "Job stayers and switchers", age: "Age", education: "Education", sex: "Men and women", race: "Race", occupation: "Occupation", industry: "Industry", division: "Census division", level: "Wage level", hourly: "Paid hourly or not", time: "Full or part time", metro: "Metropolitan or not" } },
  category: { name: "wages-category", label: "Jobs", fallback: "overall", when: (s) => s.show === "posted",
    options: { overall: "All jobs", administrative_assistance: "Administrative assistance", childcare: "Childcare", cleaning_sanitation: "Cleaning and sanitation", community_social_service: "Community and social service", construction: "Construction", customer_service: "Customer service", dental: "Dental", education_instruction: "Education and instruction", food_preparation_service: "Food preparation and service", installation_maintenance: "Installation and maintenance", loading_stocking: "Loading and stocking", management: "Management", medical_technician: "Medical technician", nursing: "Nursing", personal_care_home_health: "Personal care and home health", production_manufacturing: "Production and manufacturing", retail: "Retail", security_public_safety: "Security and public safety", therapy: "Therapy" } },
  range: { name: "wages-range", label: "Dates" },
};
PAGES.jobs_parts = {
  show: { name: "jobs-split", label: "Split by", options: { sector: "Goods, private services, government", health: "Health care, other private, government" }, fallback: "sector" },
  figure: { name: "jobs-figure", label: "Figure", options: { val: "1m change", a3: "3m avg", a12: "12m avg" }, fallback: "val", when: () => true },
  range: { name: "jobs-range", label: "Dates" },
};
PAGES.hiring = {
  show: { name: "hiring-show", label: "Show", options: { diffusion: "Diffusion index", growing: "Share of jobs in growing industries" }, fallback: "diffusion" },
  scope: { name: "hiring-scope", label: "Industries", options: { private: "Total private", manufacturing: "Manufacturing" }, fallback: "private", when: (s) => s.show === "diffusion" },
  span: { name: "hiring-span", label: "Over", options: { 1: "1 month", 3: "3 months", 6: "6 months", 12: "12 months" }, fallback: "1", when: (s) => s.show === "diffusion" },
  range: { name: "hiring-range", label: "Dates" },
};
/** The lines of a view with more than MOST_LINES: the reader picks which. Kept in the address. */
export const MOST_LINES = 5;
export const PICK = "wages-lines";
export const settingsOf = (page) => Object.entries(PAGES[page]).filter(([k]) => k !== "range");
export const defaults = (page) => Object.fromEntries(settingsOf(page).map(([k, s]) => [k, s.fallback]));

const U3 = "unemployment_unemployment_rate_u_3";
const val = (id, name) => [id, "val", name];
const OCTOBER = "The household survey was not taken in October 2025, so that month has no value.";
const LABOR_FORCE = "The labor force is everyone 16 and over who works or is looking for work.";
const PEOPLE = {
  age: [val(U3, "All, 16 and over"), val("unemployment_ages_25_54", "Ages 25 to 54"), val("unemployment_ages_16_19", "Ages 16 to 19")],
  sex: [val(U3, "All"), val("unemployment_men", "Men"), val("unemployment_women", "Women")],
  race: [val(U3, "All"), val("unemployment_white", "White"), val("unemployment_black_or_african_american", "Black or African American"), val("unemployment_hispanic_or_latino", "Hispanic or Latino")],
};
const FLOWS = {
  employed: { of: "people employed a month earlier", lines: [val("flow_employed_to_unemployed", "To unemployed"), val("flow_employed_to_not_in_the_labor_force", "To not in labor force")] },
  unemployed: { of: "people unemployed a month earlier", lines: [val("flow_unemployed_to_employed", "To employed"), val("flow_unemployed_to_not_in_the_labor_force", "To not in labor force")] },
  out: { of: "people not in the labor force a month earlier", lines: [val("flow_not_in_the_labor_force_to_employed", "To employed"), val("flow_not_in_the_labor_force_to_unemployed", "To unemployed")] },
  stay: { of: "people in each state a month earlier", lines: [val("flow_employed_to_employed", "Still employed"), val("flow_unemployed_to_unemployed", "Still unemployed"), val("flow_not_in_the_labor_force_to_not_in_the_labor_force", "Still not in labor force")] },
};

/* ---- Wages and labor costs ---- */

const yy = (id, name) => [id, "yy", name];
/** The Atlanta Fed's cuts: [title, lines]. Job stayers and switchers are 3-month averages, the others 12-month ones. */
const CUTS = {
  job: ["job stayers and job switchers", [["job_stayer", "Job stayers"], ["job_switcher", "Job switchers"]]],
  age: ["age", [["age_16_24", "Ages 16 to 24"], ["age_25_54", "Ages 25 to 54"], ["age_55_and_over", "Ages 55 and over"]]],
  education: ["education", [["high_school_or_less", "High school or less"], ["associate_s_degree", "Associate’s degree"], ["bachelor_s_degree_or_higher", "Bachelor’s or higher"]]],
  sex: ["sex", [["male", "Men"], ["female", "Women"]]],
  race: ["race", [["white", "White"], ["nonwhite", "Nonwhite"]]],
  occupation: ["occupation", [["professional_and_management_occupations", "Professional, managers"], ["service_occupations", "Services"], ["office_production_transportation_installation_construction_and_sales_occupations_optics", "Office, production, sales"]]],
  industry: ["industry", [["construction_and_mining", "Construction, mining"], ["education_and_health", "Education, health"], ["finance_and_business_services", "Finance, business"], ["leisure_hospitality_and_other_services", "Leisure, other services"], ["manufacturing", "Manufacturing"], ["public_administration", "Public administration"], ["trade_and_transportation", "Trade, transportation"]]],
  division: ["census division", ["New England", "Middle Atlantic", "East North Central", "West North Central", "South Atlantic", "East South Central", "West South Central", "Mountain", "Pacific"].map((n) => [n.toLowerCase().replaceAll(" ", "_"), n])],
  level: ["wage level", [["lowest_quarter_of_wages", "Lowest quarter"], ["second_quarter_of_wages", "Second quarter"], ["third_quarter_of_wages", "Third quarter"], ["highest_quarter_of_wages", "Highest quarter"]]],
  hourly: ["how people are paid", [["paid_hourly", "Paid hourly"], ["not_paid_hourly", "Not paid hourly"]]],
  time: ["full-time and part-time work", [["usually_full_time", "Full time"], ["usually_part_time", "Part time"]]],
  metro: ["place", [["metropolitan_areas", "Metropolitan"], ["outside_metropolitan_areas", "Not metropolitan"]]],
};
const TRACKER = "The Atlanta Fed follows the same people from one year to the next, in the household survey.";
const TRACKER_GAP = "October 2025 and October 2026 have no value: the household survey was not taken in October 2025, and each value compares a month with the one a year before.";

function wages(s) {
  const base = { kind: "lines", scale: "pct", unit: "Percent change from a year earlier" };
  if (s.show === "hourly") {
    const all = s.who === "all";
    const rate = PAGES.wages.rate.options[s.rate];
    return { ...base, id: `hourly-earnings-${s.who.replaceAll("_", "-")}-${s.rate}`, scale: s.rate === "mm" ? "mm" : "pct", title: `Average hourly earnings${all ? "" : `, ${PAGES.wages.who.options[s.who].toLowerCase()}`}: ${rate}`,
      unit: { yy: base.unit, "6m": "Percent change over 6 months, annualized", "3m": "Percent change over 3 months, annualized", mm: "Percent change from the month before, not annualized" }[s.rate],
      lines: all ? [["ahe_total_private", s.rate, "All private employees"], ["ahe_production_and_nonsupervisory_employees", s.rate, "Nonsupervisory"]] : [[`ahe_${s.who}`, s.rate, PAGES.wages.who.options[s.who]]],
      note: `Pay per hour of private employees, from the survey of employers. The average changes with the mix of jobs as well as with pay: it rises when low-paid jobs are lost.${all ? " Production and nonsupervisory employees are about four in five private employees, without managers." : ""} The survey was taken in October 2025, so no month is missing.` };
  }
  if (s.show === "eci") {
    const who = PAGES.wages.employer.options[s.employer];
    return { ...base, id: `employment-cost-index-${s.employer.replaceAll("_", "-")}`, title: `Employment cost index, ${who[0].toLowerCase()}${who.slice(1)}: y/y`,
      lines: [["total_compensation", "Total compensation"], ["wages_and_salaries", "Wages and salaries"], ["benefits", "Benefits"]].map(([id, n]) => yy(`eci_${id}_${s.employer}`, n)),
      note: `What employers pay for an hour of work, with the mix of jobs held fixed.${s.employer === "civilian_workers" ? " Civilian workers are those of private industry and of state and local government." : ""} One value a quarter, for March, June, September and December, not seasonally adjusted. No quarter is missing.` };
  }
  if (s.show === "tracker") {
    const [by, list] = CUTS[s.cut];
    const lines = list.map(([id, n]) => val(`${s.cut === "job" ? "wgt" : "wgt12"}_${id}`, n));
    return { ...base, id: `atlanta-fed-wage-growth-${s.cut}`, title: `Atlanta Fed Wage Growth Tracker, by ${by}`, unit: `Median percent change in hourly pay from a year earlier, ${s.cut === "job" ? "3-month" : "12-month"} average`, lines, choose: lines.length > MOST_LINES,
      note: `${TRACKER} ${{ job: "Job switchers changed occupation or industry in the year, or employer or duties in the last three months. ", occupation: "Office, production, sales also holds transportation, installation and construction jobs. ", level: "The quarters are by a person’s average wage over the two months compared. " }[s.cut] ?? ""}${TRACKER_GAP}` };
  }
  if (s.show === "posted") {
    const name = PAGES.wages.category.options[s.category];
    return { ...base, id: `posted-wages-${s.category.replaceAll("_", "-")}`, title: `Posted wages, ${name.toLowerCase()}`, lines: [val(`indeed_${s.category}_3_month_average`, "3-month average"), val(`indeed_${s.category}_monthly`, "Monthly")],
      note: "Wages in US job ads on Indeed, for the same job titles a year apart: pay offered to new workers, not pay received. Not seasonally adjusted. It starts in 2019; no month is missing. Data: Indeed Hiring Lab, CC BY 4.0." };
  }
  if (s.show === "real") return { ...base, id: "real-earnings", title: "Real average earnings, all private employees: y/y", lines: [yy("real_hourly_all_private_employees", "Hourly"), yy("real_weekly_all_private_employees", "Weekly")],
    note: "Average earnings of private employees after inflation, by the CPI. Weekly earnings also change with the hours worked. The CPI for October 2025 was never published, so that month and October 2026, which compares with it, have no value." };
  if (s.show === "weekly") return { ...base, id: "weekly-earnings-distribution", title: "Usual weekly earnings, from the 10th to the 90th percentile: y/y", lines: [["uwe_10th_percentile", "10th"], ["uwe_25th_percentile", "25th"], ["uwe_median_nominal", "50th (median)"], ["uwe_75th_percentile", "75th"], ["uwe_90th_percentile", "90th"]].map(([id, n]) => yy(id, n)),
    note: "Full-time wage and salary workers, from the household survey. At the 10th percentile, 10 percent earn less. One value a quarter, not seasonally adjusted. The last quarter of 2025 was not produced, as October 2025 was not surveyed; the change over the year to the last quarter of 2026 will be missing too." };
  if (s.show === "costs") return { ...base, id: "labor-costs", title: "Labor costs, nonfarm business: y/y", lines: [yy("cost_hourly_compensation_nonfarm_business", "Hourly compensation"), yy("cost_real_hourly_compensation_nonfarm_business", "Real compensation"), yy("cost_unit_labor_costs_nonfarm_business", "Unit labor costs")],
    note: "Hourly compensation is all pay and benefits per hour worked, of employees and the self-employed. Real compensation is after inflation, by the CPI. Unit labor costs are hourly compensation divided by output per hour. One value a quarter; no quarter is missing." };
  return { ...base, id: "wage-measures", title: "Four measures of wage growth, y/y", lines: [yy("ahe_total_private", "Hourly earnings"), yy("eci_wages_and_salaries_private_industry", "Cost index, wages"), val("wgt_overall", "Atlanta Fed, median"), val("indeed_overall_3_month_average", "Indeed, job ads")],
    note: `Hourly earnings: private employees; they change with the mix of jobs. Employment cost index: wages in private industry, with the mix of jobs fixed, one value a quarter (dots). Atlanta Fed: the same people a year apart, 3-month average. Indeed: wages in job ads, 3-month average. ${TRACKER_GAP}` };
}

/** The view chosen: {id, title, unit, kind ("lines", "bars", "scatter"), lines, note, reference}. */
export function chart(page, s) {
  if (page === "wages") return wages(s);
  if (page === "jobs_parts") {
    const [k, health] = [s.figure, s.show === "health"];
    const parts = health ? [["jobs_health_care_and_social_assistance", "Health care, social assistance"], ["jobs-other-private", "All other private"]] : [["jobs-06000000", "Goods-producing"], ["jobs-08000000", "Private services"]];
    return { id: `jobs-by-${s.show}-${k}`, title: `Jobs added, by ${health ? "health care, other private industries and government" : "goods-producing industries, private services and government"}: ${PAGES.jobs_parts.figure.options[k]}`,
      unit: k === "val" ? "Thousands of jobs" : `Thousands of jobs a month, average of ${k.slice(1)} months`, kind: "bars", scale: "jobs", decimals: 1,
      lines: [...parts, ["jobs_government", "Government"]].map(([id, n]) => [id, k, n]), line: ["jobs_total_nonfarm", k, "Total nonfarm"],
      note: `${health ? "All other private jobs are total private jobs less health care and social assistance, our calculation. " : ""}Before rounding, the three parts add up exactly to total nonfarm, the line. Bars above zero are gains, bars below zero are losses.` };
  }
  if (page === "hiring") {
    if (s.show === "growing") return { id: "jobs-in-growing-industries", title: "Share of jobs in industries adding jobs over 12 months", unit: "Percent of payroll jobs, our calculation", kind: "lines", scale: "level", lines: [val("jobs-in-growing-industries", "Share of jobs")],
      note: "An industry counts when it has more jobs than 12 months before, whatever the size of the gain, and it counts with its jobs in the month. Industries are those of What moved this month, government included; together they hold every payroll job." };
    const [where, over] = [s.scope === "private" ? "total private" : "manufacturing", PAGES.hiring.span.options[s.span]];
    return { id: `diffusion-index-${s.scope}-${s.span}`, title: `Diffusion index of payroll jobs, ${where}, over ${over}`, unit: `Index${s.span === "12" ? ", not seasonally adjusted" : ""}`, kind: "lines", scale: "level", at: { value: 50, label: "50", free: true },
      lines: [val(`diffusion_${s.scope}_${s.span}`, "Diffusion index")],
      note: `The percent of industries with more jobs than ${over} before, plus half of the percent with no change. At 50, as many industries add jobs as cut them. Published by the BLS${s.span === "12" ? ", without seasonal adjustment over 12 months" : ""}.` };
  }
  if (page === "labor" && s.show === "wages") return wages({ show: "main" });
  if (page === "labor" && s.show === "jobs") {
    return { id: "jobs-added", title: "Payroll jobs, total nonfarm: change from the month before", unit: "Thousands of jobs", kind: "bars", scale: "jobs",
      lines: [["jobs_total_nonfarm", "val", "Added in the month"]], line: ["jobs_total_nonfarm", "a3", "Average per month, 3 months"],
      note: "The survey of employers. The first two estimates of each month are revised in the two months after." };
  }
  if (page === "openings") {
    if (s.show === "ratio") return { id: "openings-per-unemployed", title: "Job openings per unemployed person", unit: "Ratio, our calculation", kind: "lines", scale: "ratio", lines: [val("jolts_openings_per_unemployed_person", "Openings per unemployed")],
      note: `Job openings on the last day of the month (JOLTS) divided by the number of unemployed people (household survey). At 1, there is one open job for each unemployed person. ${OCTOBER}` };
    if (s.show === "moves") return { id: "hires-quits-layoffs", title: "Hires, separations, quits and layoffs", unit: "Percent of employment", kind: "lines", scale: "level",
      lines: [val("jolts_hires_rate", "Hires"), val("jolts_total_separations_rate", "Total separations"), val("jolts_quits_rate", "Quits"), val("jolts_layoffs_and_discharges_rate", "Layoffs, discharges")],
      note: "Moves during the month, total nonfarm. Total separations are quits, layoffs and discharges, and other separations such as retirements." };
    if (s.show === "flows") return { id: `flows-${s.from}`, title: s.from === "stay" ? "People in the same state as a month earlier" : `Where ${FLOWS[s.from].of} are now`, unit: `Percent of ${FLOWS[s.from].of}, our calculation`, kind: "lines", scale: "level", lines: FLOWS[s.from].lines,
      note: `Each rate is a published flow divided by the three flows that start in the same state${s.from === "stay" ? "." : "; the rest did not change state."} October and November 2025 have no value: each compares a month with the one before, and the household survey was not taken in October 2025.` };
    if (s.show === "curve") return { id: "openings-against-unemployment", title: "Job openings rate against the unemployment rate", unit: "Percent", kind: "scatter", lines: [val(U3, "Unemployment rate"), val("jolts_openings_rate_total_nonfarm", "Job openings rate")],
      note: `Each dot is a month, joined in order; the latest is marked. Openings are a share of all jobs, filled and open; unemployment is a share of the labor force. ${OCTOBER}` };
    return { id: "openings-rate", title: "Job openings rate", unit: "Percent of all jobs, filled and open", kind: "lines", scale: "level", lines: [val("jolts_openings_rate_total_nonfarm", "Total nonfarm"), val("jolts_openings_rate_total_private", "Private")],
      note: "Jobs open on the last day of the month, as a share of employment plus openings." };
  }
  const base = { kind: "lines", scale: "level", unit: "Percent of the labor force" };
  if (s.show === "wider") return { ...base, id: "u1-to-u6", title: "Unemployment, from the narrowest measure to the widest", unit: "Percent",
    lines: [["u_1", "U-1"], ["u_2", "U-2"], ["unemployment_rate_u_3", "U-3, official rate"], ["u_4", "U-4"], ["u_5", "U-5"], ["u_6", "U-6"]].map(([id, n]) => val(`unemployment_${id}`, n)),
    note: `U-1: unemployed 15 weeks or longer. U-2: job losers and people who finished temporary jobs. U-3: the official rate. U-4 adds discouraged workers; U-5, all others who want a job and looked in the last year; U-6, people working part time who want full-time work. The added groups are counted in the labor force too. ${OCTOBER}` };
  if (s.show === "groups") return { ...base, id: `unemployment-by-${s.group}`, title: `Unemployment rate by ${{ age: "age", sex: "sex", race: "race and ethnicity" }[s.group]}`, unit: "Percent of each group’s labor force", lines: PEOPLE[s.group],
    note: `${s.group === "race" ? "Hispanic or Latino people can be of any race. " : ""}${OCTOBER}` };
  if (s.show === "long") return { ...base, id: "long-term-unemployed", title: "Long-term unemployed, share of the unemployed", unit: "Percent of the unemployed", lines: [val("unemployment_long_term_unemployed_share_of_the_unemployed", "27 weeks or longer")], note: `People without a job for 27 weeks or longer. ${OCTOBER}` };
  if (s.show === "participation" || s.show === "ratio") {
    const [id, name, what] = s.show === "ratio" ? ["epop", "Employment-population ratio", "Share of people with a job."] : ["lfpr", "Labor force participation rate", "Share of people who work or are looking for work."];
    return { ...base, id: s.show === "ratio" ? "employment-population-ratio" : "participation-rate", title: name, unit: "Percent of each group’s population", lines: [val(`${id}_total`, "All, 16 and over"), val(`${id}_ages_25_54`, "Ages 25 to 54"), val(`${id}_men`, "Men"), val(`${id}_women`, "Women")], note: `${what} ${OCTOBER}` };
  }
  if (s.show === "sahm") return { ...base, id: "sahm-rule", title: "Sahm rule on current data", unit: "Percentage points, our calculation", scale: "rule", lines: [val("own_sahm_rule_on_current_data", "Sahm rule")],
    note: "The three-month average of the unemployment rate less its lowest three-month average of the 12 months before. The rule, by the economist Claudia Sahm, marks 0.50. It is on current data, not on the numbers first published. October, November and December 2025 have no value: each average needs October 2025, when the survey was not taken. Later months leave those three averages out of the 12 they compare with." };
  return { ...base, id: "unemployment-rate", title: "Unemployment rate", lines: [val(U3, "Unemployment rate")], reference: true, note: `${LABOR_FORCE} ${OCTOBER}` };
}

/** Every combination of a page's settings, for the tests and the page's sources. */
export function everyView(page) {
  const { show, ...more } = PAGES[page];
  const extras = Object.entries(more).filter(([, x]) => x.when);
  return Object.keys(show.options).flatMap((v) => extras.filter(([, x]) => x.when({ show: v }))
    .reduce((list, [key, x]) => list.flatMap((s) => Object.keys(x.options).map((o) => ({ ...s, [key]: o }))), [{ ...defaults(page), show: v }]));
}
/** The series a view reads: [[id, key]]. */
export const seriesOf = (c) => [...c.lines, ...(c.line ? [c.line] : [])];

/* ---- The tables of the latest figures ---- */

/** [series, name, how Build a chart shows it] of the figures on the Overview. */
export const MAIN = [
  ["jobs_total_nonfarm", "Jobs added, thousands", "val"],
  [U3, "Unemployment rate, %", "val"],
  ["ahe_total_private", "Average hourly earnings, y/y, %", "yy"],
  ["eci_wages_and_salaries_private_industry", "Employment cost index, private wages, y/y, %", "yy"],
  ["lfpr_total", "Participation rate, %", "val"],
  ["jolts_openings_per_unemployed_person", "Openings per unemployed person", "val"],
  ["jolts_hires_rate", "Hires rate, %", "val"],
  ["jolts_quits_rate", "Quits rate, %", "val"],
];
/** Those of the home page. */
export const HOME = ["jobs_total_nonfarm", U3, "ahe_total_private", "jolts_openings_per_unemployed_person"];
