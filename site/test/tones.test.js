// By month colors by a series' own history (Labor market and Real activity), and Inflation's steps.
import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { colorer, historyCuts, historyTone } from "../src/lib/tones.js";
import { shift } from "../src/lib/format.js";

const RULE = { since: "2000-01", years: 10 };
const run = (from, n) => Array.from({ length: n }, (_, i) => shift(from, i));

test("top tenth and next 15 percent, bottom tenth and next 15 percent, the middle half without a color", () => {
  const months = run("2000-01", 201);
  const values = months.map((_, i) => i / 2); // 0 to 100
  const cuts = historyCuts(months, values, RULE);
  assert.deepEqual(cuts, [10, 25, 75, 90]);
  assert.deepEqual(
    [95, 90, 80, 75, 50, 25, 20, 10, 0, null].map((v) => historyTone(v, cuts)),
    ["above2", "above2", "above", "above", "", "falling", "falling", "falling2", "falling2", ""],
  );
});

test("months before 2000 do not count, missing months are skipped, and a short history has no color", () => {
  const months = run("1990-01", 320);
  const cuts = historyCuts(
    months,
    months.map((m, i) => (m < "2000-01" ? 1e6 : i % 7 ? 5 : null)),
    RULE,
  );
  assert.deepEqual(cuts, [5, 5, 5, 5]);
  assert.equal(historyCuts(run("2018-01", 119), Array(119).fill(1), RULE), null);
  assert.ok(historyCuts(run("2018-01", 120), Array(120).fill(1), RULE));
  assert.equal(historyTone(5, null), "");
});

test("Inflation keeps its colors: steps above 2%, 3% and 5% and below zero, for rates only", () => {
  const color = colorer(COMPARE.inflation, readJson("pce_alternatives.json"), null, "yy");
  assert.deepEqual(
    [6, 4, 2.5, 2, 1, -1].map((v) => color({ unit: "rate" }, v)),
    ["above3", "above2", "above", "", "", "falling"],
  );
  assert.equal(color({ unit: "share" }, 60), "");
});
