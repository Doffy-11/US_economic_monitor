// Every setting is kept in the address, so a view can be shared. Each name starts with its
// section. The parsing is pure so it can be tested; the last part wires it to the page.

/** All settings, by name. A name not listed here is refused, so two sections cannot share one. */
export const NAMES = [
  "chart-series",
  "chart-freq",
  "chart-range",
  "chart-base",
  "chart-add",
  // Inflation rates, now Build a chart, which reads them and opens the same chart
  "pulse-range",
  "pulse-freq",
  "pulse-index",
  "pulse-measure",
  "pulse-rate",
  "moved-index",
  "moved-basis",
  "moved-components",
  "moved-sort",
  "moved-month",
  "moved-group",
  "moved-item",
  "moved-range",
  "breadth-index",
  "breadth-scope",
  "breadth-range",
  "breadth-custom",
  "breadth-view",
  "breadth-weight",
  "breadth-show",
  "breakdown-index",
  "breakdown-rate",
  "breakdown-bar",
  "breakdown-from",
  "breakdown-order",
  "breakdown-layout",
  "breakdown-view",
  "breakdown-q",
  "breakdown-row",
  "breakdown-open",
  "breakdown-range",
  "breakdown-compare",
  "breakdown-month",
  "breakdown-to",
  "breakdown-from-month",
  "breakdown-with",
  "breakdown-change-to",
  "breakdown-change-from",
  "breakdown-change-order",
  "breakdown-figure",
  "alt-rate",
  "alt-sort",
  "alt-compare",
  "alt-row",
  "alt-range",
  "alt-out",
  "alt-view",
  "alt-mrate",
  "alt-avg",
  "alt-month",
  "alt-to",
  "alt-from",
  "alt-open",
  "alt-q",
  "alt-color",
  "alt-qto",
  "alt-qfrom",
  // what was closed on Compare inflation measures before December 2026: read, no longer written
  "alt-closed",
  "alt-shut",
  "parts-split",
  "parts-index",
  "parts-scope",
  "parts-rate",
  "parts-what",
  "parts-range",
  // Inflation by supply and demand, now a split of the PCE page: read, no longer written
  "supply-scope",
  "supply-range",
  "expect-who",
  "expect-house",
  "expect-people",
  "expect-firms",
  "expect-sector",
  "expect-survey",
  "expect-pros",
  "expect-model",
  "expect-range",
  "path-pace",
  "path-target",
  "path-index",
  "path-range",
  "overview-range",
  "labor-show",
  "labor-range",
  "people-show",
  "people-group",
  "people-range",
  "openings-show",
  "openings-from",
  "openings-range",
  "pce-show",
  "cpi-show",
  "jobs-show",
  "jobs-split",
  "jobs-figure",
  "jobs-range",
  "hiring-scope",
  "hiring-span",
  "hiring-range",
  "wages-show",
  "wages-who",
  "wages-rate",
  "wages-for",
  "wages-cut",
  "wages-category",
  "wages-lines",
  "wages-range",
  "activity-show",
  "activity-growth",
  "activity-rate",
  "activity-figure",
  "activity-range",
  "consumers-show",
  "consumers-rate",
  "consumers-lines",
  "consumers-range",
  "production-span",
  "production-range",
  "housing-show",
  "housing-figure",
  "housing-growth",
  "housing-rate",
  "housing-range",
  "business-show",
  "business-dollars",
  "business-of",
  "business-growth",
  "business-rate",
  "business-lines",
  "business-range",
  "gdp-show",
  "gdp-split",
  "gdp-range",
  "gdp-view",
  "gdp-quarter",
  "gdp-to",
  "gdp-rate",
  "gdp-color",
  "gdp-row",
  "gdp-figure",
  "gdp-dates",
  "nowcast-show",
  "nowcast-quarter",
  "nowcast-range",
  "calendar-show",
];

/** Names used before settings were prefixed, still read so older links keep working.
 * `index` was first What moved's switch, so it goes there. */
export const ALIASES = {
  range: "pulse-range",
  index: "moved-index",
  basis: "moved-basis",
  components: "moved-components",
  scope: "breadth-scope",
  breadth: "breadth-range",
};

const known = (name) => {
  if (!NAMES.includes(name)) throw new Error(`Unknown setting: ${name}`);
  return name;
};

/** Parse a query string, translating old names. A new name wins over its old alias. */
export function normalise(search) {
  const input = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const [key, value] of input) {
    const name = ALIASES[key] ?? key;
    if (NAMES.includes(name) && !out.has(name) && !(name !== key && input.has(name))) out.set(name, value);
  }
  return out;
}

/** The value of a setting, or `fallback` when it is missing or not allowed. */
export function read(params, name, allowed, fallback) {
  const value = params.get(known(name));
  const ok = typeof allowed === "function" ? allowed(value) : allowed.includes(value);
  return value !== null && ok ? value : fallback;
}

/** Store a setting; the default is not written, so a plain view has a plain address. */
export function write(params, name, value, fallback) {
  if (value === fallback || value === null || value === undefined || value === "") params.delete(known(name));
  else params.set(known(name), String(value));
  return params;
}

/* ---- in the page ---- */

let current = null;
let later = null;

function params() {
  if (current === null) {
    current = normalise(location.search);
    sync(); // rewrite old names at once
  }
  return current;
}

function sync() {
  const url = new URL(location.href);
  url.search = current.toString();
  if (url.href === location.href) return;
  // Browsers limit how often the address may change (Safari: 100 times in 10 seconds, then an
  // error), which dragging a slider can reach. The page goes on; the address follows later.
  try {
    history.replaceState(null, "", url);
  } catch {
    /* tried again below */
  }
  clearTimeout(later);
  if (location.href !== url.href) later = setTimeout(sync, 2000);
}

export const get = (name, allowed, fallback) => read(params(), name, allowed, fallback);

/** Whether the address holds a setting that starts with `prefix`, other than `except`. */
export const any = (prefix, except = "") =>
  [...params().keys()].some((k) => k.startsWith(prefix) && k !== except);

export function set(name, value, fallback) {
  write(params(), name, value, fallback);
  sync();
}
