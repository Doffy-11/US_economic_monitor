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

test("path facts and the window note", () => {
  const file = readJson("path.json");
  assert.match(path.facts(file), /^Core CPI, November 2026: 12-month rate 2\.9%; average monthly change over the latest 3 months 0\.29%; monthly pace for a 12-month rate of 2% by June 2027 0\.09%, December 2027 0\.17% and June 2028 0\.17%\./);
  assert.match(path.windowNote(file), /by Dec 2027 and Jun 2028 the 12-month window holds only scenario months/);
  assert.equal(file.label, "Arithmetic scenarios, not forecasts");
});

test("no verdicts in the new sections", () => {
  const b = readJson("breadth.json");
  const p = readJson("path.json");
  const text = [breadth.facts(b), ...Object.values(breadth.TITLES), ...Object.values(b.measures).map((m) => breadth.counts(m, "above")),
    path.facts(p), ...Object.values(path.TITLES), path.windowNote(p), path.adjusted(p)].join(" ");
  assert.doesNotMatch(text, /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|likely|expect|will|forecast(?!s\b)/i);
});
