// Inflation expectations: what each view of the page shows. One chart at a time, chosen under
// "Who"; the Overview puts the latest value of each source on one line, by how far ahead it looks.
// Every name, unit and note here follows the publisher's own definition (docs/METHODS.md).
import { month } from "./format.js";

export const WHO = {
  overview: "Overview",
  households: "Households",
  businesses: "Businesses",
  forecasters: "Forecasters and the Fed",
  models: "Models",
  markets: "Bond markets",
};

/** The settings of the page: name in the address, choices, default, and the views they belong to. */
export const SETTINGS = {
  who: { name: "expect-who", label: "Who", options: WHO, fallback: "overview" },
  house: {
    name: "expect-house",
    label: "Show",
    options: { year: "One year ahead", long: "Longer ahead", items: "By item", people: "By group of people" },
    fallback: "year",
    when: (s) => s.who === "households",
  },
  people: {
    name: "expect-people",
    label: "Group",
    options: { age: "Age", education: "Education", income: "Income" },
    fallback: "age",
    when: (s) => s.who === "households" && s.house === "people",
  },
  firms: {
    name: "expect-firms",
    label: "Show",
    options: {
      costs: "Expected inflation and costs",
      prices: "Prices paid and received",
      index: "Prices paid and received, index",
    },
    fallback: "costs",
    when: (s) => s.who === "businesses",
  },
  sector: {
    name: "expect-sector",
    label: "Sector",
    options: { mfg: "Manufacturing", svc: "Non-manufacturing" },
    fallback: "mfg",
    when: (s) => s.who === "businesses" && s.firms === "prices",
  },
  survey: {
    name: "expect-survey",
    label: "Survey",
    options: {
      esms: "New York, manufacturing",
      bls: "New York area, services",
      tmos: "Texas, manufacturing",
      tssos: "Texas, services",
    },
    fallback: "esms",
    when: (s) => s.who === "businesses" && s.firms === "index",
  },
  pros: {
    name: "expect-pros",
    label: "Show",
    options: {
      spf: "Forecasters (Philadelphia Fed)",
      pce: "Fed officials: PCE",
      core: "Fed officials: core PCE",
    },
    fallback: "spf",
    when: (s) => s.who === "forecasters",
  },
  model: {
    name: "expect-model",
    label: "Model",
    options: { cle: "Cleveland Fed", dkw: "Fed Board, TIPS", cie: "Fed Board, common index" },
    fallback: "cle",
    when: (s) => s.who === "models",
  },
};
export const DEFAULTS = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.fallback]));

const PCT = "Percent, median";
const JOINED = "Dots mark the dates of the surveys.";
const INDEX = "Index, percent of firms reporting increases less percent reporting decreases";
const WHERE = {
  esms: "manufacturers in New York State",
  bls: "service firms in New York State, northern New Jersey and southwestern Connecticut",
  tmos: "manufacturers in Texas",
  tssos: "service firms in Texas",
};
const TITLE = {
  esms: "New York manufacturers",
  bls: "New York area service firms",
  tmos: "Texas manufacturers",
  tssos: "Texas service firms",
};
const PEOPLE = {
  age: [
    ["ny_sce_age_u40", "Under 40"],
    ["ny_sce_age_40_60", "40 to 60"],
    ["ny_sce_age_o60", "Over 60"],
  ],
  education: [
    ["ny_sce_edu_hs", "High school or less"],
    ["ny_sce_edu_some", "Some college"],
    ["ny_sce_edu_ba", "Bachelor’s or more"],
  ],
  income: [
    ["ny_sce_inc_u50", "Under $50,000"],
    ["ny_sce_inc_50_100", "$50,000–100,000"],
    ["ny_sce_inc_o100", "Over $100,000"],
  ],
};
/** The years a set of Fed projections is about: "this year" is the year of the meeting. */
const fedYears = (measure, latest) => {
  const year = Number(latest.slice(0, 4));
  return [
    ["y0", `This year (now ${year})`],
    ["y1", `Next year (${year + 1})`],
    ["y2", `In 2 years (${year + 2})`],
    ["y3", `In 3 years (${year + 3})`],
    ...(measure === "pce" ? [["long", "Longer run"]] : []),
  ].map(([k, n]) => [`fomc_${measure}_${k}`, n]);
};

/**
 * The chart of a view: {id, title, unit, lines: [[series id, name]], note, line}. `latest` is the
 * month of the newest Fed projections. `goal: false`: no 2% line, which is about inflation as a whole
 * (not items, firms' own prices or an index), and which the Fed's longer-run line already draws.
 */
export function chart(s, latest) {
  if (s.who === "households") {
    if (s.house === "long")
      return {
        id: "households-longer",
        title: "Households’ expected inflation, 3 to 10 years ahead",
        unit: PCT,
        lines: [
          ["ny_sce_3y", "NY Fed, 3 years"],
          ["ny_sce_5y", "NY Fed, 5 years"],
          ["mich_5y", "Michigan, 5–10 years"],
        ],
        note: "The New York Fed asks about inflation over the 12 months that begin two and four years from the survey. The University of Michigan asks about average annual price changes over the next 5 to 10 years.",
      };
    if (s.house === "items")
      return {
        id: "households-items",
        title: "Households’ expected price changes over the next 12 months, by item",
        unit: PCT,
        goal: false,
        lines: [
          ["ny_sce_gas", "Gas"],
          ["ny_sce_food", "Food"],
          ["ny_sce_rent", "Rent"],
          ["ny_sce_medical", "Medical care"],
          ["ny_sce_college", "College"],
          ["ny_sce_home", "Homes"],
        ],
        note: "New York Fed Survey of Consumer Expectations. Values are median expected changes in the price of each item.",
      };
    if (s.house === "people")
      return {
        id: `households-${s.people}`,
        title: `Households’ expected inflation one year ahead, by ${s.people}`,
        unit: PCT,
        lines: PEOPLE[s.people],
        note: `New York Fed Survey of Consumer Expectations. Values are group medians.${s.people === "income" ? " Income is annual household income." : ""}`,
      };
    return {
      id: "households-one-year",
      title: "Households’ expected inflation one year ahead",
      unit: PCT,
      lines: [
        ["ny_sce_1y", "New York Fed"],
        ["mich_1y", "Michigan"],
      ],
      note: "The New York Fed asks about inflation over the next 12 months, and the University of Michigan about the percent change in prices over the same period.",
    };
  }
  if (s.who === "businesses") {
    if (s.firms === "prices") {
      const mfg = s.sector === "mfg";
      return {
        id: `prices-${mfg ? "manufacturing" : "non-manufacturing"}`,
        title: `Prices paid and received by ${mfg ? "manufacturers" : "non-manufacturers"}, Fifth Federal Reserve District`,
        unit: "Percent, average, not seasonally adjusted",
        goal: false,
        lines: [
          [`ric_${s.sector}_paid_next`, "Paid, next 12m"],
          [`ric_${s.sector}_paid_past`, "Paid, last 12m"],
          [`ric_${s.sector}_received_next`, "Received, next 12m"],
          [`ric_${s.sector}_received_past`, "Received, last 12m"],
        ],
        note: "Changes in firms’ own prices, not consumer prices: over the past 12 months, and expected over the next 12. The Fifth District covers Maryland, North Carolina, South Carolina, Virginia, the District of Columbia and most of West Virginia.",
      };
    }
    if (s.firms === "index")
      return {
        id: `index-${s.survey}`,
        title: `Diffusion indexes of prices paid and received, ${TITLE[s.survey]}`,
        unit: INDEX,
        index: true,
        goal: false,
        lines: [
          [`${s.survey}_paid_now`, "Paid, now"],
          [`${s.survey}_paid_next`, "Paid, 6m ahead"],
          [`${s.survey}_received_now`, s.survey === "tssos" ? "Selling, now" : "Received, now"],
          [`${s.survey}_received_next`, s.survey === "tssos" ? "Selling, 6m ahead" : "Received, 6m ahead"],
        ],
        note: `${s.survey === "bls" ? "Not seasonally adjusted. " : ""}The index is not a rate of inflation. Values above zero mean that more firms report, or expect in six months, higher prices than lower ones. The survey covers ${WHERE[s.survey]}.`,
      };
    return {
      id: "businesses",
      title: "Businesses’ expected CPI inflation and unit costs",
      unit: "Percent, mean",
      lines: [
        ["sofie_1y", "CPI, 12 months"],
        ["sofie_5y", "CPI, 5 years"],
        ["atl_bie", "Costs, 12 months"],
        ["atl_bie_long", "Costs, 5–10 years"],
      ],
      note: `CPI expectations are those of chief executives surveyed by the Cleveland Fed, quarterly for the next 12 months and each October for the next 5 years. Unit cost expectations are not inflation expectations: they refer to firms’ own costs in the Atlanta Fed’s district, which covers Alabama, Florida, Georgia and parts of Louisiana, Mississippi and Tennessee. ${JOINED}`,
    };
  }
  if (s.who === "forecasters") {
    if (s.pros === "spf")
      return {
        id: "forecasters",
        title: "Professional forecasters’ expected inflation",
        unit: PCT,
        lines: [
          ["spf_cpi_1y", "CPI, next year"],
          ["spf_cpi_10y", "CPI, 10 years"],
          ["spf_pce_q", "PCE, next quarter"],
          ["spf_pce_10y", "PCE, 10 years"],
          ["spf_core_q", "Core PCE, next qtr"],
        ],
        note: `Next year is the four quarters after the survey quarter. Forecasts for the next quarter are at annual rates, and those for 10 years are annual averages. ${JOINED}`,
      };
    return {
      id: `fed-${s.pros}`,
      title: `FOMC participants’ projections of ${s.pros === "core" ? "core PCE" : "PCE"} inflation`,
      unit: PCT,
      goal: false,
      lines: fedYears(s.pros, latest),
      note: `Projections are for the change from the fourth quarter of the previous year to the fourth quarter of the year indicated. “This year” is the year of the meeting.${s.pros === "core" ? " Participants do not provide longer-run projections of core PCE inflation." : ""} Dots mark the dates of the meetings.`,
    };
  }
  if (s.who === "models") {
    if (s.model === "dkw")
      return {
        id: "model-tips",
        title: "Expected inflation over 5 and 10 years, TIPS model",
        unit: "Percent, annual average, model estimate",
        lines: [
          ["dkw_5y", "5 years"],
          ["dkw_10y", "10 years"],
        ],
        note: "The Federal Reserve Board staff model of D’Amico, Kim and Wei separates expected CPI inflation from the risk and liquidity premiums in Treasury and TIPS yields. Values are for the last day published in each month.",
      };
    if (s.model === "cie")
      return {
        id: "model-common",
        title: "Index of Common Inflation Expectations",
        unit: "Percent, model estimate",
        lines: [
          ["cie_spf", "Forecasters’ scale"],
          ["cie_mich", "Households’ scale"],
        ],
        note: `The quarterly index of Federal Reserve Board staff summarizes the common movement of many measures of expected inflation. It is shown on two scales: the 10-year PCE forecasts of professional forecasters, and Michigan’s 5- to 10-year expectations of households. Dots mark the quarters.`,
      };
    return {
      id: "model-cleveland",
      title: "Expected inflation over 1, 5 and 10 years, Cleveland Fed model",
      unit: "Percent, annual average, model estimate",
      lines: [
        ["cle_1y", "1 year"],
        ["cle_5y", "5 years"],
        ["cle_10y", "10 years"],
      ],
      note: "Expected CPI inflation, estimated by the Bank from Treasury yields, inflation data, inflation swaps and surveys.",
    };
  }
  return {
    id: "markets",
    title: "Breakeven inflation rates",
    unit: "Percent, monthly average",
    digits: 2,
    lines: [
      ["be5", "5-year"],
      ["be10", "10-year"],
      ["be5y5y", "5y5y forward"],
    ],
    note: "Breakeven inflation is the yield on a nominal Treasury security less that on an inflation-protected security of the same maturity. The 5y5y forward rate covers the five years that begin five years from now. Breakevens also reflect risk and liquidity premiums and are not a pure measure of expected inflation.",
  };
}

/** Every combination of settings, for the tests. */
export function everyView() {
  const out = [];
  const walk = (keys, s) => {
    if (!keys.length) return void out.push(s);
    const [k, ...rest] = keys;
    const setting = SETTINGS[k];
    for (const v of !setting.when || setting.when(s) ? Object.keys(setting.options) : [setting.fallback])
      walk(rest, { ...s, [k]: v });
  };
  walk(Object.keys(SETTINGS), {});
  return out;
}

/* ---- Overview: the latest value of each source, by how far ahead it looks ---- */

const H = "Households";
const B = "Businesses";
/** [horizon, [[series, who, publisher, about]]] . `about` names the price measure and the period. */
const ROWS = [
  [
    "About 1 year ahead",
    [
      ["ny_sce_1y", H, "New York Fed", "Inflation, next 12 months"],
      ["mich_1y", H, "Michigan", "Prices, next 12 months"],
      ["sofie_1y", "Chief executives", "Cleveland Fed", "CPI, next 12 months"],
      ["atl_bie", `${B}, Southeast`, "Atlanta Fed", "Own unit costs, next 12 months"],
      ["ric_mfg_paid_next", "Manufacturers, Mid-Atlantic", "Richmond Fed", "Own prices paid, next 12 months"],
      [
        "ric_mfg_received_next",
        "Manufacturers, Mid-Atlantic",
        "Richmond Fed",
        "Own prices received, next 12 months",
      ],
      [
        "ric_svc_paid_next",
        "Non-manufacturers, Mid-Atlantic",
        "Richmond Fed",
        "Own prices paid, next 12 months",
      ],
      [
        "ric_svc_received_next",
        "Non-manufacturers, Mid-Atlantic",
        "Richmond Fed",
        "Own prices received, next 12 months",
      ],
      ["spf_cpi_1y", "Forecasters", "Philadelphia Fed", "CPI, next four quarters"],
      ["fomc_pce_y1", "Fed officials", "FOMC", (y) => `PCE, during ${y + 1}`],
      ["fomc_core_y1", "Fed officials", "FOMC", (y) => `Core PCE, during ${y + 1}`],
      ["cle_1y", "Model", "Cleveland Fed", "CPI, next 12 months"],
    ],
  ],
  [
    "3 to 5 years ahead",
    [
      ["ny_sce_3y", H, "New York Fed", "Inflation, 12 months from 2 years ahead"],
      ["ny_sce_5y", H, "New York Fed", "Inflation, 12 months from 4 years ahead"],
      ["sofie_5y", "Chief executives", "Cleveland Fed", "CPI, average of 5 years"],
      ["fomc_pce_y3", "Fed officials", "FOMC", (y) => `PCE, during ${y + 3}`],
      ["cle_5y", "Model", "Cleveland Fed", "CPI, average of 5 years"],
      ["dkw_5y", "TIPS model", "Fed Board", "CPI, average of 5 years"],
      ["be5", "Bond markets", "Treasury yields", "CPI, 5-year breakeven"],
    ],
  ],
  [
    "Longer",
    [
      ["mich_5y", H, "Michigan", "Prices, next 5 to 10 years"],
      ["atl_bie_long", `${B}, Southeast`, "Atlanta Fed", "Own unit costs, next 5 to 10 years"],
      ["spf_cpi_10y", "Forecasters", "Philadelphia Fed", "CPI, average of 10 years"],
      ["spf_pce_10y", "Forecasters", "Philadelphia Fed", "PCE, average of 10 years"],
      ["fomc_pce_long", "Fed officials", "FOMC", "PCE, longer run"],
      ["cle_10y", "Model", "Cleveland Fed", "CPI, average of 10 years"],
      ["dkw_10y", "TIPS model", "Fed Board", "CPI, average of 10 years"],
      ["cie_spf", "Common index", "Fed Board", "10-year PCE scale"],
      ["cie_mich", "Common index", "Fed Board", "Michigan 5- to 10-year scale"],
      ["be10", "Bond markets", "Treasury yields", "CPI, 10-year breakeven"],
      ["be5y5y", "Bond markets", "Treasury yields", "CPI, 5 years from 5 years ahead"],
    ],
  ],
];
/**
 * The Overview: {groups: [{label, rows}], ticks}. `byId`: the measures' rows by id. A Fed
 * projection for a third year is left out when the latest meeting gave none.
 */
export function overview(byId) {
  const latest = byId.fomc_pce_y1.as_of;
  const groups = ROWS.map(([label, list]) => ({
    label,
    rows: list
      .filter(([id]) => byId[id] && (!id.startsWith("fomc") || byId[id].as_of === latest))
      .map(([id, who, publisher, about]) => {
        const r = byId[id];
        return {
          id,
          who,
          publisher,
          about: typeof about === "function" ? about(Number(latest.slice(0, 4))) : about,
          value: r.rate.yy,
          digits: r.digits ?? 1,
          month: r.as_of,
          state: r.preliminary ? "preliminary" : r.to_date ? "to date" : "",
          source: r.credit,
          download: r.download !== false,
        };
      }),
  }));
  const values = groups.flatMap((g) => g.rows.map((r) => r.value));
  const [low, high] = [Math.min(0, Math.floor(Math.min(...values))), Math.ceil(Math.max(...values, 2))];
  return { groups, ticks: Array.from({ length: high - low + 1 }, (_, i) => low + i), low, high };
}
/** The Overview as a CSV: without the series that are not offered as a file. */
export const overviewTable = (o) => ({
  name: "inflation-expectations-latest",
  columns: [
    "how far ahead",
    "who was asked",
    "publisher",
    "about",
    "value, %",
    "month",
    "status",
    "credit (third-party data, not under our CC BY license)",
  ],
  rows: o.groups.flatMap((g) =>
    g.rows
      .filter((r) => r.download)
      .map((r) => [g.label, r.who, r.publisher, r.about, r.value, r.month, r.state, r.source]),
  ),
});
export const dated = (r) => `${month(r.month)}${r.state ? `, ${r.state}` : ""}`;

/** The list of sources, each name given once: the publisher's own credit, word for word, with its survey or
 * series as the link. Sources with one credit share a line. `list`: [{ name, credit, page, retrieved, stale }].
 * Returns, for each line, its pieces: [{ text, href? }]. */
export function credits(list) {
  const lines = Map.groupBy(list, (s) => `${s.credit}|${s.retrieved}|${s.stale}`);
  return [...lines.values()].map((same) => {
    const [{ credit, retrieved, stale }] = same;
    let left = credit.replace(/\.$/, "");
    const parts = [];
    const add = (text, href) => text && parts.push(href ? { text, href } : { text });
    const extra = [];
    for (const s of same) {
      const title = s.name.split(", ").slice(1).join(", ");
      const link = [s.name, title].find((t) => t && left.includes(t));
      if (!link) {
        extra.push({ text: title || s.name, href: s.page });
        continue;
      }
      const at = left.indexOf(link);
      add(left.slice(0, at));
      add(link, s.page);
      left = left.slice(at + link.length);
    }
    add(left);
    // a credit that names the publisher only: its series follow
    extra.forEach((e, i) => {
      add(i ? "; " : ", ");
      add(e.text, e.href);
    });
    add(
      `. Retrieved ${retrieved}${stale ? "; the latest update could not be retrieved, and these are the most recent data available" : ""}.`,
    );
    return parts;
  });
}
