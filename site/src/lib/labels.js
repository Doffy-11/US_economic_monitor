// The rate labels used on every page, in tables and in CSV headers (docs/METHODS.md, Glossary).
// Each page spells a label out the first time it uses it, then uses the short form.
export const LABELS = {
  mm: { short: "m/m", long: "change from the previous month, seasonally adjusted, not annualized" },
  ann3: { short: "3m ann.", long: "3-month change, annualized" },
  ann6: { short: "6m ann.", long: "6-month change, annualized" },
  yy: { short: "y/y", long: "12-month change" },
  qq: {
    short: "q/q ann.",
    long: "change in the quarterly average index from the previous quarter, annualized",
  },
};

/** Pulse horizons, in months, to label keys. */
export const HORIZON_KEY = { 1: "mm", 3: "ann3", 6: "ann6", 12: "yy" };

export const short = (key) => LABELS[key].short;
/** First use on a page: "3-month change, annualized (3m ann.)". */
export const spelled = (key) => `${LABELS[key].long} (${LABELS[key].short})`;

/** One short line of help for a setting's chosen option, shown under the settings bar. The same
 * words everywhere; keyed by setting name, then option value. */
export const SETTING_HELP = {
  weight: {
    spending: "Categories are weighted by their share of spending.",
    equal: "Every category has the same weight.",
  },
  show: {
    share: "Share of spending at or above each threshold.",
    contribution: "Contribution of those categories to inflation.",
  },
  bar: {
    contribution: "The category’s weight times its price change.",
    change: "The contribution less that of the previous month.",
  },
};
