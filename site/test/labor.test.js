// Labor market: what the pages draw and write is the pipeline's number (AGENTS.md, rule 9).
import assert from "node:assert/strict";
import test from "node:test";

import { compareView, withGaps } from "../src/lib/alternatives-view.js";
import { catalog, files } from "../src/lib/builder-data.js";
import * as builder from "../src/lib/builder-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { shift, whole } from "../src/lib/format.js";
import { industries } from "../src/lib/jobs-data.js";
import { measures } from "../src/lib/labor-data.js";
import { HEADS, cell, figureOf, fileName, headsOf, mainOf, reason } from "../src/lib/labor-format.js";
import * as view from "../src/lib/labor-view.js";
import { colorer } from "../src/lib/tones.js";

const { file, history } = measures();
const { file: jobsFile, history: jobsHistory } = industries();
const alt = compareView(COMPARE.labor);
const rows = alt.rows(file);
const every = new Map(catalog().map((e) => [e.id, e]));
const entries = new Map(
  catalog()
    .filter((e) => rows.some((r) => r.id === e.id))
    .map((e) => [e.id, e]),
); // the industries: jobs.test.js
const PERCENT = { mm: "d1", "3m": "d3", "6m": "d6", yy: "d12" };
const COLUMNS = {
  jobs: { val: "d1", a3: "d3", a12: "d12", yy: "yy", lvl: "lv" },
  change: { val: "d1" },
  index: PERCENT,
  wage: PERCENT,
};
const RATE = { val: "lv", c1: "d1", c3: "d3", c12: "d12" };

test("Build a chart draws every labor series exactly as the pipeline has it", () => {
  assert.equal(entries.size, rows.length);
  let compared = 0;
  for (const r of rows) {
    const e = entries.get(r.id);
    for (const { key, why } of builder.options(e, "m")) {
      assert.equal(why, null);
      const got = new Map(builder.points(e, files()[r.id], key, "m").map((p) => [p.month, p.value]));
      const from =
        key === "yy" && r.unit === "jobs"
          ? jobsHistory.rows[jobsFile.rows.find((x) => x.alias === r.id).id]
          : history.rows[r.id]; // it comes with the industries
      from[(COLUMNS[r.unit] ?? RATE)[key]].forEach((v, i) => {
        assert.equal(got.get(history.months[i]) ?? null, v, `${r.id} ${key} ${history.months[i]}`);
        if (v !== null) compared++;
      });
    }
    // pay and labor costs share the chart of inflation; nothing else does, and alone they have no 2% line
    const key = builder.firstRate(e);
    const unit = builder.unitOf(e, key);
    assert.equal(unit === "pct", ["wage", "growth"].includes(r.unit), r.id);
    if (unit === "pct") assert.equal(builder.reference("pct", { goal: 2 }, [{ entry: e, rate: key }]), null);
    assert.equal(
      Object.keys(e.labels).length,
      Object.keys(history.rows[r.id]).length + (jobsFile.rows.some((x) => x.alias === r.id) ? 1 : 0),
      `${r.id}: only the rates it has`,
    );
  }
  assert.ok(compared > 30000, String(compared));
});

test("units: jobs, percentages and ratios are never on one chart", () => {
  const line = (id, rate = "val") => ({
    entry: entries.get(id),
    rate,
    unit: builder.unitOf(entries.get(id), rate),
    rateLabel: "",
  });
  const made = builder.charts([
    line("jobs_total_nonfarm"),
    line("jobs_total_nonfarm", "lvl"),
    line("unemployment_u_6"),
    line("jolts_openings_per_unemployed_person"),
    line("own_sahm_rule_on_current_data"),
  ]);
  assert.deepEqual(
    made.map((c) => c.unit),
    ["jobs", "joblevel", "level", "ratio", "rule"],
  );
  const both = builder.charts([
    line("ahe_total_private", "yy"),
    { entry: { name: "Core PCE", unit: "pct" }, rate: "yy", unit: "pct", rateLabel: "y/y" },
    line("wgt_overall"),
    line("wgt_overall", "c12"),
  ]);
  assert.deepEqual(
    both.map((c) => [c.unit, c.lines.length]),
    [
      ["pct", 3],
      ["pts", 1],
    ],
  );
  assert.equal(builder.reference("pct", { goal: 2 }, both[0].lines).value, 2);
});

test("changes agree with the levels, and no value uses October 2025's household survey", () => {
  for (const r of rows.filter((x) => ["jobs", "percent", "growth", "ratio", "pp"].includes(x.unit))) {
    const h = history.rows[r.id];
    history.months.forEach((m, i) => {
      for (const [k, back] of [
        ["d1", 1],
        ["d3", 3],
        ["d12", 12],
      ]) {
        if ((h[k]?.[i] ?? null) === null || (r.frequency === "quarterly" && back === 1)) continue;
        const before = h.lv[history.months.indexOf(shift(m, -back))];
        if (before === undefined) continue; // before the first month shown
        assert.ok(
          Math.abs(h[k][i] - (h.lv[i] - before) / (r.unit === "jobs" ? back : 1)) < 1e-6,
          `${r.id} ${k} ${m}`,
        );
      }
      if (r.gaps[m])
        assert.ok(
          ["lv", "d1", "d3", "d12"].every((k) => (h[k]?.[i] ?? null) === null),
          `${r.id} ${m}`,
        );
    });
  }
  const u = rows.find((r) => r.id === "unemployment_unemployment_rate_u_3");
  assert.match(reason(u, "2025-10", "lv"), /^not available because of the federal government shutdown/);
  for (const [m, k] of [
    ["2025-11", "d1"],
    ["2026-01", "d3"],
    ["2026-10", "d12"],
  ])
    assert.match(reason(u, m, k), /^requires data for Oct 2025/);
});

test("the Sahm rule: a missing month empties three averages, and the rule skips them", () => {
  const { months } = history;
  const rate = history.rows.unemployment_unemployment_rate_u_3.lv;
  const mean = months.map((_, i) =>
    i > 1 && [0, 1, 2].every((b) => rate[i - b] !== null) ? (rate[i] + rate[i - 1] + rate[i - 2]) / 3 : null,
  );
  let empty = 0;
  months.forEach((m, i) => {
    if (i < 14) return;
    const got = history.rows.own_sahm_rule_on_current_data.lv[i];
    if (mean[i] === null) {
      assert.equal(got, null);
      empty++;
      return;
    }
    assert.ok(
      Math.abs(got - (mean[i] - Math.min(...mean.slice(i - 12, i).filter((v) => v !== null)))) < 1e-6,
      m,
    );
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
  assert.equal(mainOf(by("ahe_total_private")), "d12");
  assert.equal(cell(by("ahe_total_private"), 0.21, "d1"), "0.21");
  assert.equal(cell(by("wgt_overall"), 3.9, "main"), "3.9");
});

test("each group has one unit, its own headings and is sorted alone", () => {
  for (const g of file.groups) {
    assert.equal(new Set(g.rows.map((r) => headsOf(r))).size, 1, g.label);
    assert.equal(headsOf(g.rows[0]), HEADS[g.heads], g.label);
    assert.equal(new Set(g.rows.map((r) => figureOf(r, "main"))).size, 1, g.label);
    assert.equal(HEADS[g.heads].columns.length, 4, "columns line up");
  }
  const jobs = rows.find((r) => r.id === "jobs_total_nonfarm");
  assert.equal(figureOf(jobs, "main"), "change in 1 month, thousands");
  assert.equal(
    fileName(
      rows.find((r) => r.id === "unemployment_u_6"),
      "d12",
    ),
    "change in 12 months, pp",
  );
  assert.equal(
    fileName(
      rows.find((r) => r.id === "eci_benefits_private_industry"),
      "d3",
    ),
    "q/q ann., percent",
  );
  const open = alt.everythingOpen(file);
  const lines = alt.layout(file, rows, open, false, alt.tree("jobs.d12")).filter((l) => l.kind === "row");
  assert.equal(lines.length, rows.length);
  const sorted = lines.filter((l) => l.row.group === "jobs").map((l) => l.row.rate.d12);
  assert.deepEqual(
    sorted,
    [...sorted].sort((a, b) => b - a),
  );
  const plain = alt.layout(file, rows, open, false, alt.tree("groups")).filter((l) => l.kind === "row");
  assert.deepEqual(
    plain.map((l) => l.id),
    rows.map((r) => r.id),
  ); // the order of the tree
  assert.deepEqual(
    plain.slice(0, 6).map((l) => l.level),
    [1, 2, 3, 3, 3, 4],
  ); // nonfarm, private, mining, construction, manufacturing, durable
  assert.deepEqual(
    lines.filter((l) => l.row.group !== "jobs").map((l) => l.id),
    plain.filter((l) => l.row.group !== "jobs").map((l) => l.id),
  );
  const got = alt.table(
    file,
    plain.map((l) => l.row),
    {},
  );
  assert.ok(
    [
      "level, thousands",
      "change in 1 month, pp",
      "m/m, percent",
      "q/q ann., percent",
      "y/y, percent",
      "ratio",
    ].every((c) => got.columns.includes(c)),
    String(got.columns),
  );
});

test("every view of the pages has its series, and colors need ten years of history", () => {
  for (const page of Object.keys(view.PAGES).filter(
    (p) => !["activity", "consumers", "housing", "business"].includes(p),
  ))
    for (const s of view.everyView(page)) {
      const c = view.chart(page, s);
      assert.ok(c.lines.length <= view.MOST_LINES || c.choose || page !== "wages", c.id);
      assert.ok(c.title && c.note && c.unit, c.id);
      for (const [id, key] of view.seriesOf(c))
        assert.equal(every.get(id)?.rates[key], null, `${c.id}: ${id}`);
      assert.equal(Boolean(c.reference), c.id === "unemployment-rate", c.id);
    }
  const color = colorer(COMPARE.labor, file, alt.ready(file, history), "main");
  for (const r of rows) assert.equal(color.has(r), r.publisher !== "indeed", r.id); // Indeed starts in 2019
});

test("the panel's line breaks at a month never published, and a quarterly line does not", () => {
  const p = (month) => ({ month, value: 1 });
  assert.deepEqual(
    withGaps(["2025-09", "2025-11"].map(p)).map((x) => x.value),
    [1, null, 1],
  );
  assert.deepEqual(
    withGaps(["2026-03", "2026-06"].map(p), true).map((x) => x.value),
    [1, 1],
  );
});
