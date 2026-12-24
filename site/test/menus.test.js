// The pages of "Menus by topic": consumer spending, breadth of production and hiring, and the series they add
// to Build a chart, against the pipeline's files (AGENTS.md rule 9).
import assert from "node:assert/strict";
import test from "node:test";

import { catalog, files } from "../src/lib/builder-data.js";
import { points as drawn } from "../src/lib/builder-view.js";
import { readJson } from "../src/lib/data.js";
import { around } from "../src/lib/format.js";
import * as view from "../src/lib/labor-view.js";
import * as moved from "../src/lib/moved.js";
import { MOVED } from "../src/lib/moved-settings.js";
import { VIEWS } from "../src/lib/page-views.js";
import * as parts from "../src/lib/parts-view.js";
import * as spending from "../src/lib/spending-data.js";
import { movedComponents } from "../src/lib/tables.js";
import { TOPICS } from "../src/lib/topics.js";

const known = new Map(catalog().map((e) => [e.id, e]));
const raw = readJson("activity/spending_moved.json");
const near = (a, b, t, label) => assert.ok(Math.abs(a - b) <= t, `${label}: ${a} and ${b}`);
const line = (id, rate) =>
  new Map(drawn(known.get(id), files()[id], rate, "m").map((p) => [p.month, p.value]));

test("consumer spending: every month adds up to BEA's m/m with the stated gap, as the file has it", () => {
  const base = spending.movedFile().measures.spending;
  assert.deepEqual(moved.fromHistory(spending.movedHistory(), "spending", raw.as_of, base), base);
  for (const [m, x] of Object.entries(raw.months)) {
    const got = moved.fromHistory(spending.movedHistory(), "spending", m, base);
    near(got.components.reduce((a, c) => a + c.now, 0) + got.other.now, got.total.now, 1e-6, m);
    for (const all of [true, false])
      near(
        moved.componentRows(got, all).reduce((a, c) => a + c.now, 0),
        got.total.now,
        1e-6,
        m,
      );
    got.components.forEach((c, i) =>
      assert.deepEqual(
        [c.now, c.real, c.price],
        [x.components[i][1], x.components[i][8], x.components[i][9]],
      ),
    );
    assert.ok(Math.abs(got.other.now) <= raw.largest_gap.value);
  }
  assert.match(
    MOVED.activity.gap(base, raw.largest_gap, (m) => m),
    /^In 2\d{3}-\d\d, the categories sum to .*%, compared with .*% published by BEA, a difference of .* pp\. The largest difference since 20\d\d-\d\d is 0\.0\d\d pp\.$/,
  );
});

test("consumer spending: a row gives its own m/m in real spending and in prices, and so does the file", () => {
  const m = spending.movedFile().measures.spending;
  const text = moved.readout(m.components[0], MOVED.activity);
  assert.match(
    text,
    /over the previous 12 months\. Monthly change in the category: real spending −?\d+\.\d\d%, prices −?\d+\.\d\d%\.$/,
  );
  const table = movedComponents(m, true);
  assert.deepEqual(table.columns.slice(-2), ["Real spending, m/m, %", "Prices, m/m, %"]);
  assert.ok(table.rows.every((r) => r.length === table.columns.length));
  assert.deepEqual(table.rows[0].slice(-2), [
    m.components.find((c) => c.full_name === table.rows[0][0]).real,
    m.components.find((c) => c.full_name === table.rows[0][0]).price,
  ]);
  // the same categories as What moved, headline PCE
  assert.deepEqual(
    m.components.map((c) => c.full_name).sort(),
    readJson("contributions.json")
      .measures.pce_headline.components.map((c) => c.full_name)
      .sort(),
  );
});

test("Build a chart: real spending by category, the breadth of production and the headline parts are the pipeline's", () => {
  const history = spending.spendingHistory();
  const ids = spending.movedIds().spending;
  for (const c of spending.movedFile().measures.spending.components)
    assert.ok(known.has(ids[c.full_name]), c.full_name);
  for (const r of history.rows) {
    for (const [rate, k] of [
      ["mm", "d1"],
      ["3m", "d3"],
      ["6m", "d6"],
      ["yy", "d12"],
    ]) {
      const got = line(spending.chartId(r), rate);
      history.months.forEach((m, i) =>
        spending.isMeasure(r)
          ? near(got.get(m) ?? 0, r[k][i] ?? 0, 0.051, `${r.name} ${m}`)
          : assert.equal(got.get(m) ?? null, r[k][i], `${r.name} ${m}`),
      );
    }
  }
  const breadth = spending.productionBreadth();
  for (const r of breadth.rows) {
    const got = line(r.id, "val");
    breadth.months.forEach((m, i) => assert.equal(got.get(m), r.values[i]));
    assert.match(known.get(r.id).origin, /Federal Reserve Board/);
  }
  const file = readJson("core_parts.json");
  for (const index of ["pce", "cpi"])
    for (const rate of ["yy", "3m"]) {
      const s = { split: "headline", index, rate };
      const lines = parts.builder(s).map(([id, k]) => line(id, k));
      for (const r of parts.rows(file, s))
        r.values.forEach((v, i) =>
          assert.equal(lines[i].get(r.month) ?? null, v, `${index} ${rate} ${r.month}`),
        );
    }
});

test("a diffusion index is drawn around its values, not from zero", () => {
  for (const values of [
    [29.5, 66, 50],
    [4, 88, 50],
    [51, 58, 50],
  ]) {
    const [low, high] = around(values);
    assert.ok(
      low < Math.min(...values) && low > Math.min(...values) - 8 && high === Math.max(...values),
      String(values),
    );
  }
});

test("the breadth pages: every view has its series, at 50, and the pages with two views open on contributions", () => {
  for (const [page, count] of [
    ["hiring", 8],
    ["production", 3],
  ]) {
    const views = view.everyView(page);
    assert.equal(views.length, count);
    for (const s of views) {
      const c = view.chart(page, s);
      assert.equal(c.at.value, 50);
      assert.equal(c.scale, "diffusion"); // one scale rule for both
      for (const [id, rate] of view.seriesOf(c)) assert.equal(known.get(id)?.rates[rate], null, id);
    }
  }
  for (const [page, x] of Object.entries(VIEWS)) {
    assert.equal(Object.keys(x.options)[0], x.fallback);
    assert.ok(TOPICS.some((t) => t.id === page && x.name.startsWith(t.prefix)));
  }
});
