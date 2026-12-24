// Text of "Path to 2%", from path.json. Facts only; the scenarios are arithmetic, not forecasts.
import { list, longMonth, month, rate } from "./format.js";
import { short, spelled } from "./labels.js";

export const NAMES = { cpi_core: "Core CPI", pce_core: "Core PCE" };
const two = (v) => rate(v, 2);

const ahead = (h) => `${h} months`;

export function facts(file) {
  return Object.entries(file.measures)
    .map(([id, m], i) => {
      const needed = m.required.map(([, h, monthly]) => `${ahead(h)} ahead ${two(monthly)}%`);
      const [yy, mm] = i ? [short("yy"), short("mm")] : [spelled("yy"), spelled("mm")];
      return `${NAMES[id]}, ${longMonth(m.as_of)}: ${yy} ${rate(m.rate_now)}%; average ${mm} over the latest 3 months ${two(m.paces.recent.monthly)}%; ` +
        `constant m/m pace for a y/y of ${file.goal}% ${list(needed)}.`;
    })
    .join(" ");
}

export const TITLES = {
  leaving: "Core m/m changes leaving the y/y window over the next 12 months",
  path: "Core y/y and constant-pace scenarios",
  needed: (file, target = file.goal) => `Monthly pace that would bring 12-month core inflation to ${target}% in ${list(file.horizons.map(String))} months`,
};

export const scenarioNames = (m, goal) => ({
  recent: `At the latest 3-month average m/m, ${two(m.paces.recent.monthly)}%`,
  goal: `At a ${goal}% annualized pace, ${two(m.paces.goal.monthly)}% m/m`,
});

/** Stated whenever a required pace is below zero. */
export const negativeNote = (file, required = null) =>
  Object.entries(file.measures).some(([id, m]) => (required?.[id] ?? m.required).some(([, , monthly]) => monthly !== null && monthly < 0))
    ? "A negative pace means that prices would have to fall every month until the target month."
    : "";

/** The file with every published y/y of each index (rates.json) as the chart's history. */
export function withHistory(file, rates) {
  const measures = Object.fromEntries(Object.entries(file.measures).map(([id, m]) => {
    const months = rates.series.find((s) => s.id === id).months.filter(([k]) => k <= m.as_of).map(([k, , , , yy]) => [k, yy]);
    return [id, { ...m, history: months.slice(months.findIndex(([, v]) => v !== null)) }];
  }));
  return { ...file, measures };
}

/** Collapsible table under Figure 2: months in the history shown with no published y/y. [index, months] */
export const historyGaps = (file) =>
  Object.entries(file.measures)
    .map(([id, m]) => [NAMES[id], m.history.filter(([, v]) => v === null).map(([k]) => month(k))])
    .filter(([, gaps]) => gaps.length)
    .map(([name, gaps]) => [name, list(gaps)]);

export { two };

/* ---- Path to 2% page: one index at a time ---- */

/** The reader's own pace, in the chart subtitle: y/y at the end of that scenario. */
export const mineLine = (pace, key, value) => (value === null || value === undefined ? "" : `At your pace of ${two(pace)}% a month, y/y would be ${rate(value)}% in ${month(key)}.`);
