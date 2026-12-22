import assert from "node:assert/strict";
import test from "node:test";

import * as breadth from "../src/lib/breadth.js";
import { readJson } from "../src/lib/data.js";
import * as path from "../src/lib/path.js";

test("breadth facts and counts", () => {
  const file = readJson("breadth.json");
  assert.equal(Object.keys(file.measures).length, 4);
  assert.match(breadth.facts(file), /^Core CPI, November 2026, share of core spending with 12-month change \(y\/y\) above 3%, \d+%; above 5%, \d+%; above 7%, \d+%\. Core PCE, October 2026, share of core spending with y\/y above/);
  assert.equal(breadth.titles(file.thresholds).above, "Share of core spending with y/y inflation above 3%, 5% and 7%");
  for (const m of Object.values(file.measures)) {
    assert.match(breadth.counts(m, "buckets"), new RegExp(`^${breadth.name(m)}: ${m.listed} categories; ${m.with_year} used in`));
    for (const r of breadth.rows(m, file.thresholds)) {
      if (r.shares[0] === null) continue;
      assert.ok(r.shares.every((v, i) => v >= 0 && v <= 100 && (i === 0 || v <= r.shares[i - 1])));
    }
  }
  for (const id of ["cpi_core", "pce_core"]) {
    const family = id.startsWith("cpi") ? "CPI" : "PCE";
    assert.match(breadth.largest(file.measures[id], file.measures[id].components[0]), new RegExp(`^Largest category: .*, \\d+% of core ${family} spending covered\\.$`));
  }
  assert.match(breadth.rentNote(file), /^Owners’ equivalent rent, split here into its four published regions, is \d+% of core CPI spending covered\.$/);
  const m = { moves: [["2024-11", "2024-10", 5, -12.3, "Owners' equivalent rent: South"], ["2025-11", "2025-09", 3, -23.5, null]] };
  assert.deepEqual(breadth.moveRows(m, "2021-01"), [
    ["Nov 2024", "5%", "Owners' equivalent rent: South", "−12"],
    ["Nov 2025 (from Sep 2025)", "3%", "Several categories", "−24"],
  ]);
  assert.deepEqual(breadth.moveRows(m, "2021-01", "2025-06").length, 1);
  assert.deepEqual(breadth.moveRows(m, "2026-01"), []);
  assert.equal(breadth.titles(file.thresholds, 4.5).above, "Share of core spending with y/y inflation above 3%, 5%, 7% and 4.5%");
  const cov = breadth.coverageRows({ ...file.measures.cpi_core, top: file.measures.cpi_core.components[0] }, file.thresholds, "2021-01");
  assert.equal(cov[0][0], "Categories");
  assert.ok(cov.some(([what, detail]) => what === "Months with no y/y share" && detail.includes("Oct 2025")));
  assert.ok(cov.some(([what]) => what === "Largest category"));
  assert.ok(!breadth.coverageRows({ ...file.measures.cpi_core, top: null }, file.thresholds, "2019-01", "2024-12").some(([what]) => what.startsWith("Months")));
});

test("path facts and the negative-pace note", () => {
  const file = readJson("path.json");
  assert.match(path.facts(file), /^Core CPI, November 2026: 12-month change \(y\/y\) 2\.9%; average change from the previous month, seasonally adjusted, not annualized \(m\/m\) over the latest 3 months 0\.29%; constant m\/m pace for a y\/y of 2% 3 months ahead −0\.05%, 6 months ahead 0\.10% and 9 months ahead 0\.12%\. Core PCE, October 2026: y\/y /);
  assert.equal(path.negativeNote(file), "A negative pace means prices would have to fall every month until the target month.");
  assert.equal(path.negativeNote({ measures: { x: { required: [["2027-02", 3, 0.1, 1.2]] } } }), "");
  assert.equal(file.label, "Arithmetic scenarios, not forecasts");
});

test("no verdicts in the new sections", () => {
  const b = readJson("breadth.json");
  const p = readJson("path.json");
  const text = [breadth.facts(b), ...Object.values(breadth.titles(b.thresholds)), ...Object.values(b.measures).map((m) => breadth.counts(m, "faster")), breadth.rentNote(b),
    path.facts(p), path.TITLES.leaving, path.TITLES.path, path.TITLES.needed(p), path.negativeNote(p), ...path.historyGaps(p).flat()].join(" ");
  assert.doesNotMatch(text, /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|likely|expect|will|forecast(?!s\b)/i);
});

test("custom breadth thresholds: the fixed ones agree with the published lines", () => {
  const file = readJson("breadth.json");
  const custom = readJson("breadth_custom.json");
  assert.deepEqual([custom.thresholds[0], custom.thresholds.at(-1), custom.thresholds.length], [file.custom_range[0], file.custom_range[1], 19]);
  for (const [key, m] of Object.entries(file.measures)) {
    file.thresholds.forEach((t, i) => {
      const line = breadth.customShares(custom, key, t);
      for (const [month, ...values] of m.months) assert.equal(line[month], values[i], `${key} ${month} above ${t}`);
    });
    for (const shares of Object.values(custom.measures[key])) {
      if (shares) assert.ok(shares.every((v, i) => v >= 0 && v <= 100 && (i === 0 || v <= shares[i - 1])));
    }
  }
  assert.equal(breadth.customShares(custom, "pce_core", 2.75), null);
});

test("how widespread: the latest reading follows the view, in plain sentences", () => {
  const file = readJson("breadth.json");
  const m = file.measures.pce_core;
  const [, s3, s5, s7, above, count] = m.months.find(([k]) => k === m.as_of);
  const p = (v) => `${Math.round(v)}%`;
  assert.equal(breadth.viewReading(m, file.thresholds, "above", "2021-01", "9999-12").join(" "),
    `In October 2026, ${p(s3)} of core PCE spending was on categories whose prices rose more than 3% over the past year (y/y: the change from the same month a year earlier). ${p(s5)} was above 5% and ${p(s7)} was above 7%.`);
  assert.match(breadth.viewReading(m, file.thresholds, "faster", "2021-01", "9999-12").join(" "), new RegExp(`^In October 2026, ${p(above)} of core PCE spending .* the share was ${p(count)}\\.$`));
  assert.match(breadth.viewReading(m, file.thresholds, "above", "2021-01", "9999-12", { threshold: 4.5, values: { [m.as_of]: 20.9 } }).join(" "), /At your threshold, 21% was above 4\.5%\.$/);
  assert.match(breadth.viewTitle(m, "above", file.thresholds, 4.5), /^Core PCE: share of core spending with y\/y inflation above 3%, 5%, 7% and 4\.5%$/);
});

test("path to 2%: the latest reading in plain sentences, for the reader's target and pace", () => {
  const file = readJson("path.json");
  const m = file.measures.pce_core;
  const text = path.reading(m, "pce_core", 2, m.required, { pace: 0.25, month: "2027-10", value: 3.123 }).join(" ");
  assert.match(text, /^In October 2026, core PCE rose 3\.3% over the past year \(y\/y: .*\)\. Over the past three months, it rose an average of 0\.30% a month \(m\/m: .*\)\. For y\/y to reach 2%, m\/m would have to average −0\.12% to get there in 3 months, by Jan 2027, 0\.08% to get there in 6 months, by Apr 2027 and 0\.12% to get there in 9 months, by Jul 2027, every month from now\. If m\/m stayed at your pace of 0\.25% every month, y\/y would be 3\.1% in Oct 2027\.$/);
  assert.doesNotMatch(text, /will|expect|likely|forecast(?!s)/i);
});
