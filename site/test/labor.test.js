// Labor market: what the pages draw and write is the pipeline's number (AGENTS.md, rule 9).
import assert from "node:assert/strict";
import test from "node:test";

import { compareView, withGaps } from "../src/lib/alternatives-view.js";
import { catalog, files } from "../src/lib/builder-data.js";
import * as builder from "../src/lib/builder-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { shift, whole } from "../src/lib/format.js";
import { measures } from "../src/lib/labor-data.js";
import { cell, mainOf, reason } from "../src/lib/labor-format.js";
import * as view from "../src/lib/labor-view.js";
import { colorer } from "../src/lib/tones.js";

const { file, history } = measures();
const alt = compareView(COMPARE.labor);
const rows = alt.rows(file);
const entries = new Map(catalog().filter((e) => e.labels).map((e) => [e.id, e]));
const COLUMNS = { jobs: { val: "d1", a3: "d3", a12: "d12", lvl: "lv" }, change: { val: "d1" }, index: { mm: "d1", "3m": "d3", yy: "d12" } };

test("Build a chart draws every labor series exactly as the pipeline has it", () => {
  assert.equal(entries.size, rows.length);
  let compared = 0;
  for (const r of rows) {
    const e = entries.get(r.id);
    for (const { key, why } of builder.options(e, "m")) {
      assert.equal(why, null);
      const got = new Map(builder.points(e, files()[r.id], key, "m").map((p) => [p.month, p.value]));
      history.rows[r.id][(COLUMNS[r.unit] ?? { val: "lv" })[key]].forEach((v, i) => {
        assert.equal(got.get(history.months[i]) ?? null, v, `${r.id} ${key} ${history.months[i]}`);
        if (v !== null) compared++;
      });
    }
    assert.ok(!["pct", "mm"].includes(builder.unitOf(e, builder.firstRate(e))), `${r.id}: never on a chart with the 2% line`);
  }
  assert.ok(compared > 30000, String(compared));
});

test("units: jobs, percentages and ratios are never on one chart", () => {
  const line = (id, rate = "val") => ({ entry: entries.get(id), rate, unit: builder.unitOf(entries.get(id), rate), rateLabel: "" });
  const made = builder.charts([line("jobs_total_nonfarm"), line("jobs_total_nonfarm", "lvl"), line("unemployment_u_6"), line("jolts_openings_per_unemployed_person"), line("own_sahm_rule_on_current_data")]);
  assert.deepEqual(made.map((c) => c.unit), ["jobs", "joblevel", "level", "ratio", "rule"]);
});

test("changes agree with the levels, and no value uses October 2025's household survey", () => {
  for (const r of rows.filter((x) => ["jobs", "percent", "ratio", "pp"].includes(x.unit))) {
    const h = history.rows[r.id];
    history.months.forEach((m, i) => {
      for (const [k, back] of [["d1", 1], ["d3", 3], ["d12", 12]]) {
        if (h[k][i] === null || (r.frequency === "quarterly" && back === 1)) continue;
        const before = h.lv[history.months.indexOf(shift(m, -back))];
        if (before === undefined) continue; // before the first month shown
        assert.ok(Math.abs(h[k][i] - (h.lv[i] - before) / (r.unit === "jobs" ? back : 1)) < 1e-6, `${r.id} ${k} ${m}`);
      }
      if (r.gaps[m]) assert.ok(["lv", "d1", "d3", "d12"].every((k) => h[k][i] === null), `${r.id} ${m}`);
    });
  }
  const u = rows.find((r) => r.id === "unemployment_unemployment_rate_u_3");
  assert.match(reason(u, "2025-10", "lv"), /^Oct 2025: no household survey/);
  for (const [m, k] of [["2025-11", "d1"], ["2026-01", "d3"], ["2026-10", "d12"]]) assert.match(reason(u, m, k), /^needs Oct 2025/);
});

test("the Sahm rule: a missing month empties three averages, and the rule skips them", () => {
  const { months } = history;
  const rate = history.rows.unemployment_unemployment_rate_u_3.lv;
  const mean = months.map((_, i) => (i > 1 && [0, 1, 2].every((b) => rate[i - b] !== null) ? (rate[i] + rate[i - 1] + rate[i - 2]) / 3 : null));
  let empty = 0;
  months.forEach((m, i) => {
    if (i < 14) return;
    const got = history.rows.own_sahm_rule_on_current_data.lv[i];
    if (mean[i] === null) { assert.equal(got, null); empty++; return; }
    assert.ok(Math.abs(got - (mean[i] - Math.min(...mean.slice(i - 12, i).filter((v) => v !== null)))) < 1e-6, m);
  });
  assert.equal(empty, 3);
});

test("how numbers are written, and what sorts first", () => {
  const by = (id) => rows.find((r) => r.id === id);
  assert.equal(whole(159209), "159,209");
  assert.equal(cell(by("jobs_total_nonfarm"), -6, "d1"), "−6");
  assert.equal(cell(by("jobs_total_nonfarm"), 47, "main"), "+47");
  assert.equal(cell(by("unemployment_u_6"), 7.5, "main"), "7.5");
  assert.equal(cell(by("unemployment_u_6"), -0.4, "d1"), "−0.4");
  assert.equal(mainOf(by("jolts_quits_rate")), "lv");
  const sorted = alt.sorted(file, "d1", rows);
  const units = sorted.map((r) => ({ jobs: 1, change: 1, percent: 2 }[r.unit] ?? 3));
  assert.deepEqual(units, [...units].sort());
});

test("every view of the pages has its series, and colors need ten years of history", () => {
  for (const page of Object.keys(view.PAGES)) for (const s of view.everyView(page)) {
    const c = view.chart(page, s);
    assert.ok(c.title && c.note && c.unit, c.id);
    for (const [id, key] of view.seriesOf(c)) assert.equal(entries.get(id)?.rates[key], null, `${c.id}: ${id}`);
    assert.equal(Boolean(c.reference), c.id === "unemployment-rate", c.id);
  }
  const color = colorer(COMPARE.labor, file, alt.ready(file, history), "main");
  for (const r of rows) assert.ok(color.has(r), r.id);
});

test("the panel's line breaks at a month never published, and a quarterly line does not", () => {
  const p = (month) => ({ month, value: 1 });
  assert.deepEqual(withGaps(["2025-09", "2025-11"].map(p)).map((x) => x.value), [1, null, 1]);
  assert.deepEqual(withGaps(["2026-03", "2026-06"].map(p), true).map((x) => x.value), [1, 1]);
});
