// What the charts of the Real activity pages show, as labor-view.js does for the Labor market: the switch of
// each page, and for each choice its series, title, unit and note (docs/METHODS.md, "Real activity").

const RATE = { yy: "y/y", "6m": "6m ann.", "3m": "3m ann.", mm: "m/m" };
export const PAGES = {
  activity: {
    show: { name: "activity-show", label: "Show", options: { gdp: "Real GDP", spending: "Real consumer spending", retail: "Real retail sales" }, fallback: "gdp" },
    growth: { name: "activity-growth", label: "Rate", options: { "3m": "q/q ann.", yy: "y/y" }, fallback: "3m", when: (s) => s.show === "gdp" },
    rate: { name: "activity-rate", label: "Rate", options: RATE, fallback: "yy", when: (s) => s.show !== "gdp" },
    range: { name: "activity-range", label: "Dates" },
  },
  consumers: {
    show: { name: "consumers-show", label: "Show", options: { spending: "Real spending", category: "Spending by category", retail: "Real retail sales", income: "Real income", saving: "Saving rate" }, fallback: "spending" },
    rate: { name: "consumers-rate", label: "Rate", options: RATE, fallback: "yy", when: (s) => s.show !== "saving" },
    range: { name: "consumers-range", label: "Dates" },
    pick: "consumers-lines",
  },
};
const UNIT = { yy: "Percent change from a year earlier, after inflation", "6m": "Percent change over 6 months, annualized, after inflation", "3m": "Percent change over 3 months, annualized, after inflation", mm: "Percent change from the month before, after inflation, not annualized" };
const CATEGORIES = [["durable_goods", "Durable goods"], ["nondurable_goods", "Nondurable goods"], ["housing_and_utilities", "Housing, utilities"], ["health_care", "Health care"], ["transportation_services", "Transportation"],
  ["recreation_services", "Recreation"], ["food_services_and_accommodations", "Food services, hotels"], ["financial_services_and_insurance", "Finance, insurance"], ["other_services", "Other services"], ["nonprofit_institutions", "Nonprofits"]];
const RETAIL_GAP = "The CPI for October 2025 was never published, so that month, and every rate that needs it, has no value.";

/** The view chosen, in the form of labor-view.js. */
export function chart(page, s) {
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
];
/** Those of the home page. */
export const HOME = ["gdp_real_gdp", "gdp_final_sales_to_private_domestic_purchasers", "pce_total", "income_real_disposable_personal_income"];
