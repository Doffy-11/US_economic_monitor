// Jobs by industry: what the breakdown pages, their downloads and Build a chart show is the
// pipeline's number, and the parts add up (AGENTS.md, rule 9).
import assert from "node:assert/strict";
import test from "node:test";

import { atMonth, between } from "../src/lib/breakdown-jobs.js";
import { catalog, files } from "../src/lib/builder-data.js";
import * as builder from "../src/lib/builder-view.js";
import { readJson, readText } from "../src/lib/data.js";
import * as jobs from "../src/lib/jobs-data.js";
import { chartRows, fromHistory } from "../src/lib/moved.js";

const list = readJson("labor/industries.json");
const history = readJson("labor/industries_history.json");
const compare = readJson("labor/history.json");
const { months, rows } = history;
const last = months.length - 1;
const near = (a, b, limit, label) => assert.ok(Math.abs(a - b) <= limit, `${label}: ${a} and ${b}`);

test("the table: the latest month, a past month and a change between two dates are the pipeline's numbers", () => {
  const { rows: page } = jobs.payload({ released: { jobs: "" } });
  assert.equal(page.length, list.rows.length);
  for (const r of page)
    for (const k of Object.keys(rows[r.id])) assert.equal(r.now[k], rows[r.id][k][last], `${r.id} ${k}`);
  const [from, to] = ["2020-02", "2020-04"];
  const past = atMonth(page, jobs.monthNumbers(to));
  for (const r of past) assert.equal(r.now.d1, rows[r.id].d1[months.indexOf(to)]);
  for (const r of between(page, jobs.monthNumbers(from), jobs.monthNumbers(to)))
    near(r.diff.lv, rows[r.id].lv[months.indexOf(to)] - rows[r.id].lv[months.indexOf(from)], 1e-6, r.id);
});

test("industries that are also on Compare have the same numbers there", () => {
  const both = list.rows.filter((r) => r.alias);
  assert.ok(both.length > 15);
  for (const r of both)
    for (const k of ["lv", "d1", "d3", "d12"])
      compare.months.forEach((m, i) =>
        assert.equal(compare.rows[r.alias][k][i], rows[r.id][k][months.indexOf(m)], `${r.name} ${k} ${m}`),
      );
});

test("both splits add up exactly to total nonfarm, in every month and figure", () => {
  const all = files();
  const at = (id, key) =>
    new Map(
      builder
        .points(
          catalog().find((e) => e.id === id),
          all[id],
          key,
          "m",
        )
        .map((p) => [p.month, p.value]),
    );
  const id = (code) => jobs.chartId(list.rows.find((r) => r.id === code));
  for (const parts of [
    [id("06000000"), id("08000000"), id("90000000")],
    [id("65620000"), "jobs-other-private", id("90000000")],
  ]) {
    for (const key of ["val", "a3", "a12"]) {
      const cols = parts.map((p) => at(p, key));
      for (const [m, v] of at(id("00000000"), key))
        if (v !== null)
          near(
            cols.reduce((s, c) => s + c.get(m), 0),
            v,
            1e-3,
            `${parts} ${key} ${m}`,
          );
    }
  }
});

test("What moved: a past month from the history is the change of that month, and the Overview's list is the largest changes", () => {
  const file = jobs.movedFile().measures.jobs;
  const past = fromHistory(jobs.movedHistory(), "jobs", "2020-04", file);
  const total = rows["00000000"].d1[months.indexOf("2020-04")];
  assert.equal(past.total.now, total);
  const byName = new Map(list.rows.map((r) => [r.name, r]));
  for (const r of file.components) assert.equal(r.now, rows[byName.get(r.name).id].d1[last], r.name);
  near(
    file.components.reduce((s, r) => s + r.now, 0) + file.other.now,
    file.total.now,
    1e-6,
    "the industries and rounding",
  );
  const top = jobs.topChanges();
  assert.equal(top.gains[0].now, Math.max(...file.components.map((r) => r.now)));
  assert.equal(top.losses[0].now, Math.min(...file.components.map((r) => r.now)));
  assert.ok(chartRows(file, { all: true }));
});

test("Build a chart: every industry and the diffusion indexes", () => {
  const entries = new Map(catalog().map((e) => [e.id, e]));
  for (const r of list.rows) {
    const e = entries.get(jobs.chartId(r));
    assert.ok(e, r.name);
    for (const [key, k] of [
      ["val", "d1"],
      ["a3", "d3"],
      ["a12", "d12"],
      ["lvl", "lv"],
    ]) {
      const got = new Map(builder.points(e, files()[e.id], key, "m").map((p) => [p.month, p.value]));
      months.forEach((m, i) => assert.equal(got.get(m) ?? null, rows[r.id][k][i], `${r.name} ${key} ${m}`));
    }
  }
  for (const [id, values] of Object.entries(history.diffusion)) {
    const got = new Map(
      builder.points(entries.get(id), files()[id], "val", "m").map((p) => [p.month, p.value]),
    );
    months.forEach((m, i) => assert.equal(got.get(m) ?? null, values[i], `${id} ${m}`));
  }
  assert.equal(
    list.rows.filter((r) => !r.alias).length + list.derived.length + list.diffusion.length,
    [...entries.keys()].filter((id) => /^(jobs-|diffusion_)/.test(id)).length,
  );
});

test("the download has every industry and month", () => {
  const lines = jobs.industriesCsv().trim().split("\n");
  assert.equal(
    lines.length,
    1 + list.rows.reduce((n, r) => n + rows[r.id].lv.filter((v) => v !== null).length, 0),
  );
  assert.ok(
    lines.some((l) =>
      l.startsWith(`Total nonfarm,00000000,,${months[last]},${rows["00000000"].lv[last]},100`),
    ),
  );
  assert.ok(readText("labor/series.csv").length > 0);
});
