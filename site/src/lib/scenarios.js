// The Path to 2% arithmetic, for a reader's own pace and target. A line-by-line port of
// pipeline/measures/path.py; tests check that it gives the pipeline's numbers.
import { shift } from "./format.js";

export const monthsBetween = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));

/** Monthly change (fraction) to an annualized percent. */
export const yearly = (pace) => ((1 + pace) ** 12 - 1) * 100;

/** The monthly pace (fraction) equal to an annualized percent. */
export const monthly = (goal) => (1 + goal / 100) ** (1 / 12) - 1;

/** The paces the pipeline uses: latest 3-month average, latest 12 months, and the goal pace. */
export function paces(adjusted, last, goal) {
  return {
    recent: (adjusted[last] / adjusted[shift(last, -3)]) ** (1 / 3) - 1,
    year: (adjusted[last] / adjusted[shift(last, -12)]) ** (1 / 12) - 1,
    goal: monthly(goal),
  };
}

/** Seasonal factor for a future month: the latest same calendar month with both levels. */
export function factor(adjusted, plain, month) {
  for (const back of [12, 24]) {
    const m = shift(month, -back);
    if (adjusted[m] && plain[m]) return plain[m] / adjusted[m];
  }
  return null;
}

/** Unadjusted level: published up to `last`, projected after it. */
export function level(adjusted, plain, last, pace, month) {
  if (month <= last) return plain[month] ?? null;
  const f = factor(adjusted, plain, month);
  return f === null ? null : adjusted[last] * (1 + pace) ** monthsBetween(last, month) * f;
}

/** 12-month rate, in percent, for each of the next `horizon` months at a constant pace. */
export function scenario(adjusted, plain, last, pace, horizon) {
  const out = [];
  for (let h = 1; h <= horizon; h++) {
    const month = shift(last, h);
    const now = level(adjusted, plain, last, pace, month);
    const then = level(adjusted, plain, last, pace, shift(month, -12));
    out.push([month, now === null || then === null ? null : (now / then - 1) * 100]);
  }
  return out;
}

/** Constant monthly pace (fraction) that puts the 12-month rate at `goal` in `target`. */
export function required(adjusted, plain, last, target, goal) {
  const h = monthsBetween(last, target);
  if (h <= 0) return null;
  if (h >= 12) return monthly(goal);
  const base = plain[shift(target, -12)];
  const f = factor(adjusted, plain, target);
  if (!base || f === null) return null;
  return (((1 + goal / 100) * base) / (adjusted[last] * f)) ** (1 / h) - 1;
}
