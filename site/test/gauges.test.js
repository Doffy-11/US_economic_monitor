import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as gauges from "../src/lib/gauges.js";
import { sorted } from "../src/lib/releases.js";

test("gauges facts line", () => {
  const file = readJson("gauges.json");
  const text = gauges.facts(file);
  assert.match(text, /^CPI, November 2026, 12-month rate \(3-month annualized\): median \d\.\d% \(\d\.\d%\), trimmed mean/);
  assert.match(text, /PCE, October 2026, 12-month rate/);
  assert.doesNotMatch(text, /null|NaN|undefined|–|building|fading|close to|usual/);
  assert.equal(Object.keys(file.series).length, 10);
});

test("release notes: newest first, dated by file name", () => {
  const notes = sorted([{ id: "release-2026-11-25" }, { id: "release-2026-12-10" }, { id: "draft" }]);
  assert.deepEqual(notes.map((n) => n.date), ["2026-12-10", "2026-11-25"]);
});
