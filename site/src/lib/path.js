// Text of "Path to 2%", from path.json. Facts only; the scenarios are arithmetic, not forecasts.
import { list, longMonth, month, rate } from "./format.js";

export const NAMES = { cpi_core: "Core CPI", pce_core: "Core PCE" };
const two = (v) => (v === null ? "–" : v.toFixed(2).replace("-", "−"));

export function facts(file) {
  return Object.entries(file.measures)
    .map(([id, m]) => {
      const needed = m.required.map(([t, monthly]) => `${longMonth(t)} ${two(monthly)}%`);
      return `${NAMES[id]}, ${longMonth(m.as_of)}: 12-month rate ${rate(m.rate_now)}%; average monthly change over the latest 3 months ${two(m.paces.recent.monthly)}%; ` +
        `monthly pace for a 12-month rate of ${file.goal}% by ${list(needed)}.`;
    })
    .join(" ");
}

export const TITLES = {
  leaving: "Monthly core changes leaving the 12\u2011month window over the next 12 months",
  path: "12\u2011month core inflation and two constant-pace scenarios",
  needed: "Constant monthly pace that puts the 12\u2011month core rate at 2%",
};

export const scenarioNames = (m, goal) => ({
  recent: `At the latest 3-month average, ${two(m.paces.recent.monthly)}% a month`,
  goal: `At a ${goal}% annualized pace, ${two(m.paces.goal.monthly)}% a month`,
});

/** Targets 12 or more months ahead need only the goal pace; say so when it applies. */
export function windowNote(file) {
  const notes = Object.entries(file.measures).map(([id, m]) => {
    const full = m.required.filter(([t]) => (t.slice(0, 4) - m.as_of.slice(0, 4)) * 12 + (t.slice(5) - m.as_of.slice(5)) >= 12);
    return full.length ? `${NAMES[id]}: by ${list(full.map(([t]) => month(t)))} the 12-month window holds only scenario months, so the pace is the ${file.goal}% annualized pace.` : "";
  });
  return notes.filter(Boolean).join(" ");
}

export const adjusted = (file) =>
  Object.entries(file.measures)
    .filter(([, m]) => Math.abs(m.rate_now - m.rate_now_adjusted) >= 0.005)
    .map(([id, m]) => `${NAMES[id]} scenarios start from the seasonally adjusted index, whose 12-month rate for ${month(m.as_of)} is ${m.rate_now_adjusted.toFixed(2)}%, against ${m.rate_now.toFixed(2)}% published.`)
    .join(" ");

/** Months in the history shown with no published 12-month rate. */
export const historyGaps = (file) =>
  Object.entries(file.measures)
    .map(([id, m]) => [id, m.history.filter(([, v]) => v === null).map(([k]) => month(k))])
    .filter(([, gaps]) => gaps.length)
    .map(([id, gaps]) => `${NAMES[id]} has no published 12-month rate for ${list(gaps)}.`)
    .join(" ");

export { two };
