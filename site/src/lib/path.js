// Text of "Path to 2%", from path.json. Facts only; the scenarios are arithmetic, not forecasts.
import { list, longMonth, month, rate } from "./format.js";

export const NAMES = { cpi_core: "Core CPI", pce_core: "Core PCE" };
const two = (v) => (v === null ? "–" : v.toFixed(2).replace("-", "−"));

const ahead = (h) => `${h} months`;

export function facts(file) {
  return Object.entries(file.measures)
    .map(([id, m]) => {
      const needed = m.required.map(([, h, monthly]) => `${ahead(h)} ahead ${two(monthly)}%`);
      return `${NAMES[id]}, ${longMonth(m.as_of)}: 12-month rate ${rate(m.rate_now)}%; average monthly change over the latest 3 months ${two(m.paces.recent.monthly)}%; ` +
        `monthly pace for a 12-month rate of ${file.goal}% ${list(needed)}.`;
    })
    .join(" ");
}

export const TITLES = {
  leaving: "Monthly core changes leaving the 12\u2011month window over the next 12 months",
  path: "12\u2011month core inflation and constant-pace scenarios",
  needed: (file, target = file.goal) => `Constant monthly pace that puts the 12\u2011month core rate at ${target}% in ${list(file.horizons.map(String))} months`,
};

export const scenarioNames = (m, goal) => ({
  recent: `At the latest 3-month average, ${two(m.paces.recent.monthly)}% a month`,
  goal: `At a ${goal}% annualized pace, ${two(m.paces.goal.monthly)}% a month`,
});

/** Stated whenever a required pace is below zero. */
export const negativeNote = (file, required = null) =>
  Object.entries(file.measures).some(([id, m]) => (required?.[id] ?? m.required).some(([, , monthly]) => monthly !== null && monthly < 0))
    ? "A negative pace means prices would have to fall every month until the target month."
    : "";

/** Months in the history shown with no published 12-month rate. */
export const historyGaps = (file) =>
  Object.entries(file.measures)
    .map(([id, m]) => [id, m.history.filter(([, v]) => v === null).map(([k]) => month(k))])
    .filter(([, gaps]) => gaps.length)
    .map(([id, gaps]) => `${NAMES[id]} has no published 12-month rate for ${list(gaps)}.`)
    .join(" ");

export { two };
