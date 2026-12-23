// What the charts of the Labor market pages show: the switch of each page, and for each choice its
// series, title, unit and note (docs/METHODS.md, "Labor market"). A series is one of Build a chart's:
// [id, key, name], where the key is one of its rates ("val", "a3").

/** The settings of each page: name in the address, choices, default, and when a menu is in view. */
export const PAGES = {
  labor: {
    show: { name: "labor-show", label: "Show", options: { jobs: "Jobs added", rate: "Unemployment rate" }, fallback: "jobs" },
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

/** The view chosen: {id, title, unit, kind ("lines", "bars", "scatter"), lines, note, reference}. */
export function chart(page, s) {
  if (page === "labor" && s.show === "jobs") {
    return { id: "jobs-added", title: "Payroll jobs, total nonfarm: change from the month before", unit: "Thousands of jobs", kind: "bars", scale: "jobs",
      lines: [["jobs_total_nonfarm", "val", "1-month change"]], line: ["jobs_total_nonfarm", "a3", "3-month average"],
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
  const [key, extra] = Object.entries(more).find(([k]) => k !== "range") ?? [];
  return Object.keys(show.options).flatMap((v) => (extra?.when({ show: v }) ? Object.keys(extra.options).map((x) => ({ show: v, [key]: x })) : [{ ...defaults(page), show: v }]));
}
/** The series a view reads: [[id, key]]. */
export const seriesOf = (c) => [...c.lines, ...(c.line ? [c.line] : [])];

/* ---- The tables of the latest figures ---- */

/** [measure, page, the setting that opens its chart] of the figures shown on the Overview and the home page. */
export const MAIN = [
  ["jobs_total_nonfarm", "Jobs added, thousands", "labor", ""],
  [U3, "Unemployment rate, %", "unemployment", ""],
  ["lfpr_total", "Participation rate, %", "unemployment", "?people-show=participation"],
  ["jolts_openings_per_unemployed_person", "Openings per unemployed person", "openings", "?openings-show=ratio"],
  ["jolts_hires_rate", "Hires rate, %", "openings", "?openings-show=moves"],
  ["jolts_quits_rate", "Quits rate, %", "openings", "?openings-show=moves"],
];
