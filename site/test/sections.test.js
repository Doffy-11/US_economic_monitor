import assert from "node:assert/strict";
import test from "node:test";

import * as breadth from "../src/lib/breadth.js";
import { readJson } from "../src/lib/data.js";
import * as path from "../src/lib/path.js";

test("breadth facts and counts", () => {
  const file = readJson("breadth.json");
  assert.equal(Object.keys(file.measures).length, 4);
  assert.match(breadth.facts(file), /^Core CPI, November 2026, spending by 12-month rate: \d+% below 0, .*of categories\. Core PCE/);
  for (const m of Object.values(file.measures)) {
    assert.match(breadth.counts(m, "buckets"), new RegExp(`^${breadth.name(m)}: ${m.listed} categories; ${m.with_year} used in`));
    for (const r of breadth.rows(m)) if (r.shares[0] !== null) assert.ok(Math.abs(r.shares.reduce((a, b) => a + b) - 100) < 0.01);
  }
  assert.match(breadth.largest(file), /^Largest categories: owners' equivalent rent of residences, \d+% of core CPI/);
});

test("path facts and the negative-pace note", () => {
  const file = readJson("path.json");
  assert.match(path.facts(file), /^Core CPI, November 2026: 12-month rate 2\.9%; average monthly change over the latest 3 months 0\.29%; monthly pace for a 12-month rate of 2% 3 months ahead −0\.05%, 6 months ahead 0\.10% and 9 months ahead 0\.12%\./);
  assert.equal(path.negativeNote(file), "A negative pace means prices would have to fall every month until the target month.");
  assert.equal(path.negativeNote({ measures: { x: { required: [["2027-02", 3, 0.1, 1.2]] } } }), "");
  assert.equal(file.label, "Arithmetic scenarios, not forecasts");
});

test("no verdicts in the new sections", () => {
  const b = readJson("breadth.json");
  const p = readJson("path.json");
  const text = [breadth.facts(b), ...Object.values(breadth.TITLES), ...Object.values(b.measures).map((m) => breadth.counts(m, "above")),
    path.facts(p), ...Object.values(path.TITLES), path.negativeNote(p), path.historyGaps(p)].join(" ");
  assert.doesNotMatch(text, /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|likely|expect|will|forecast(?!s\b)/i);
});
