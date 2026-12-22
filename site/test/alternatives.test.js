import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as alt from "../src/lib/alternatives-view.js";

const data = readJson("pce_alternatives.json");
const customData = readJson("pce_custom.json");
const row = (id) => alt.rows(data).find((r) => r.id === id);
const r4 = (v) => Number(v.toFixed(4));

// Make your own must give the pipeline's numbers (AGENTS.md rule 9).
for (const [name, outs, id] of [
  ["nothing left out is published PCE", [], "pce"],
  ["food and energy out is published core PCE", ["73", "371"], "core"],
  ["core excluding housing", ["73", "371", "153"], "core_ex_housing"],
  ["core excluding health care", ["73", "371", "172"], "core_ex_health"],
  ["core excluding housing and health care", ["73", "371", "153", "172"], "core_ex_both"],
  ["food out is published PCE excluding food", ["73"], "ex_food"],
  ["energy out is published PCE excluding energy", ["371"], "ex_energy"],
]) {
  test(`make your own: ${name}`, () => {
    const mine = alt.custom(customData, new Set(outs));
    const pipe = row(id);
    for (const key of ["yy", "6m", "3m"]) assert.equal(r4(mine.rate[key]), pipe.rate[key], `${id} ${key}`);
    assert.equal(r4(mine.normal), pipe.normal, `${id} normal`);
  });
}

test("the starting point follows food and energy", () => {
  assert.deepEqual(alt.baseFor(customData, new Set()), { base: "1", rest: [] });
  assert.deepEqual(alt.baseFor(customData, new Set(["73", "153"])), { base: "372", rest: ["153"] });
  assert.deepEqual(alt.baseFor(customData, new Set(["371", "73", "172"])), { base: "374", rest: ["172"] });
});

test("a Less: line enters with a negative share", () => {
  assert.equal(customData.signs["149"], -1);
  assert.equal(customData.signs["338"], -1);
  const out = alt.custom(customData, new Set(["149"]));
  assert.ok(Number.isFinite(out.rate.yy));
});

test("eighteen measures in four groups, one scale for the strips, a factual reading", () => {
  assert.equal(alt.rows(data).length, 18);
  assert.deepEqual(data.groups.map((g) => g.label), ["Published by BEA", "Parts", "Leave more out", "The middle"]);
  const [lo, hi] = alt.stripDomain(data);
  assert.equal(alt.scaleLabel([-2, 10]), "On one scale, −2 to 10%");
  for (const r of alt.rows(data)) for (const v of [r.rate.yy, r.rate["6m"], r.rate["3m"], r.normal]) if (v !== null) assert.ok(v >= lo && v <= hi);
  const text = alt.reading(data, { rate: "yy" }).join(" ");
  assert.match(text, /^In October 2026, core PCE prices rose 3\.3% \(y\/y\)\. Across the 18 measures on this page, the y\/y rate ran from /);
  assert.doesNotMatch(text, /\b(strong|weak|hot|cool|worr\w*|good|bad|better|worse)\b/i);
});
