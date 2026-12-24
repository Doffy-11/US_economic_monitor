// What the charts of the Real activity pages show, as labor-view.js does for the Labor market: the switch of
// each page, and for each choice its series, title, unit and note (docs/METHODS.md, "Real activity").

const RATE = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
const HOMES = { level: "Thousands of homes", yy: "y/y" };
const GROWTH = { yy: "y/y", "3m": "q/q ann." };
export const PAGES = {
  activity: {
    show: { name: "activity-show", label: "Show", options: { gdp: "Real GDP", spending: "Real consumer spending", retail: "Real retail sales", production: "Industrial production", starts: "Housing starts" }, fallback: "gdp" },
    growth: { name: "activity-growth", label: "Rate", options: { "3m": "q/q ann.", yy: "y/y" }, fallback: "3m", when: (s) => s.show === "gdp" },
    rate: { name: "activity-rate", label: "Rate", options: RATE, fallback: "yy", when: (s) => !["gdp", "starts"].includes(s.show) },
    figure: { name: "activity-figure", label: "Figure", options: HOMES, fallback: "level", when: (s) => s.show === "starts" },
    range: { name: "activity-range", label: "Dates" },
  },
  consumers: {
    show: { name: "consumers-show", label: "Show", options: { spending: "Real spending", category: "Spending by category", retail: "Real retail sales", income: "Real income", saving: "Saving rate" }, fallback: "spending" },
    rate: { name: "consumers-rate", label: "Rate", options: RATE, fallback: "yy", when: (s) => s.show !== "saving" },
    range: { name: "consumers-range", label: "Dates" },
    pick: "consumers-lines",
  },
  housing: {
    show: { name: "housing-show", label: "Show", options: { built: "Permits, starts and completions", stock: "Homes under construction", sales: "New home sales", investment: "Residential investment", prices: "House prices" }, fallback: "built" },
    figure: { name: "housing-figure", label: "Figure", options: HOMES, fallback: "level", when: (s) => ["built", "stock", "sales"].includes(s.show) },
    growth: { name: "housing-growth", label: "Rate", options: GROWTH, fallback: "yy", when: (s) => s.show === "investment" },
    rate: { name: "housing-rate", label: "Rate", options: { yy: "y/y", mm: "m/m" }, fallback: "yy", when: (s) => s.show === "prices" },
    range: { name: "housing-range", label: "Dates" },
  },
  business: {
    show: { name: "business-show", label: "Show", options: { investment: "Business investment", orders: "Orders and shipments", production: "Industrial production", capacity: "Capacity utilization", sales: "Manufacturing and trade sales", productivity: "Productivity", plants: "Plant capacity survey" }, fallback: "investment" },
    // only where a measure on the chart has both
    dollars: { name: "business-dollars", label: "In", options: { current: "Current dollars", real: "After inflation" }, fallback: "current", when: (s) => s.show === "orders" && (!s.lines || s.dollars === "real" || s.lines.some((id) => REAL_ORDERS.includes(id))) },
    of: { name: "business-of", label: "Measure", options: { labor: "Labor productivity", tfp: "Total factor productivity" }, fallback: "labor", when: (s) => s.show === "productivity" },
    growth: { name: "business-growth", label: "Rate", options: GROWTH, fallback: "yy", when: (s) => s.show === "investment" || (s.show === "productivity" && s.of !== "tfp") },
    rate: { name: "business-rate", label: "Rate", options: RATE, fallback: "yy", when: (s) => ["orders", "production", "sales"].includes(s.show) },
    range: { name: "business-range", label: "Dates" },
    pick: "business-lines",
  },
};
PAGES.production = {
  show: { name: "production-span", label: "Over", options: { 1: "1 month", 3: "3 months", 6: "6 months" }, fallback: "1" },
  range: { name: "production-range", label: "Dates" },
};
const UNIT = { yy: "Percent change from a year earlier, after inflation", "6m": "Percent change over 6 months, annualized, after inflation", "3m": "Percent change over 3 months, annualized, after inflation", mm: "Percent change from the month before, after inflation, not annualized" };
const CATEGORIES = [["durable_goods", "Durable goods"], ["nondurable_goods", "Nondurable goods"], ["housing_and_utilities", "Housing, utilities"], ["health_care", "Health care"], ["transportation_services", "Transportation"],
  ["recreation_services", "Recreation"], ["food_services_and_accommodations", "Food services, hotels"], ["financial_services_and_insurance", "Finance, insurance"], ["other_services", "Other services"], ["nonprofit_institutions", "Nonprofits"]];
const RETAIL_GAP = "The CPI for October 2025 was never published, so that month, and every rate that needs it, has no value.";

const ORDERS = [["new_orders_durable_goods", "Orders, durable goods"], ["new_orders_durable_goods_excluding_transportation", "Orders, durable, ex transportation"], ["new_orders_nondefense_capital_goods", "Orders, capital goods"], ["new_orders_total_manufacturing", "Orders, all factories"],
  ["shipments_durable_goods", "Shipments, durable goods"], ["shipments_nondefense_capital_goods_excluding_aircraft", "Shipments, capital goods ex aircraft"], ["shipments_total_manufacturing", "Shipments, all factories"]].map(([id, name]) => [`m3_${id}`, name]);
/** Those a matching BLS producer price takes inflation out of (config/activity.yaml, `price`). */
export const REAL_ORDERS = ["m3_new_orders_nondefense_capital_goods", "m3_new_orders_total_manufacturing", "m3_shipments_nondefense_capital_goods_excluding_aircraft", "m3_shipments_total_manufacturing"];
const PRODUCTION = [["total", "Total"], ["manufacturing", "Manufacturing"], ["durable_goods_manufacturing", "Durable goods"], ["motor_vehicles_and_parts", "Motor vehicles, parts"], ["nondurable_goods_manufacturing", "Nondurable goods"], ["mining", "Mining"], ["utilities", "Utilities"],
  ["consumer_goods", "Consumer goods"], ["business_equipment", "Business equipment"], ["defense_and_space_equipment", "Defense, space"], ["construction_supplies", "Construction supplies"], ["materials", "Materials"]].map(([id, name]) => [`ip_${id}`, name]);
const QUARTERLY = { yy: "Percent change from a year earlier", "3m": "Percent change from the quarter before, at a yearly rate" };
/** The unit of a rate, with what it is a rate of in place of "after inflation". */
const unitOf = (rate, what) => UNIT[rate].replace("after inflation", what);
const COUNTED = "Census Bureau and Department of Housing and Urban Development, seasonally adjusted. The latest months are estimates from samples and are revised.";

/** Homes counted: thousands, or their change over a year. */
function homes(figure, id, title, unit, scale, lines, note) {
  const yearly = figure === "yy";
  return { id: `${id}-${yearly ? "yy" : "level"}`, kind: "lines", title: `${title}: ${yearly ? "y/y" : "thousands of homes"}`, unit: yearly ? "Percent change from a year earlier, number of homes" : unit, scale: yearly ? "homesyy" : scale,
    lines: lines.map(([x, name]) => [`housing_${x}`, yearly ? "yy" : "val", name]), note };
}
const YEARLY_RATE = "Thousands of homes, at a yearly rate";

function housing(s) {
  if (s.show === "stock") return homes(s.figure, "homes-under-construction", "Homes under construction", "Thousands of homes, at the end of the month", "homestock", [["homes_under_construction", "Homes"]], `Homes started and not finished, a stock and not a yearly rate. ${COUNTED}`);
  if (s.show === "sales") return homes(s.figure, "new-home-sales", "New single-family home sales", YEARLY_RATE, "homes", [["new_single_family_home_sales", "Sales"]], `Newly built single-family homes sold; sales of existing homes are not included. The month’s sales times 12, after seasonal adjustment. ${COUNTED}`);
  if (s.show === "investment") return { id: `residential-investment-${s.growth}`, kind: "lines", scale: "real", title: `Real residential investment: ${GROWTH[s.growth]}`, unit: `${QUARTERLY[s.growth]}, after inflation`, lines: [["housing_real_residential_investment", s.growth, "Investment"]],
    note: "New homes, improvements to homes, and brokers’ commissions on sales, from BEA’s GDP accounts. One value a quarter." };
  if (s.show === "prices") return { id: `house-prices-${s.rate}`, kind: "lines", scale: s.rate === "mm" ? "nominalmm" : "nominal", title: `House prices, FHFA purchase-only index: ${RATE[s.rate]}`, unit: unitOf(s.rate, "not adjusted for inflation"), lines: [["housing_purchase_only_house_price_index", s.rate, "Prices"]],
    note: "Prices of the same single-family homes at each sale, for homes with mortgages owned or backed by Fannie Mae or Freddie Mac, seasonally adjusted. This product uses FHFA data but is neither endorsed nor certified by FHFA." };
  return homes(s.figure, "permits-starts-completions", "Building permits, housing starts and completions", YEARLY_RATE, "homes", [["building_permits", "Permits"], ["housing_starts", "Starts"], ["housing_completions", "Completions"]], `Homes authorized by permits, begun and finished in the month, times 12 after seasonal adjustment. Apartments count one by one. ${COUNTED}`);
}

function business(s) {
  const lines = (list, rate) => list.map(([id, name]) => [id, rate, name]);
  if (s.show === "orders") {
    const real = s.dollars === "real";
    return { id: `orders-and-shipments-${real ? "after-inflation" : "current-dollars"}-${s.rate}`, kind: "lines", choose: true, suffix: real ? "_real" : "", scale: `${real ? "real" : "nominal"}${s.rate === "mm" ? "mm" : ""}`,
      title: `Manufacturers’ orders and shipments${real ? ", after inflation" : ""}: ${RATE[s.rate]}`, unit: unitOf(s.rate, real ? "after inflation, our calculation" : "in current dollars"),
      known: ORDERS.map(([id]) => id), open: real ? [REAL_ORDERS[0], REAL_ORDERS[2]] : [ORDERS[0][0], ORDERS[1][0], ORDERS[2][0]],
      lines: real ? lines(ORDERS.filter(([id]) => REAL_ORDERS.includes(id)).map(([id, name]) => [`${id}_real`, name]), s.rate) : lines(ORDERS, s.rate),
      note: real ? "Our calculation: all factories are divided by the BLS producer price index for total manufacturing, which is not seasonally adjusted; capital goods, by the one for private capital equipment, the closest match and not the same list of goods. Durable goods have no matching producer price, so they are in current dollars only. Capital goods are nondefense."
        : "Seasonally adjusted, from the Census Bureau. Durable goods come out first in an advance report: its newest month is marked “advance” until the full report, and the month before is the one it revised. Capital goods are nondefense. Choose capital goods or all factories to see them after inflation." };
  }
  if (s.show === "production") return { id: `industrial-production-${s.rate}`, kind: "lines", choose: true, scale: s.rate === "mm" ? "realmm" : "real", title: `Industrial production: ${RATE[s.rate]}`, unit: unitOf(s.rate, "volume of output"),
    open: ["ip_total", "ip_manufacturing", "ip_mining", "ip_utilities"], lines: lines(PRODUCTION, s.rate), note: "Indexes of the volume of output, seasonally adjusted, from the Federal Reserve Board. Manufacturing, mining and utilities make up the total; the goods and materials are the same output, by use." };
  if (s.show === "capacity") return { id: "capacity-utilization", kind: "lines", scale: "capacity", title: "Capacity utilization", unit: "Percent of capacity", lines: lines([["cu_total_industry", "Total"], ["cu_manufacturing", "Manufacturing"], ["cu_mining", "Mining"], ["cu_utilities", "Utilities"]], "val"),
    note: "Output as a percent of the output that could be kept up, as the Federal Reserve Board estimates it, seasonally adjusted." };
  if (s.show === "sales") return { id: `manufacturing-and-trade-sales-${s.rate}`, kind: "lines", scale: s.rate === "mm" ? "realmm" : "real", title: `Real manufacturing and trade sales: ${RATE[s.rate]}`, unit: UNIT[s.rate], lines: lines([["sales_real_manufacturing_and_trade_sales", "Sales"]], s.rate),
    note: "Sales of factories, merchant wholesalers and stores, after inflation, as BEA publishes them. A good is counted at each sale. They come out a month after consumer spending." };
  if (s.show === "productivity" && s.of === "tfp") return { id: "total-factor-productivity", kind: "lines", scale: "real", title: "Total factor productivity, business sector: q/q ann.", unit: "Percent change from the quarter before, at a yearly rate, as published", lines: lines([["tfp_unadjusted", "Unadjusted"], ["tfp_utilization_adjusted", "Utilization-adjusted"]], "3m"),
    note: "Growth of output beyond that of labor and capital; the adjusted series also takes out changes in how hard they are used. Published by the Federal Reserve Bank of San Francisco as 400 times the change in the logarithm, and revised with every release. John G. Fernald, “A Quarterly, Utilization-Adjusted Series on Total Factor Productivity,” FRBSF Working Paper 2012-19." };
  if (s.show === "productivity") return { id: `labor-productivity-${s.growth}`, kind: "lines", scale: "real", title: `Labor productivity: ${GROWTH[s.growth]}`, unit: `${QUARTERLY[s.growth]}, output per hour, after inflation`, lines: lines([["productivity_nonfarm_business", "Nonfarm business"], ["productivity_business", "Business"], ["productivity_manufacturing", "Manufacturing"]], s.growth),
    note: "Output per hour worked by everyone in the sector, from BLS. One value a quarter, revised twice." };
  if (s.show === "plants") return { id: "plant-capacity-survey", kind: "lines", scale: "plants", title: "Plants below full capacity, by reason", unit: "Percent of plants running below full capacity", lines: lines([["plant_insufficient_supply_of_materials", "Short of materials"], ["plant_insufficient_orders", "Short of orders"]], "val"),
    note: "The share of manufacturing plants running below full capacity that name insufficient materials, or insufficient orders, as a reason; a plant can name several. From the Census Bureau, quarterly since 2013, not seasonally adjusted." };
  return { id: `business-investment-${s.growth}`, kind: "lines", scale: "real", choose: true,
    open: ["nonresidential_fixed_investment", "equipment", "structures", "intellectual_property_products"].map((id) => `investment_${id}`), // data centers move far more: a checkbox adds them
    title: `Real business investment: ${GROWTH[s.growth]}`, unit: `${QUARTERLY[s.growth]}, after inflation`,
    lines: lines([["nonresidential_fixed_investment", "Total"], ["equipment", "Equipment"], ["structures", "Structures"], ["intellectual_property_products", "Intellectual property"], ["data_centers", "Data centers"]].map(([id, name]) => [`investment_${id}`, name]), s.growth),
    note: "Private fixed investment other than in homes, from BEA. Intellectual property is software, research and development, and artistic originals. Data centers are the buildings alone, a part of structures, published from 2020; the computers in them are equipment." };
}

/** The view chosen, in the form of labor-view.js. */
export function chart(page, s) {
  if (page === "production") return { id: `breadth-of-production-${s.show}`, title: `Diffusion index of industrial production, over ${PAGES.production.show.options[s.show]}`, unit: "Index", kind: "lines", scale: "diffusion", at: { value: 50, label: "50", free: true },
    lines: [[`ip_diffusion_${s.show}`, "val", "Diffusion index"]],
    note: `The percent of the series of industrial production that rose over ${PAGES.production.show.options[s.show]}, plus half of the percent with no change. At 50, as many rise as fall. Factories, mines and utilities only. Published by the Federal Reserve Board, a month behind industrial production.` };
  if (page === "housing") return housing(s);
  if (page === "business") return business(s);
  if (s.show === "starts") return homes(s.figure, "housing-starts", "Housing starts", YEARLY_RATE, "homes", [["housing_starts", "Starts"]], `Homes whose construction began in the month, times 12 after seasonal adjustment. ${COUNTED}`);
  if (s.show === "production") return { ...business({ ...s, show: "production" }), choose: false, id: `total-industrial-production-${s.rate}`, lines: [["ip_total", s.rate, "Output"]], note: "The volume of output of factories, mines and utilities, seasonally adjusted, from the Federal Reserve Board." };
  if (s.show === "gdp") {
    const yearly = s.growth === "yy";
    return { id: `real-gdp-${yearly ? "yy" : "qq"}`, title: `Real GDP: ${yearly ? "y/y" : "q/q ann."}`, unit: yearly ? UNIT.yy : "Percent change from the quarter before, at a yearly rate, after inflation", kind: "lines", scale: "real",
      lines: [["gdp_real_gdp", s.growth, "Real GDP"]], reference: yearly ? "growth of real GDP" : undefined, note: "One value a quarter, at its last month. BEA revises each quarter in the two months after its first estimate, and all of them once a year." };
  }
  const base = { kind: "lines", scale: s.rate === "mm" ? "realmm" : "real", unit: UNIT[s.rate] };
  const lines = (list) => list.map(([id, name]) => [id, s.rate, name]);
  if (s.show === "retail") return { ...base, id: `real-retail-sales-${s.rate}`, title: `Real retail and food services sales: ${RATE[s.rate]}`, lines: lines([["retail_real_retail_and_food_services_sales", "Real retail sales"]]),
    note: `Our calculation: seasonally adjusted sales of stores, restaurants and bars, from the Census Bureau, divided by the CPI for all items. ${RETAIL_GAP}` };
  if (s.show === "income") return { ...base, id: `real-income-${s.rate}`, title: `Real personal income: ${RATE[s.rate]}`, lines: lines([["income_real_disposable_personal_income", "Disposable"], ["income_real_personal_income_excluding_transfers", "Excluding transfers"]]),
    note: "Disposable income is personal income less taxes. Income excluding transfers leaves out government benefits such as Social Security; it is before taxes. Both are BEA’s own series after inflation, by the PCE price index." };
  if (s.show === "saving") return { id: "saving-rate", kind: "lines", scale: "level", title: "Personal saving rate", unit: "Percent of disposable personal income", lines: [["income_personal_saving_rate", "val", "Saving rate"]],
    note: "What people save out of their income after taxes: saving divided by disposable personal income, as BEA publishes it." };
  if (s.show === "category") return { ...base, id: `real-spending-by-category-${s.rate}`, title: `Real consumer spending by category: ${RATE[s.rate]}`, lines: lines(CATEGORIES.map(([id, name]) => [`pce_${id}`, name])), choose: true,
    note: "Durable and nondurable goods, and the kinds of services BEA publishes. Nonprofits is what nonprofit institutions spend to serve households, less what households pay them." };
  if (page === "activity") return { ...base, id: `real-consumer-spending-${s.rate}`, title: `Real consumer spending: ${RATE[s.rate]}`, lines: lines([["pce_total", "Real consumer spending"]]), note: "All goods and services bought by or for households, from BEA, monthly." };
  return { ...base, id: `real-consumer-spending-${s.rate}`, title: `Real consumer spending: ${RATE[s.rate]}`, lines: lines([["pce_total", "Total"], ["pce_goods", "Goods"], ["pce_services", "Services"]]),
    note: "Goods and services bought by or for households, from BEA, monthly. Total spending is about two-thirds services." };
}

/** [series, name, how Build a chart shows it, the figure] of the figures on the Overview. */
export const MAIN = [
  ["gdp_real_gdp", "Real GDP, q/q ann., %", "3m", "d3"],
  ["gdp_final_sales_to_private_domestic_purchasers", "Final sales to private domestic purchasers, q/q ann., %", "3m", "d3"],
  ["pce_total", "Real consumer spending, m/m, %", "mm", "d1"],
  ["retail_real_retail_and_food_services_sales", "Real retail sales, m/m, %", "mm", "d1"],
  ["income_real_disposable_personal_income", "Real disposable income, y/y, %", "yy", "d12"],
  ["income_personal_saving_rate", "Saving rate, %", "val", "lv"],
  ["ip_total", "Industrial production, m/m, %", "mm", "d1"],
  ["housing_housing_starts", "Housing starts, thousands, yearly rate", "val", "lv"],
];
/** Those of the home page. */
export const HOME = ["gdp_real_gdp", "gdp_final_sales_to_private_domestic_purchasers", "pce_total", "income_real_disposable_personal_income"];
