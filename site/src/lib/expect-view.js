// Inflation expectations: three charts, never mixed. Each has its own series, unit and source.
export const CHARTS = [
  {
    id: "households", heading: "Households", title: "Households: expected inflation 1, 3 and 5 years ahead", unit: "Percent, median",
    ids: ["ny_sce_1y", "ny_sce_3y", "ny_sce_5y"], names: ["1 year ahead", "3 years ahead", "5 years ahead"], digits: 1, csvUnit: "expected inflation, %",
    note: "The survey asks households what they expect inflation to be over the next 12 months, and over the 12 months that start two and four years from now.",
  },
  {
    id: "firms", heading: "Firms", title: "Firms: expected growth of their own unit costs, next 12 months", unit: "Percent, mean",
    ids: ["atl_bie"], names: ["Expected unit cost growth"], short: ["Unit costs"], digits: 1, csvUnit: "%",
    note: "This is not expected inflation. Firms are asked how much their own cost of producing one unit will change over the next 12 months.",
  },
  {
    id: "markets", heading: "Bond markets", title: "Bond markets: breakeven inflation rates", unit: "Percent, average of the days",
    ids: ["be5", "be10", "be5y5y"], names: ["5-year", "10-year", "5-year forward, starting in 5 years"], short: ["5-year", "10-year", "5y5y forward"], digits: 2, csvUnit: "breakeven, %",
    note: "Breakevens also include risk and liquidity premiums, so they are not a pure measure of expected inflation.",
  },
];
