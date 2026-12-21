import assert from "node:assert/strict";
import test from "node:test";

import { toCsv } from "../src/lib/csv.js";
import { readJson } from "../src/lib/data.js";
import { readings } from "../src/lib/pulse.js";
import { start } from "../src/lib/ranges.js";
import * as tables from "../src/lib/tables.js";

test("CSV cells: quoting, missing values and true numbers", () => {
  const text = toCsv({ columns: ["a", "b"], rows: [["x, y", 1.25], ['say "hi"', null], ["n", NaN]] });
  assert.equal(text, 'a,b\n"x, y",1.25\n"say ""hi""",\nn,\n');
});

test("Pulse rates: exactly the months in the range, values as published by the pipeline", () => {
  const file = readJson("rates.json");
  const data = readings(file);
  const paths = ["cpi_core", "pce_core"].map((id) => ({ id, rows: data[id].months.map((m) => ({ month: m.month, short: m[3], year: m[12] })) }));
  const last = "2026-11";
  for (const range of ["1y", "5y", "all"]) {
    const t = tables.pulseRates(paths, start(range, last), range);
    assert.ok(t.rows.every((r) => r[0] >= start(range, last)));
    assert.equal(t.columns.length, t.rows[0].length);
    const source = Object.fromEntries(file.series.find((s) => s.id === "cpi_core").months.map(([m, , r3, , r12]) => [m, [r3, r12]]));
    for (const r of t.rows) if (source[r[0]]) assert.deepEqual([r[1], r[2]], source[r[0]]);
  }
  assert.equal(tables.pulseRates(paths, start("1y", last), "1y").name, "pulse-core-rates-1y");
});

test("What moved: the rows shown, with the pipeline's numbers", () => {
  const { measures } = readJson("contributions.json");
  for (const m of Object.values(measures)) {
    const g = tables.movedGroups(m);
    assert.equal(g.rows.length, 1 + m.groups.length);
    assert.equal(g.rows[0][2], m.total.now);
    for (const all of [false, true]) {
      const c = tables.movedComponents(m, all);
      assert.equal(c.rows.length, all ? m.components.length + 1 : 13);
      const sum = c.rows.reduce((s, r) => s + r[2], 0);
      assert.ok(Math.abs(sum - m.total.now) < 1e-3);
    }
  }
});

test("Breadth: shares by month equal the pipeline's, for the range shown", () => {
  const file = readJson("breadth.json");
  for (const m of Object.values(file.measures)) {
    const from = start("5y", m.as_of);
    const t = tables.breadthAbove(m, file.thresholds, from, "5y");
    const source = Object.fromEntries(m.months.map(([month, ...v]) => [month, v]));
    assert.ok(t.rows.length > 50 && t.rows.every((r) => r[0] >= from));
    for (const r of t.rows) assert.deepEqual(r.slice(1), source[r[0]].slice(0, file.thresholds.length));
    const f = tables.breadthFaster(m, file.thresholds, from, "5y");
    for (const r of f.rows) assert.deepEqual(r.slice(1), source[r[0]].slice(file.thresholds.length));
  }
});

test("Path and gauges: tables carry the pipeline's numbers", () => {
  const path = readJson("path.json");
  const s = tables.pathScenarios(path.measures);
  assert.equal(s.rows.filter((r) => r[2] === "published").length, Object.values(path.measures).reduce((n, m) => n + m.history.length, 0));
  assert.deepEqual(tables.pathNeeded(path.measures).rows[0].slice(3), path.measures.cpi_core.required[0].slice(2));
  assert.equal(tables.pathLeaving(path.measures).rows.length, 24);
  const g = readJson("gauges.json");
  const ids = ["cpi_median", "pce_median"];
  const t = tables.gauges(g.series, ids, "2024-01", "custom", "trimmed");
  const last = g.series.cpi_median.months.at(-1);
  assert.deepEqual(t.rows.find((r) => r[0] === last[0]).slice(1, 3), [last[1], last[2]]);
  assert.ok(t.rows.every((r) => r[0] >= "2024-01"));
});
