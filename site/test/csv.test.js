import assert from "node:assert/strict";
import test from "node:test";

import { toCsv } from "../src/lib/csv.js";
import { readJson } from "../src/lib/data.js";
import { span } from "../src/lib/ranges.js";
import * as tables from "../src/lib/tables.js";

test("CSV cells: quoting, missing values and true numbers", () => {
  const text = toCsv({
    columns: ["a", "b"],
    rows: [
      ["x, y", 1.25],
      ['say "hi"', null],
      ["n", NaN],
    ],
  });
  assert.equal(text, 'a,b\n"x, y",1.25\n"say ""hi""",\nn,\n');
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
    assert.deepEqual(
      [narrow.rows[0][0], narrow.rows.at(-1)[0], narrow.rows.length],
      ["2021-01", "2022-12", 24],
    );
    for (const r of f.rows)
      assert.deepEqual(r.slice(1), source[r[0]].slice(file.thresholds.length, file.thresholds.length + 2));
  }
});

test("Path: tables carry the pipeline's numbers", async () => {
  const path = readJson("path.json");
  const s = tables.pathScenarios(path.measures);
  assert.equal(
    s.rows.filter((r) => r[2] === "published").length,
    Object.values(path.measures).reduce((n, m) => n + m.history.length, 0),
  );
  assert.deepEqual(
    tables.pathNeeded(path.measures).rows[0].slice(3),
    path.measures.cpi_core.required[0].slice(2),
  );
});
