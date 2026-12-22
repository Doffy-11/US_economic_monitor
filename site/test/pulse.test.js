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
    facts(data([0.2, 3.4, 3, 3.1], [0.3, 3.6, 3, 3.3])),
    "Core CPI, November 2026: change from the previous month, seasonally adjusted, not annualized (m/m) 0.2%; 3-month change, annualized (3m ann.) 3.4%; " +
      "6-month change, annualized (6m ann.) 3.0%; 12-month change (y/y) 3.1%. Core PCE, October 2026: m/m 0.3%; 3m ann. 3.6%; 6m ann. 3.0%; y/y 3.3%.",
  );
  assert.match(facts(data([1, 1, 1, null], [1, 1, 1, 1])), /\(y\/y\) not available\. Core PCE/);
  assert.equal(missing(data([1, 1, 1, 1], [1, 1, 1, 1]).cpi_core, 12), "Oct 2026");
});

test("a note shows only for the latest release", () => {
  const notes = [{ id: "pulse", data: { date: new Date("2026-12-10") } }];
  assert.equal(current(notes, "pulse", "2026-12-10"), notes[0]);
  assert.equal(current(notes, "pulse", "2026-12-23"), undefined);
  assert.equal(current(notes, "moved", "2026-12-10"), undefined);
  assert.equal(current(notes, "pulse", null), null ?? undefined);
});


test("quarters and the table of rates left empty", async () => {
  const { gapRows, quarterEnd, quarterName } = await import("../src/lib/pulse.js");
  assert.equal(quarterEnd("2026Q3"), "2026-09");
  assert.equal(quarterName("2026Q1"), "Q1 2026");
  const paths = [{ name: "Core CPI",
    rows: [["2025-09", 1, 1], ["2025-10", null, null], ["2026-01", null, 1], ["2026-10", 1, null]].map(([month, short, year]) => ({ month, short, year })),
    quarters: [{ quarter: "2025Q3", month: "2025-09", qq: 1, yy: 1 }, { quarter: "2026Q1", month: "2026-03", qq: null, yy: 2 }] }];
  assert.deepEqual(gapRows(paths, "2021-01", "2026-11"), [["Core CPI", "Oct 2025", "3m ann., y/y"], ["Core CPI", "Jan 2026", "3m ann."], ["Core CPI", "Oct 2026", "y/y"]]);
  assert.deepEqual(gapRows(paths, "2025-11", "2026-06"), [["Core CPI", "Jan 2026", "3m ann."]]);
  assert.deepEqual(gapRows(paths, "2021-01", "2026-11", "q"), [["Core CPI", "Q1 2026", "q/q ann."]]);
  assert.deepEqual(gapRows(paths, "2019-01", "2024-12"), []);
});

test("inflation rates: the latest reading follows the settings, in plain sentences", async () => {
  const view = await import("../src/lib/rates-view.js");
  const { span } = await import("../src/lib/ranges.js");
  const { readJson } = await import("../src/lib/data.js");
  const file = readJson("rates.json");
  const all = readings(file);
  const s = { index: "cpi", measure: "core", freq: "m", rate: "3m" };
  const cpi = file.series.find((x) => x.id === "cpi_core");
  const [, mm, r3, r6, r12] = cpi.months.find(([m]) => m === cpi.as_of);
  const text = view.reading(all, s, span("5y", "2008-01", cpi.as_of)).join(" ");
  assert.equal(text, `In November 2026, core CPI rose ${rate(mm)}% from October, seasonally adjusted (m/m: the change from one month to the next, not annualized). ` +
    `Over the past three months, it rose at a ${rate(r3)}% annual pace (3m ann.). Over the past six months, it rose at a ${rate(r6)}% annual pace (6m ann.). ` +
    `Over the past year, it rose ${rate(r12)}% (y/y: the change from the same month a year earlier).`);
  // a period ending earlier reads its own last month; a month with a gap says so
  assert.match(view.reading(all, s, span("2019-01_2025-11", "2008-01", cpi.as_of)).join(" "), /^There is no m\/m for Nov 2025, because a month it needs was never published\./);
  assert.match(view.reading(all, { ...s, measure: "headline", index: "pce" }, span("2019-01_2024-06", "2008-01", "2026-10")).join(" "), /^In June 2024, headline PCE (rose|fell|was unchanged)/);
  const q = view.reading(all, { ...s, freq: "q" }, span("5y", "2008-01", cpi.as_of)).join(" ");
  assert.match(q, /^In the third quarter of 2026, the average level of core CPI rose at a \d\.\d% annual pace from the second quarter of 2026 \(q\/q ann\.: .*\)\. Compared with the same quarter a year earlier, it rose \d\.\d% \(y\/y\)\.$/);
  assert.doesNotMatch(text + q, /faster|slower|strong|weak|cool|hot|elevated|high|low|likely|expect/i);
});

test("inflation rates: the view CSV holds exactly the series, rates and months shown", async () => {
  const view = await import("../src/lib/rates-view.js");
  const { span } = await import("../src/lib/ranges.js");
  const { readJson } = await import("../src/lib/data.js");
  const file = readJson("rates.json");
  const all = readings(file);
  const pce = file.series.find((x) => x.id === "pce_headline");
  const sp = span("2022-01_2023-12", "2008-01", pce.as_of);
  const t = view.table(all, { index: "pce", measure: "headline", freq: "m", rate: "6m" }, sp);
  assert.deepEqual(t.columns, ["month", "pce_headline 6m ann.", "pce_headline y/y"]);
  assert.equal(t.rows.length, 24);
  const source = Object.fromEntries(pce.months.map(([m, , , r6, r12]) => [m, [r6, r12]]));
  for (const r of t.rows) assert.deepEqual(r.slice(1), source[r[0]]);
  const mm = view.table(all, { index: "pce", measure: "headline", freq: "m", rate: "mm" }, sp);
  assert.deepEqual(mm.columns, ["month", "pce_headline m/m"]);
  const q = view.table(all, { index: "cpi", measure: "core", freq: "q", rate: "3m" }, span("2025-01_latest", "2008-01", "2026-11"));
  assert.deepEqual(q.rows.find((r) => r[0] === "2025Q4"), ["2025Q4", null, null]);
});
