import assert from "node:assert/strict";
import test from "node:test";

import { day, month, rate, shift } from "../src/lib/format.js";
import { historyTitle, lead, missingYearRates, paceTitle, readings } from "../src/lib/pulse.js";

const series = (id, name, asOf, rows) => ({ id, name, as_of: asOf, months: rows });
function build(cpi, pce, pceRows = []) {
  return readings({
    series: [
      series("cpi_core", "Core CPI", "2026-11", [["2026-10", 1, 1, 1, null], ["2026-11", ...cpi]]),
      series("pce_core", "Core PCE", "2026-10", [...pceRows, ["2026-10", ...pce]]),
    ],
  });
}

test("formats", () => {
  assert.equal(rate(-0.991), "−1.0");
  assert.equal(rate(-0.04), "0.0");
  assert.equal(rate(null), "–");
  assert.equal(month("2026-11"), "Nov 2026");
  assert.equal(day("2026-12-05"), "5 Dec 2026");
  assert.equal(shift("2026-01", -1), "2025-12");
});

test("lead and title agree with the direction of the data", () => {
  const faster = build([3, 3.6, 2.8, 2.9], [3.6, 3.6, 3, 3.3]);
  assert.match(lead(faster), /^Core CPI rose 2\.9% in the 12 months to November 2026, and core PCE rose 3\.3% in the 12 months to October\. .*both ran faster, at an annualized 3\.6%\.$/);
  assert.match(lead(build([3, 3.5, 2.8, 2.9], [3.6, 3.6, 3, 3.3])), /rates of 3\.5% and 3\.6%\.$/);
  assert.match(paceTitle(faster), /faster/);
  assert.match(paceTitle(build([3, 2, 2, 2.9], [3, 2, 2, 3.3])), /slower/);
  const mixed = build([3, 3.6, 2, 2.9], [3, 2, 2, 3.3]);
  assert.match(lead(mixed), /core CPI ran faster.*core PCE slower/);
  assert.match(paceTitle(mixed), /above the 12-month rate for core CPI and below it for core PCE/);
});

test("differences that round away are not called a change", () => {
  const flat = build([3, 2.94, 2, 2.91], [3, 3.31, 2, 3.29]);
  assert.match(paceTitle(flat), /matches/);
  assert.match(lead(flat), /at the same pace/);
});

test("a missing rate is stated, never invented", () => {
  const text = lead(build([3, 3, 3, null], [3, 3, 3, 3.3]));
  assert.match(text, /^Core PCE rose 3\.3%.*No 12-month rate exists for core CPI in November 2026/);
  assert.doesNotMatch(text, /null|NaN|–/);
  assert.equal(missingYearRates(build([1, 1, 1, 1], [1, 1, 1, 1])), "Oct 2026");
});

test("time above two percent", () => {
  const rows = [["2026-07", 1, 1, 1, 2.5], ["2026-08", 1, 1, 1, 2.04], ["2026-09", 1, 1, 1, 2.2]];
  assert.equal(historyTitle(build([1, 1, 1, 1], [1, 1, 1, 2.3], rows)), "Core PCE inflation has been above 2% since September 2026");
  assert.equal(historyTitle(build([1, 1, 1, 1], [1, 1, 1, 1.9], rows)), "Core PCE inflation is below 2%");
});
