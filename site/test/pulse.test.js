import assert from "node:assert/strict";
import test from "node:test";

import { day, month, points, rate, shift } from "../src/lib/format.js";
import { dotsTitle, lead, missing, pathTitle, readings } from "../src/lib/pulse.js";

const file = (cpi, pce, pceRows = [], average = 2) => ({
  wording: { momentum_points: 0.3 },
  reference_years: [2015, 2019],
  series: [
    { id: "cpi_core", name: "Core CPI", as_of: "2026-11", average, months: [["2026-10", 1, 1, 1, null], ["2026-11", ...cpi]] },
    { id: "pce_core", name: "Core PCE", as_of: "2026-10", average, months: [...pceRows, ["2026-10", ...pce]] },
  ],
});
const run = (fn, ...args) => ((f) => fn(readings(f), f))(file(...args));

test("formats", () => {
  assert.equal(rate(-0.991), "−1.0");
  assert.equal(rate(-0.04), "0.0");
  assert.equal(rate(null), "–");
  assert.equal(points(0.0449, true), "+0.04");
  assert.equal(points(-0.004, true), "0.00");
  assert.equal(points(-0.05), "−0.05");
  assert.equal(month("2026-11"), "Nov 2026");
  assert.equal(day("2026-12-05"), "5 Dec 2026");
  assert.equal(shift("2026-01", -1), "2025-12");
});

test("lead judges momentum, with the caveats the data support", () => {
  const building = run(lead, [3, 3.6, 2.8, 2.9], [3.6, 3.6, 3, 3.3]);
  assert.match(building, /^Core momentum is building\. .*faster over the past three months/);
  assert.match(building, /pickup is recent: six-month rates are still below/);
  assert.match(building, /softer for core CPI\.$/);
  const fading = run(lead, [2, 2.1, 2.9, 2.9], [2, 2.1, 3, 3.3]);
  assert.match(fading, /^Core momentum is fading\./);
  assert.doesNotMatch(fading, /recent|firmer/);
  assert.match(run(lead, [3, 3.6, 2, 2.9], [3, 2, 2, 3.3]), /building in CPI but fading in PCE/);
});

test("small differences are steady, not a trend", () => {
  assert.match(run(lead, [3, 3.1, 2, 2.9], [3, 3.1, 2, 3.3]), /^Core momentum is steady\./);
});

test("a missing rate is stated, never invented", () => {
  const text = run(lead, [3, 3, 3, null], [3, 3.6, 3, 3.3]);
  assert.match(text, /^Core PCE momentum is building\. Core CPI cannot be judged for November 2026/);
  assert.match(run(lead, [3, null, 3, 3], [3, null, 3, 3.3]), /cannot be read/);
  assert.equal(run((d) => missing(d.cpi_core, 12), [1, 1, 1, 1], [1, 1, 1, 1]), "Oct 2026");
});

test("titles", () => {
  assert.match(run(dotsTitle, [3, 3, 3, 3], [3, 3, 3, 3]), /above its 2015\u2060–\u20602019 average at every horizon/);
  assert.match(run(dotsTitle, [1, 3, 3, 3], [3, 3, 3, 3]), /3 of 4 horizons in CPI and 4 of 4 in PCE/);
  assert.match(run(dotsTitle, [2, 1, 1, 1], [1, 1, 1, 1]), /at or below/);
  const rows = [["2025-12", 1, 4, 1, 3], ...["2026-06", "2026-07", "2026-08", "2026-09"].map((m) => [m, 1, 2, 1, 3])];
  assert.match(run(pathTitle, [1, 1, 1, 1], [1, 3.6, 1, 3], rows), /Core PCE’s three-month pace is the fastest since December 2025/);
  assert.match(run(pathTitle, [1, 1, 1, 1], [1, 3.6, 1, 3], [["2026-09", 1, 3.9, 1, 3]]), /above its 12-month rate/);
});
