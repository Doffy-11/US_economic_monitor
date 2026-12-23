// Inflation by supply and demand: the San Francisco Fed's series, their names and the words that explain them.
export const SCOPES = { headline: "Headline", core: "Core" };
export const PARTS = ["Supply-driven", "Demand-driven", "Ambiguous"];
export const ids = (scope) => ["supply", "demand", "ambiguous"].map((k) => `sf_${k}_${scope}`);
export const CYCLICAL = ["sf_cyclical", "sf_acyclical"];
export const CYCLICAL_NAMES = ["Cyclical core PCE", "Acyclical core PCE"];
export const BANK = "Federal Reserve Bank of San Francisco";
export const title = (scope) => `${scope === "core" ? "Core" : "Headline"} PCE, y/y: supply-driven, demand-driven and ambiguous contributions`;
/** The largest gap, in any month, between the sum of the three parts and BEA's y/y (headline and
 * core), rounded up to a tenth of a percentage point: "0.1". */
export function largestGap(history) {
  const gaps = Object.keys(SCOPES).flatMap((scope) => {
    const parts = ids(scope).map((id) => history.rows[id].yy);
    return history.rows[scope === "core" ? "core" : "pce"].yy.map((v, i) => (v === null || parts.some((p) => p[i] === null) ? 0 : Math.abs(parts.reduce((a, p) => a + p[i], 0) - v)));
  });
  return (Math.ceil(Math.max(...gaps) * 10) / 10).toFixed(1);
}
/** One plain sentence each, after the Bank's description of its method. */
export const WORDS = [
  ["Supply-driven", "categories whose price and quantity moved in opposite directions that month, compared with what was expected, such as a higher price with less bought."],
  ["Demand-driven", "categories whose price and quantity moved in the same direction, such as a higher price with more bought."],
  ["Ambiguous", "categories where the price or the quantity moved too little from what was expected to tell the two apart."],
];
