import assert from "node:assert/strict";
import test from "node:test";

import { day, month, points, rate, shift } from "../src/lib/format.js";
import { facts, missing, readings } from "../src/lib/pulse.js";
import { current } from "../src/lib/reads.js";

const data = (cpi, pce) =>
  readings({
    series: [
      { id: "cpi_core", name: "Core CPI", as_of: "2026-11", average: 2, months: [["2026-10", 1, 1, 1, null], ["2026-11", ...cpi]] },
      { id: "pce_core", name: "Core PCE", as_of: "2026-10", average: 2, months: [["2026-10", ...pce]] },
    ],
  });

test("formats", () => {
  assert.equal(rate(-0.991), "−1.0");
  assert.equal(rate(-0.04), "0.0");
  assert.equal(rate(null), "–");
  assert.equal(points(0.0449, true), "+0.04");
  assert.equal(points(-0.004, true), "0.00");
  assert.equal(month("2026-11"), "Nov 2026");
  assert.equal(day("2026-12-05"), "5 Dec 2026");
  assert.equal(shift("2026-01", -1), "2025-12");
});

test("the facts line holds numbers only", () => {
  assert.equal(
    facts(data([2.4, 3.4, 3, 3.1], [3.6, 3.6, 3, 3.3])),
    "Core CPI, November 2026: 1-month 2.4%, 3-month 3.4%, 6-month 3.0%, 12-month 3.1%. Core PCE, October 2026: 1-month 3.6%, 3-month 3.6%, 6-month 3.0%, 12-month 3.3% (annualized).",
  );
  assert.match(facts(data([1, 1, 1, null], [1, 1, 1, 1])), /12-month not available\. Core PCE/);
  assert.equal(missing(data([1, 1, 1, 1], [1, 1, 1, 1]).cpi_core, 12), "Oct 2026");
});

test("a note shows only for the latest release", () => {
  const notes = [{ id: "pulse", data: { date: new Date("2026-12-10") } }];
  assert.equal(current(notes, "pulse", "2026-12-10"), notes[0]);
  assert.equal(current(notes, "pulse", "2026-12-23"), undefined);
  assert.equal(current(notes, "moved", "2026-12-10"), undefined);
  assert.equal(current(notes, "pulse", null), null ?? undefined);
});

test("the Figure 2 gap note names only months inside the period shown", async () => {
  const { gapNote } = await import("../src/lib/pulse.js");
  const item = { months: [["2025-09", 1, 1], ["2025-10", null, null], ["2026-01", null, 1], ["2026-10", 1, null]].map(([month, a, b]) => ({ month, 3: a, 12: b })) };
  assert.equal(gapNote(item, "2021-01", "2026-11"), "Core CPI has no three-month rate for Oct 2025 and Jan 2026, and no 12-month rate for Oct 2025 and Oct 2026, because a month it needs was never published.");
  assert.equal(gapNote(item, "2025-11", "2026-11"), "Core CPI has no three-month rate for Jan 2026, and no 12-month rate for Oct 2026, because a month it needs was never published.");
  assert.equal(gapNote(item, "2019-01", "2024-12"), "");
});
