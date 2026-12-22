import assert from "node:assert/strict";
import test from "node:test";

import { toCsv } from "../src/lib/csv.js";
import { readJson } from "../src/lib/data.js";
import { readings } from "../src/lib/pulse.js";
import { span } from "../src/lib/ranges.js";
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
  for (const range of ["1y", "5y", "all", "2019-03_2024-06"]) {
    const s = span(range, "1958-01", last);
    const t = tables.pulseRates(paths, s);
    assert.ok(t.rows.every((r) => r[0] >= s.from && r[0] <= s.to));
    assert.equal(t.rows.at(-1)[0], s.to);
    assert.equal(t.columns.length, t.rows[0].length);
    const source = Object.fromEntries(file.series.find((s) => s.id === "cpi_core").months.map(([m, , r3, , r12]) => [m, [r3, r12]]));
    assert.deepEqual(t.columns, ["month", "cpi_core 3m ann.", "cpi_core y/y", "pce_core 3m ann.", "pce_core y/y"]);
    for (const r of t.rows) if (source[r[0]]) assert.deepEqual([r[1], r[2]], source[r[0]]);
  }
  assert.equal(tables.pulseRates(paths, span("1y", "1958-01", last)).name, "pulse-core-rates-1y");
  const custom = tables.pulseRates(paths, span("2019-03_2024-06", "1958-01", last));
  assert.equal(custom.name, "pulse-core-rates-2019-03-2024-06");
  // quarterly: complete quarters inside the span, with the pipeline's q/q ann. and y/y
  const qpaths = ["cpi_core", "pce_core"].map((id) => ({ id, rows: [], quarters: data[id].quarters }));
  const q = tables.pulseRates(qpaths, span("2024-01_latest", "1958-01", last), "q");
  assert.deepEqual(q.columns, ["quarter", "cpi_core q/q ann.", "cpi_core y/y", "pce_core q/q ann.", "pce_core y/y"]);
  const qsource = Object.fromEntries(file.series.find((s) => s.id === "pce_core").quarters.map(([k, qq, yy]) => [k, [qq, yy]]));
  assert.equal(q.rows[0][0], "2024Q1");
  for (const r of q.rows) if (qsource[r[0]]) assert.deepEqual([r[3], r[4]], qsource[r[0]]);
  assert.ok(!q.rows.some((r) => r[0] === "2025Q4" && r[1] !== null));
  assert.deepEqual([custom.rows[0][0], custom.rows.length], ["2019-03", 64]);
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
    const s = span("5y", m.months[0][0], m.as_of);
    const from = s.from;
    const t = tables.breadthAbove(m, file.thresholds, s);
    const source = Object.fromEntries(m.months.map(([month, ...v]) => [month, v]));
    assert.ok(t.rows.length > 50 && t.rows.every((r) => r[0] >= from));
    for (const r of t.rows) assert.deepEqual(r.slice(1), source[r[0]].slice(0, file.thresholds.length));
    const f = tables.breadthFaster(m, file.thresholds, s);
    const narrow = tables.breadthAbove(m, file.thresholds, span("2021-01_2022-12", m.months[0][0], m.as_of));
    assert.deepEqual([narrow.rows[0][0], narrow.rows.at(-1)[0], narrow.rows.length], ["2021-01", "2022-12", 24]);
    for (const r of f.rows) assert.deepEqual(r.slice(1), source[r[0]].slice(file.thresholds.length, file.thresholds.length + 2));
  }
});

test("Path and gauges: tables carry the pipeline's numbers", async () => {
  const path = readJson("path.json");
  const s = tables.pathScenarios(path.measures);
  assert.equal(s.rows.filter((r) => r[2] === "published").length, Object.values(path.measures).reduce((n, m) => n + m.history.length, 0));
  assert.deepEqual(tables.pathNeeded(path.measures).rows[0].slice(3), path.measures.cpi_core.required[0].slice(2));
  assert.equal(tables.pathLeaving(path.measures).rows.length, 24);
  const g = readJson("gauges.json");
  const view = await import("../src/lib/underlying-view.js");
  const st = { series: "median", index: "cpi", rate: "3m" };
  const t = view.table(g, st, span("2024-01_2026-12", "2000-01", "2026-12"));
  assert.deepEqual(t.columns, ["month", "cpi_median 3m ann.", "cpi_median y/y"]);
  const last = g.series.cpi_median.months.at(-1);
  assert.deepEqual(t.rows.find((r) => r[0] === last[0]).slice(1), [last[2], last[4]]);
  assert.ok(t.rows.every((r) => r[0] >= "2024-01"));
  const mm = view.table(g, { ...st, series: "shelter", index: "pce", rate: "mm" }, span("2024-01_latest", "2000-01", g.series.pce_shelter.as_of));
  assert.deepEqual(mm.columns, ["month", "pce_shelter m/m"]);
  const reading = view.reading(g, st, span("5y", "2012-01", g.series.cpi_median.as_of)).join(" ");
  assert.match(reading, /^In November 2026, median CPI (rose|fell|was unchanged)/);
});
