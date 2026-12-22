// Text of "Path to 2%", from path.json. Facts only; the scenarios are arithmetic, not forecasts.
import { list, longMonth, month, rate } from "./format.js";
import { short, spelled } from "./labels.js";

export const NAMES = { cpi_core: "Core CPI", pce_core: "Core PCE" };
const two = (v) => (v === null ? "–" : v.toFixed(2).replace("-", "−"));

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
  needed: (file, target = file.goal) => `Constant m/m pace that puts core y/y at ${target}% in ${list(file.horizons.map(String))} months`,
};

export const scenarioNames = (m, goal) => ({
  recent: `At the latest 3-month average m/m, ${two(m.paces.recent.monthly)}%`,
  goal: `At a ${goal}% annualized pace, ${two(m.paces.goal.monthly)}% m/m`,
});

/** Stated whenever a required pace is below zero. */
export const negativeNote = (file, required = null) =>
  Object.entries(file.measures).some(([id, m]) => (required?.[id] ?? m.required).some(([, , monthly]) => monthly !== null && monthly < 0))
    ? "A negative pace means prices would have to fall every month until the target month."
    : "";

/** Collapsible table under Figure 2: months in the history shown with no published y/y. [index, months] */
export const historyGaps = (file) =>
  Object.entries(file.measures)
    .map(([id, m]) => [NAMES[id], m.history.filter(([, v]) => v === null).map(([k]) => month(k))])
    .filter(([, gaps]) => gaps.length)
    .map(([name, gaps]) => [name, list(gaps)]);

export { two };

/* ---- Path to 2% page: one index at a time ---- */

/**
 * "Latest reading": plain sentences for one index, the reader's target and pace. `required` is
 * [[target month, months ahead, m/m pace %, annualized]]; `mine` is {pace, month, value} or null.
 */
export function reading(m, id, target, required, mine = null) {
  const name = NAMES[id].replace("Core", "core");
  const out = [
    `In ${longMonth(m.as_of)}, ${name} rose ${rate(m.rate_now)}% over the past year (y/y: the change from the same month a year earlier).`,
    `Over the past three months, it rose an average of ${two(m.paces.recent.monthly)}% a month (m/m: the change from one month to the next, seasonally adjusted, not annualized).`,
  ];
  const paces = required.filter(([, , pace]) => pace !== null).map(([t, h, pace]) => `${two(pace)}% to get there in ${h} months, by ${month(t)}`);
  if (paces.length) out.push(`For y/y to reach ${target}%, m/m would have to average ${list(paces)}, every month from now.`);
  if (mine && mine.value !== null) out.push(`If m/m stayed at your pace of ${two(mine.pace)}% every month, y/y would be ${rate(mine.value)}% in ${month(mine.month)}.`);
  return out;
}
