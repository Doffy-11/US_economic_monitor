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
    for (const key of ["mm", "3m", "6m", "yy"]) assert.equal(r4(mine.rate[key]), pipe.rate[key], `${id} ${key}`);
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

test("eighteen measures in four groups; a column heading sorts, fastest first", () => {
  assert.equal(alt.rows(data).length, 18);
  assert.deepEqual(data.groups.map((g) => g.label), ["Published by BEA", "Parts", "Leave more out", "The middle"]);
  assert.deepEqual(Object.values(alt.RATES), ["m/m", "3m ann.", "6m ann.", "y/y"]);
  assert.deepEqual(alt.sorted(data, "groups").map((r) => r.id), alt.rows(data).map((r) => r.id));
  for (const key of Object.keys(alt.RATES)) {
    const v = alt.sorted(data, key).map((r) => r.rate[key]);
    assert.deepEqual(v, [...v].sort((a, b) => b - a), key);
  }
});

test("the CSV holds the rows in the order shown, at all four rates, with source and release", () => {
  const shown = alt.sorted(data, "3m");
  const t = alt.table(data, shown, { release: "2026-11-25" });
  assert.deepEqual(t.columns, ["group", "measure", "explanation", "m/m", "3m ann.", "6m ann.", "y/y", "month", "source", "release"]);
  assert.deepEqual(t.rows.map((r) => r[1]), shown.map((r) => r.name));
  assert.deepEqual(t.rows[0].slice(3, 7), Object.keys(alt.RATES).map((k) => shown[0].rate[k]));
  assert.equal(t.rows[0].at(-1), "2026-11-25");
});

test("the median and trimmed mean say they cover all of PCE, and the trims are the Dallas Fed's", () => {
  assert.equal(row("median").name, "Median PCE, all items");
  assert.equal(row("trimmed").name, "Trimmed-mean PCE, all items");
  for (const id of ["median", "trimmed"]) assert.match(row(id).explain, /all PCE( spending)?, food and energy included/);
  assert.deepEqual(data.middle, { components: 177, trims: [24, 31] });
});

test("no 2016–2019 normal is left in the data the pages read", () => {
  const breakdownFile = readJson("pce_breakdown.json");
  for (const f of [data, breakdownFile]) {
    assert.ok(!("normal_years" in f) && !("near" in f));
    for (const r of f.rows ?? alt.rows(f)) for (const k of ["normal", "normals", "above", "difference"]) assert.ok(!(k in r), `${r.id} ${k}`);
  }
  assert.ok(!("normal_months" in customData));
  assert.equal(data.goal, 2);
});
