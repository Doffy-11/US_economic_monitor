import * as activity from "./activity-view.js";

// What the charts of the Labor market pages show, and those of Real activity (activity-view.js): the switch of each page, and for each choice its
// series, title, unit and note (docs/METHODS.md, "Labor market"). A series is one of Build a chart's:
// [id, key, name], where the key is one of its rates ("val", "a3").

/** The settings of each page: name in the address, choices, default, and when a menu is in view. */
export const PAGES = {
  labor: {
    show: {
      name: "labor-show",
      label: "Show",
      options: { jobs: "Jobs added", rate: "Unemployment rate", wages: "Wage measures" },
      fallback: "jobs",
    },
    range: { name: "labor-range", label: "Dates" },
  },
  unemployment: {
    show: {
      name: "people-show",
      label: "Show",
      options: {
        rate: "Unemployment rate",
        wider: "U-1 to U-6",
        groups: "Unemployment by group of people",
        long: "Long-term unemployed",
        participation: "Participation rate",
        ratio: "Employment-population ratio",
        sahm: "Sahm rule",
      },
      fallback: "rate",
    },
    group: {
      name: "people-group",
      label: "Group",
      options: { age: "Age", sex: "Men and women", race: "Race and ethnicity" },
      fallback: "age",
      when: (s) => s.show === "groups",
    },
    range: { name: "people-range", label: "Dates" },
  },
  openings: {
    show: {
      name: "openings-show",
      label: "Show",
      options: {
        openings: "Openings",
        ratio: "Openings per unemployed person",
        moves: "Hires, quits and layoffs",
        flows: "Labor force flows",
        curve: "Openings against unemployment",
      },
      fallback: "openings",
    },
    from: {
      name: "openings-from",
      label: "A month earlier",
      options: {
        employed: "Employed",
        unemployed: "Unemployed",
        out: "Not in the labor force",
        stay: "No change",
      },
      fallback: "employed",
      when: (s) => s.show === "flows",
    },
    range: { name: "openings-range", label: "Dates" },
  },
};
PAGES.wages = {
  show: {
    name: "wages-show",
    label: "Show",
    options: {
      main: "Main wage measures",
      hourly: "Average hourly earnings",
      eci: "Employment cost index",
      tracker: "Atlanta Fed tracker",
      posted: "Posted wages",
      real: "Real earnings",
      weekly: "Weekly earnings distribution",
      costs: "Labor costs",
    },
    fallback: "main",
  },
  who: {
    name: "wages-who",
    label: "Workers",
    fallback: "all",
    when: (s) => s.show === "hourly",
    options: {
      all: "All private, and nonsupervisory",
      goods_producing: "Goods-producing",
      mining_and_logging: "Mining and logging",
      construction: "Construction",
      manufacturing: "Manufacturing",
      trade_transportation_and_utilities: "Trade, transportation and utilities",
      information: "Information",
      financial_activities: "Financial activities",
      professional_and_business_services: "Professional and business services",
      private_education_and_health_services: "Private education and health services",
      leisure_and_hospitality: "Leisure and hospitality",
      other_services: "Other services",
    },
  },
  rate: {
    name: "wages-rate",
    label: "Rate",
    options: { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" },
    fallback: "yy",
    when: (s) => s.show === "hourly",
  },
  employer: {
    name: "wages-for",
    label: "Employers",
    options: {
      private_industry: "Private industry",
      civilian_workers: "Civilian workers",
      state_and_local_government: "State and local government",
    },
    fallback: "private_industry",
    when: (s) => s.show === "eci",
  },
  cut: {
    name: "wages-cut",
    label: "Group",
    fallback: "job",
    when: (s) => s.show === "tracker",
    options: {
      job: "Job stayers and switchers",
      age: "Age",
      education: "Education",
      sex: "Men and women",
      race: "Race",
      occupation: "Occupation",
      industry: "Industry",
      division: "Census division",
      level: "Wage level",
      hourly: "Paid hourly or not",
      time: "Full or part time",
      metro: "Metropolitan or not",
    },
  },
  category: {
    name: "wages-category",
    label: "Jobs",
    fallback: "overall",
    when: (s) => s.show === "posted",
    options: {
      overall: "All jobs",
      administrative_assistance: "Administrative assistance",
      childcare: "Childcare",
      cleaning_sanitation: "Cleaning and sanitation",
      community_social_service: "Community and social service",
      construction: "Construction",
      customer_service: "Customer service",
      dental: "Dental",
      education_instruction: "Education and instruction",
      food_preparation_service: "Food preparation and service",
      installation_maintenance: "Installation and maintenance",
      loading_stocking: "Loading and stocking",
      management: "Management",
      medical_technician: "Medical technician",
      nursing: "Nursing",
      personal_care_home_health: "Personal care and home health",
      production_manufacturing: "Production and manufacturing",
      retail: "Retail",
      security_public_safety: "Security and public safety",
      therapy: "Therapy",
    },
  },
  range: { name: "wages-range", label: "Dates" },
};
PAGES.jobs_parts = {
  show: {
    name: "jobs-split",
    label: "Split by",
    options: {
      sector: "Goods, private services, government",
      health: "Health care, other private, government",
    },
    fallback: "sector",
  },
  figure: {
    name: "jobs-figure",
    label: "Figure",
    options: { val: "1m change", a3: "3m avg", a12: "12m avg" },
    fallback: "val",
    when: () => true,
  },
  range: { name: "jobs-range", label: "Dates" },
};
PAGES.hiring = {
  show: {
    name: "hiring-scope",
    label: "Industries",
    options: { private: "Total private", manufacturing: "Manufacturing" },
    fallback: "private",
  },
  span: {
    name: "hiring-span",
    label: "Over",
    options: { 1: "1 month", 3: "3 months", 6: "6 months", 12: "12 months" },
    fallback: "1",
    when: () => true,
  },
  range: { name: "hiring-range", label: "Dates" },
};
PAGES.wages.pick = "wages-lines";
Object.assign(PAGES, activity.PAGES);
/** The lines of a view with more than MOST_LINES: the reader picks which. Kept in the address, under the page's `pick`. */
export const MOST_LINES = 5;
export const settingsOf = (page) =>
  Object.entries(PAGES[page]).filter(([k]) => k !== "range" && k !== "pick");
export const defaults = (page) => Object.fromEntries(settingsOf(page).map(([k, s]) => [k, s.fallback]));

const U3 = "unemployment_unemployment_rate_u_3";
const val = (id, name) => [id, "val", name];
const ADJUSTED = "Seasonally adjusted.";
const SHUTDOWN = "because of the federal government shutdown";
const OCTOBER = `Data for October 2025 are not available ${SHUTDOWN}.`;
const PEOPLE = {
  age: [
    val(U3, "All, 16 and over"),
    val("unemployment_ages_25_54", "Ages 25 to 54"),
    val("unemployment_ages_16_19", "Ages 16 to 19"),
  ],
  sex: [val(U3, "All"), val("unemployment_men", "Men"), val("unemployment_women", "Women")],
  race: [
    val(U3, "All"),
    val("unemployment_white", "White"),
    val("unemployment_black_or_african_american", "Black or African American"),
    val("unemployment_hispanic_or_latino", "Hispanic or Latino"),
  ],
};
const FLOWS = {
  employed: {
    of: "people employed a month earlier",
    lines: [
      val("flow_employed_to_unemployed", "To unemployed"),
      val("flow_employed_to_not_in_the_labor_force", "To not in labor force"),
    ],
  },
  unemployed: {
    of: "people unemployed a month earlier",
    lines: [
      val("flow_unemployed_to_employed", "To employed"),
      val("flow_unemployed_to_not_in_the_labor_force", "To not in labor force"),
    ],
  },
  out: {
    of: "people not in the labor force a month earlier",
    lines: [
      val("flow_not_in_the_labor_force_to_employed", "To employed"),
      val("flow_not_in_the_labor_force_to_unemployed", "To unemployed"),
    ],
  },
  stay: {
    of: "people in each status a month earlier",
    lines: [
      val("flow_employed_to_employed", "Still employed"),
      val("flow_unemployed_to_unemployed", "Still unemployed"),
      val("flow_not_in_the_labor_force_to_not_in_the_labor_force", "Still not in labor force"),
    ],
  },
};

/* ---- Wages and labor costs ---- */

const yy = (id, name) => [id, "yy", name];
/** The Atlanta Fed's cuts: [title, lines]. Job stayers and switchers are 3-month averages, the others 12-month ones. */
const CUTS = {
  job: [
    "job stayers and job switchers",
    [
      ["job_stayer", "Job stayers"],
      ["job_switcher", "Job switchers"],
    ],
  ],
  age: [
    "age",
    [
      ["age_16_24", "Ages 16 to 24"],
      ["age_25_54", "Ages 25 to 54"],
      ["age_55_and_over", "Ages 55 and over"],
    ],
  ],
  education: [
    "education",
    [
      ["high_school_or_less", "High school or less"],
      ["associate_s_degree", "Associate’s degree"],
      ["bachelor_s_degree_or_higher", "Bachelor’s or higher"],
    ],
  ],
  sex: [
    "sex",
    [
      ["male", "Men"],
      ["female", "Women"],
    ],
  ],
  race: [
    "race",
    [
      ["white", "White"],
      ["nonwhite", "Nonwhite"],
    ],
  ],
  occupation: [
    "occupation",
    [
      ["professional_and_management_occupations", "Professional, managers"],
      ["service_occupations", "Services"],
      [
        "office_production_transportation_installation_construction_and_sales_occupations_optics",
        "Office, production, sales",
      ],
    ],
  ],
  industry: [
    "industry",
    [
      ["construction_and_mining", "Construction, mining"],
      ["education_and_health", "Education, health"],
      ["finance_and_business_services", "Finance, business"],
      ["leisure_hospitality_and_other_services", "Leisure, other services"],
      ["manufacturing", "Manufacturing"],
      ["public_administration", "Public administration"],
      ["trade_and_transportation", "Trade, transportation"],
    ],
  ],
  division: [
    "census division",
    [
      "New England",
      "Middle Atlantic",
      "East North Central",
      "West North Central",
      "South Atlantic",
      "East South Central",
      "West South Central",
      "Mountain",
      "Pacific",
    ].map((n) => [n.toLowerCase().replaceAll(" ", "_"), n]),
  ],
  level: [
    "average wage",
    [
      ["lowest_quarter_of_wages", "Lowest quarter"],
      ["second_quarter_of_wages", "Second quarter"],
      ["third_quarter_of_wages", "Third quarter"],
      ["highest_quarter_of_wages", "Highest quarter"],
    ],
  ],
  hourly: [
    "type of pay",
    [
      ["paid_hourly", "Paid hourly"],
      ["not_paid_hourly", "Not paid hourly"],
    ],
  ],
  time: [
    "usual hours",
    [
      ["usually_full_time", "Full time"],
      ["usually_part_time", "Part time"],
    ],
  ],
  metro: [
    "metropolitan status",
    [
      ["metropolitan_areas", "Metropolitan"],
      ["outside_metropolitan_areas", "Not metropolitan"],
    ],
  ],
};
const TRACKER =
  "The Atlanta Fed compares the pay of the same people one year apart, using the household survey.";
const TRACKER_GAP = `Data for October 2025 and October 2026 are not available ${SHUTDOWN} of 2025, since each value compares pay with a year earlier.`;

function wages(s) {
  const base = { kind: "lines", scale: "pct", unit: "Percent change from a year earlier" };
  if (s.show === "hourly") {
    const all = s.who === "all";
    const rate = PAGES.wages.rate.options[s.rate];
    return {
      ...base,
      id: `hourly-earnings-${s.who.replaceAll("_", "-")}-${s.rate}`,
      scale: s.rate === "mm" ? "mm" : "pct",
      title: `Average hourly earnings${all ? "" : `, ${PAGES.wages.who.options[s.who].toLowerCase()}`}, ${rate}`,
      unit: {
        yy: base.unit,
        "6m": "Percent change over 6 months, annualized",
        "3m": "Percent change over 3 months, annualized",
        mm: "Percent change from the previous month, not annualized",
      }[s.rate],
      lines: all
        ? [
            ["ahe_total_private", s.rate, "All private employees"],
            ["ahe_production_and_nonsupervisory_employees", s.rate, "Nonsupervisory"],
          ]
        : [[`ahe_${s.who}`, s.rate, PAGES.wages.who.options[s.who]]],
      note: `Seasonally adjusted, from the establishment survey. Average earnings also change with the mix of jobs, and tend to rise when low-paid jobs are lost.${all ? " Production and nonsupervisory employees make up about four in five private employees." : ""}`,
    };
  }
  if (s.show === "eci") {
    const who = PAGES.wages.employer.options[s.employer];
    return {
      ...base,
      id: `employment-cost-index-${s.employer.replaceAll("_", "-")}`,
      title: `Employment cost index, ${who[0].toLowerCase()}${who.slice(1)}, y/y`,
      lines: [
        ["total_compensation", "Total compensation"],
        ["wages_and_salaries", "Wages and salaries"],
        ["benefits", "Benefits"],
      ].map(([id, n]) => yy(`eci_${id}_${s.employer}`, n)),
      note: `Not seasonally adjusted. The index measures employers’ cost of an hour of work with the mix of jobs held fixed.${s.employer === "civilian_workers" ? " Civilian workers are those in private industry and in state and local government." : ""}`,
    };
  }
  if (s.show === "tracker") {
    const [by, list] = CUTS[s.cut];
    const lines = list.map(([id, n]) => val(`${s.cut === "job" ? "wgt" : "wgt12"}_${id}`, n));
    return {
      ...base,
      id: `atlanta-fed-wage-growth-${s.cut}`,
      title: `Atlanta Fed Wage Growth Tracker, by ${by}`,
      unit: `Median percent change in hourly pay from a year earlier, ${s.cut === "job" ? "3-month" : "12-month"} average`,
      lines,
      choose: lines.length > MOST_LINES,
      note: `${TRACKER} ${{ job: "Job switchers changed occupation or industry over the year, or changed employer or duties in the last three months. ", occupation: "Office, production and sales occupations also include transportation, installation and construction. ", level: "Workers are grouped by their average wage over the two months compared. " }[s.cut] ?? ""}${TRACKER_GAP}`,
    };
  }
  if (s.show === "posted") {
    const name = PAGES.wages.category.options[s.category];
    return {
      ...base,
      id: `posted-wages-${s.category.replaceAll("_", "-")}`,
      title: `Posted wages, ${name.toLowerCase()}`,
      lines: [
        val(`indeed_${s.category}_3_month_average`, "3-month average"),
        val(`indeed_${s.category}_monthly`, "Monthly"),
      ],
      note: "Not seasonally adjusted. The tracker compares the pay advertised in US job postings on Indeed with that of the same job titles a year earlier, and so measures pay offered to new hires rather than pay received. Data: Indeed Hiring Lab, CC BY 4.0.",
    };
  }
  if (s.show === "real")
    return {
      ...base,
      id: "real-earnings",
      title: "Real average earnings of private employees, y/y",
      lines: [
        yy("real_hourly_all_private_employees", "Hourly"),
        yy("real_weekly_all_private_employees", "Weekly"),
      ],
      note: `Seasonally adjusted, and adjusted for inflation with the CPI. Weekly earnings also reflect changes in hours worked. Data for October 2025 and October 2026 are not available ${SHUTDOWN} of 2025, when no CPI was published.`,
    };
  if (s.show === "weekly")
    return {
      ...base,
      id: "weekly-earnings-distribution",
      title: "Usual weekly earnings by percentile, y/y",
      lines: [
        ["uwe_10th_percentile", "10th"],
        ["uwe_25th_percentile", "25th"],
        ["uwe_median_nominal", "50th (median)"],
        ["uwe_75th_percentile", "75th"],
        ["uwe_90th_percentile", "90th"],
      ].map(([id, n]) => yy(id, n)),
      note: `Not seasonally adjusted. Full-time wage and salary workers, from the household survey; at the 10th percentile, 10 percent of workers earn less. Data for the fourth quarter of 2025 are not available ${SHUTDOWN}, so the change over the year to the fourth quarter of 2026 cannot be calculated.`,
    };
  if (s.show === "costs")
    return {
      ...base,
      id: "labor-costs",
      title: "Labor costs in the nonfarm business sector, y/y",
      lines: [
        yy("cost_hourly_compensation_nonfarm_business", "Hourly compensation"),
        yy("cost_real_hourly_compensation_nonfarm_business", "Real compensation"),
        yy("cost_unit_labor_costs_nonfarm_business", "Unit labor costs"),
      ],
      note: "Seasonally adjusted. Hourly compensation covers the pay and benefits of employees and the self-employed, and real compensation adjusts it for inflation with the CPI. Unit labor costs are hourly compensation divided by output per hour.",
    };
  return {
    ...base,
    id: "wage-measures",
    title: "Measures of wage growth, y/y",
    lines: [
      yy("ahe_total_private", "Hourly earnings"),
      yy("eci_wages_and_salaries_private_industry", "Cost index, wages"),
      val("wgt_overall", "Atlanta Fed, median"),
      val("indeed_overall_3_month_average", "Indeed, job postings"),
    ],
    note: `Hourly earnings are those of private employees, and the employment cost index covers wages and salaries in private industry, quarterly. The Atlanta Fed and Indeed series are 3-month averages. Atlanta Fed data for October 2025 and October 2026 are not available ${SHUTDOWN} of 2025.`,
  };
}

/** The view chosen: {id, title, unit, kind ("lines", "bars", "scatter"), lines, note, reference}. */
export function chart(page, s) {
  if (activity.PAGES[page]) return activity.chart(page, s);
  if (page === "wages") return wages(s);
  if (page === "jobs_parts") {
    const [k, health] = [s.figure, s.show === "health"];
    const parts = health
      ? [
          ["jobs_health_care_and_social_assistance", "Health care, social assistance"],
          ["jobs-other-private", "All other private"],
        ]
      : [
          ["jobs-06000000", "Goods-producing"],
          ["jobs-08000000", "Private services"],
        ];
    return {
      id: `jobs-by-${s.show}-${k}`,
      title: `Change in payroll employment${health ? ": health care, other private industries and government" : " by sector"}, ${PAGES.jobs_parts.figure.options[k]}`,
      unit:
        k === "val" ? "Thousands of jobs" : `Thousands of jobs per month, average of ${k.slice(1)} months`,
      kind: "bars",
      scale: "jobs",
      decimals: 1,
      lines: [...parts, ["jobs_government", "Government"]].map(([id, n]) => [id, k, n]),
      line: ["jobs_total_nonfarm", k, "Total nonfarm"],
      note: `${ADJUSTED} Estimates for the two most recent months are preliminary.${health ? " All other private employment is total private employment less health care and social assistance, author’s calculations." : ""}`,
    };
  }
  if (page === "hiring") {
    const [where, over] = [
      s.show === "private" ? "total private" : "manufacturing",
      PAGES.hiring.span.options[s.span],
    ];
    return {
      id: `diffusion-index-${s.show}-${s.span}`,
      title: `Diffusion index of payroll employment, ${where}, ${over}`,
      unit: `Index${s.span === "12" ? ", not seasonally adjusted" : ""}`,
      kind: "lines",
      scale: "diffusion",
      at: { value: 50, label: "50", free: true },
      lines: [val(`diffusion_${s.show}_${s.span}`, "Diffusion index")],
      note: `${s.span === "12" ? "Not seasonally adjusted." : ADJUSTED} The index is the percent of industries in which employment rose over ${over}, plus half of the percent in which it was unchanged.`,
    };
  }
  if (page === "labor" && s.show === "wages") return wages({ show: "main" });
  if (page === "labor" && s.show === "jobs") {
    return {
      id: "jobs-added",
      title: "Change in total nonfarm payroll employment",
      unit: "Thousands of jobs",
      kind: "bars",
      scale: "jobs",
      lines: [["jobs_total_nonfarm", "val", "1m change"]],
      line: ["jobs_total_nonfarm", "a3", "3m avg"],
      note: `${ADJUSTED} Estimates for the two most recent months are preliminary.`,
    };
  }
  if (page === "openings") {
    if (s.show === "ratio")
      return {
        id: "openings-per-unemployed",
        title: "Job openings per unemployed person",
        unit: "Ratio, author’s calculations",
        kind: "lines",
        scale: "ratio",
        lines: [val("jolts_openings_per_unemployed_person", "Openings per unemployed")],
        note: `Seasonally adjusted. The ratio divides job openings on the last business day of the month, from the Job Openings and Labor Turnover Survey, by the number of unemployed people in the household survey. ${OCTOBER}`,
      };
    if (s.show === "moves")
      return {
        id: "hires-quits-layoffs",
        title: "Hires, separations, quits and layoffs",
        unit: "Percent of employment",
        kind: "lines",
        scale: "level",
        lines: [
          val("jolts_hires_rate", "Hires"),
          val("jolts_total_separations_rate", "Total separations"),
          val("jolts_quits_rate", "Quits"),
          val("jolts_layoffs_and_discharges_rate", "Layoffs, discharges"),
        ],
        note: "Seasonally adjusted, total nonfarm. Total separations also include other separations, such as retirements.",
      };
    if (s.show === "flows")
      return {
        id: `flows-${s.from}`,
        title:
          s.from === "stay"
            ? "People whose labor force status did not change"
            : `Labor force status of ${FLOWS[s.from].of}`,
        unit: `Percent of ${FLOWS[s.from].of}, author’s calculations`,
        kind: "lines",
        scale: "level",
        lines: FLOWS[s.from].lines,
        note: `Seasonally adjusted.${s.from === "stay" ? "" : " People whose status did not change are not shown."} Data for October and November 2025 are not available ${SHUTDOWN}, since each rate compares two consecutive months.`,
      };
    if (s.show === "curve")
      return {
        id: "openings-against-unemployment",
        title: "Job openings rate and unemployment rate",
        unit: "Percent",
        kind: "scatter",
        lines: [val(U3, "Unemployment rate"), val("jolts_openings_rate_total_nonfarm", "Job openings rate")],
        note: `Seasonally adjusted. Each dot is one month, and the latest is labeled. ${OCTOBER}`,
      };
    return {
      id: "openings-rate",
      title: "Job openings rate",
      unit: "Percent of all jobs, filled and open",
      kind: "lines",
      scale: "level",
      lines: [
        val("jolts_openings_rate_total_nonfarm", "Total nonfarm"),
        val("jolts_openings_rate_total_private", "Private"),
      ],
      note: "Seasonally adjusted. Openings on the last business day of the month as a percent of employment plus openings.",
    };
  }
  const base = { kind: "lines", scale: "level", unit: "Percent of the labor force" };
  if (s.show === "wider")
    return {
      ...base,
      id: "u1-to-u6",
      title: "Measures of labor underutilization, U-1 to U-6",
      unit: "Percent",
      lines: [
        ["u_1", "U-1"],
        ["u_2", "U-2"],
        ["unemployment_rate_u_3", "U-3, official rate"],
        ["u_4", "U-4"],
        ["u_5", "U-5"],
        ["u_6", "U-6"],
      ].map(([id, n]) => val(`unemployment_${id}`, n)),
      note: `Seasonally adjusted. U-1 covers people unemployed for 15 weeks or longer, and U-2 job losers and people who completed temporary jobs. U-4 adds discouraged workers to the official rate, U-5 adds others who want a job and looked for one in the last year, and U-6 adds people working part time who want full-time work. ${OCTOBER}`,
    };
  if (s.show === "groups")
    return {
      ...base,
      id: `unemployment-by-${s.group}`,
      title: `Unemployment rate by ${{ age: "age", sex: "sex", race: "race and ethnicity" }[s.group]}`,
      unit: "Percent of each group’s labor force",
      lines: PEOPLE[s.group],
      note: `${ADJUSTED} ${s.group === "race" ? "People of Hispanic or Latino ethnicity may be of any race. " : ""}${OCTOBER}`,
    };
  if (s.show === "long")
    return {
      ...base,
      id: "long-term-unemployed",
      title: "Long-term unemployed as a share of the unemployed",
      unit: "Percent of the unemployed",
      lines: [val("unemployment_long_term_unemployed_share_of_the_unemployed", "27 weeks or longer")],
      note: `Seasonally adjusted. The long-term unemployed have been without a job for 27 weeks or longer. ${OCTOBER}`,
    };
  if (s.show === "participation" || s.show === "ratio") {
    const [id, name, what] =
      s.show === "ratio"
        ? ["epop", "Employment-population ratio", "The ratio is the share of the population with a job."]
        : [
            "lfpr",
            "Labor force participation rate",
            "The rate is the share of the population working or looking for work.",
          ];
    return {
      ...base,
      id: s.show === "ratio" ? "employment-population-ratio" : "participation-rate",
      title: name,
      unit: "Percent of each group’s population",
      lines: [
        val(`${id}_total`, "All, 16 and over"),
        val(`${id}_ages_25_54`, "Ages 25 to 54"),
        val(`${id}_men`, "Men"),
        val(`${id}_women`, "Women"),
      ],
      note: `${ADJUSTED} ${what} ${OCTOBER}`,
    };
  }
  if (s.show === "sahm")
    return {
      ...base,
      id: "sahm-rule",
      title: "Sahm rule on current data",
      unit: "Percentage points, author’s calculations",
      scale: "rule",
      lines: [val("own_sahm_rule_on_current_data", "Sahm rule")],
      note: `The indicator is the three-month average of the unemployment rate less its lowest value over the previous 12 months, calculated with current data. Economist Claudia Sahm set the threshold at 0.50. Data for October to December 2025 are not available ${SHUTDOWN}.`,
    };
  return {
    ...base,
    id: "unemployment-rate",
    title: "Unemployment rate",
    lines: [val(U3, "Unemployment rate")],
    reference: true,
    note: `${ADJUSTED} ${OCTOBER}`,
  };
}

/** Every combination of a page's settings, for the tests and the page's sources. */
export function everyView(page) {
  const { show, pick, ...more } = PAGES[page];
  const extras = Object.entries(more).filter(([, x]) => x.when);
  return Object.keys(show.options).flatMap((v) =>
    extras
      .filter(([, x]) => x.when({ show: v }))
      .reduce(
        (list, [key, x]) => list.flatMap((s) => Object.keys(x.options).map((o) => ({ ...s, [key]: o }))),
        [{ ...defaults(page), show: v }],
      ),
  );
}
/** The series a view reads: [[id, key]]. */
export const seriesOf = (c) => [...c.lines, ...(c.line ? [c.line] : [])];

/* ---- The tables of the latest figures ---- */

/** [series, name, how Build a chart shows it] of the figures on the Overview. */
export const MAIN = [
  ["jobs_total_nonfarm", "Change in payroll employment, thousands", "val"],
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
