// Inflation by goods, housing and services; Inflation by supply and demand; Inflation expectations: what the pages draw is the
// pipeline's number, and the Banks' series are untouched.
import assert from "node:assert/strict";
import test from "node:test";

import { bankSeries } from "../src/lib/bank-data.js";
import { monthly } from "../src/lib/bank-series.js";
import { catalog } from "../src/lib/builder-data.js";
import { measures } from "../src/lib/measures-data.js";
import { readJson } from "../src/lib/data.js";
import * as expect from "../src/lib/expect-view.js";
import * as parts from "../src/lib/parts-view.js";
import { segments } from "../src/lib/stack-chart.js";
import * as supply from "../src/lib/supply-view.js";

const file = readJson("core_parts.json");
const rates = readJson("rates.json");
const external = readJson("external.json");
const near = (a, b, t, label) => assert.ok(Math.abs(a - b) <= t, `${label}: ${a} and ${b}`);
const options = Object.keys(parts.INDEXES).flatMap((index) => Object.keys(parts.RATES).map((rate) => ({ index, rate, what: "contribution" })));

test("the core line is the published core rate, and the parts' own rates are those of the other pages", () => {
  const builder = readJson("pce_alternatives_history.json");
  for (const s of options) {
    const core = rates.series.find((x) => x.id === `${s.index}_core`);
    const published = new Map(core.months.map((m) => [m[0], m[{ "3m": 2, yy: 4 }[s.rate]]]));
    const rows = parts.rows(file, s);
    assert.equal(rows.at(-1).month, core.as_of);
    for (const r of rows) {
      if (published.has(r.month)) assert.equal(r.core, published.get(r.month), `${s.index} ${s.rate} ${r.month}`);
      parts.BUILDER[s.index].slice(1).forEach((id, i) => {
        const v = builder.rows[id][s.rate][builder.months.indexOf(r.month)] ?? null;
        if (v !== null && r.rate[i] !== null) near(r.rate[i], v, 1e-6, `${id} ${s.rate} ${r.month}`);
      });
    }
  }
});

test("three contributions and the stated gap add up to core; October 2025 CPI is empty", () => {
  for (const s of options) {
    const rows = parts.rows(file, s);
    for (const r of rows) if (r.gap !== null) near(r.contribution.reduce((a, b) => a + b, 0) - r.gap, r.core, 1e-6, r.month);
    assert.match(parts.gapText(rows, s), /^\w{3} 2026: the three parts add up to .* a gap of .* pp\. Largest gap in the months shown: .* pp \(\w{3} \d{4}\)\.$/);
    if (s.index === "cpi") assert.deepEqual(rows.find((r) => r.month === "2025-10").contribution, [null, null, null]);
  }
});

test("stacked pieces: above zero go up, below zero go down, and a missing part draws nothing", () => {
  assert.deepEqual(segments([1, -0.5, 2]), [[0, 1], [-0.5, 0], [1, 3]]);
  assert.deepEqual(segments([-1, -2, 0]), [[-1, 0], [-3, -1], [0, 0]]);
  assert.equal(segments([1, null, 2]), null);
});

test("Bank and Treasury series are drawn exactly as stored, each with its credit", () => {
  const ids = [...supply.ids("headline"), ...supply.ids("core"), ...supply.CYCLICAL];
  const history = readJson("pce_alternatives_history.json");
  const data = bankSeries(ids);
  for (const id of ids) {
    const got = new Map(monthly(data, [id]).map((r) => [r.month, r.values[0]]));
    history.months.forEach((m, i) => assert.equal(got.get(m) ?? null, history.rows[id].yy[i] ?? null, `${id} ${m}`));
    assert.ok(data.rows[id].credit.length > 20, id);
  }
  assert.ok(external.sources);
});

const { file: measuresFile } = measures();
const byId = Object.fromEntries(measuresFile.groups.flatMap((g) => g.rows).map((r) => [r.id, r]));
const latest = byId.fomc_pce_y1.as_of;
const charts = expect.everyView().filter((s) => s.who !== "overview").map((s) => ({ s, c: expect.chart(s, latest) }));
const drawn = () => [...new Set(charts.flatMap(({ c }) => c.lines.map(([id]) => id)))];

test("expectations: every measure of the group is in a view, and percent never meets an index", () => {
  const listed = measuresFile.groups.filter((g) => g.id.startsWith("expect_")).flatMap((g) => g.rows.map((r) => r.id));
  assert.equal(listed.length, 72);
  assert.deepEqual(drawn().sort(), [...listed].sort());
  for (const { c } of charts) {
    assert.equal(new Set(c.lines.map(([id]) => byId[id].unit_label)).size, 1, c.title);
    assert.equal(Boolean(c.index), byId[c.lines[0][0]].unit_label === "index", c.title);
    assert.ok(c.lines.length <= 6 && c.note.length > 40, c.title);
  }
  const note = (who, more = {}) => expect.chart({ ...expect.DEFAULTS, who, ...more }, latest).note;
  assert.match(note("businesses"), /not inflation/);
  assert.match(note("businesses", { firms: "index" }), /not a rate of inflation/);
  assert.match(note("markets"), /risk and liquidity premiums/);
});

test("expectations Overview: the latest published values, no past change, no index, no forecast of one quarter", () => {
  const o = expect.overview(byId);
  const rows = o.groups.flatMap((g) => g.rows);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const r of rows) {
    assert.equal(r.value, byId[r.id].rate.yy, r.id);
    assert.ok(r.value >= o.low && r.value <= o.high && r.month === byId[r.id].as_of, r.id);
    assert.doesNotMatch(r.id, /_past$|_now$|_q$/);
    assert.notEqual(byId[r.id].unit_label, "index");
  }
  const table = expect.overviewTable(o);
  assert.equal(table.rows.length, rows.length - 3);
  assert.doesNotMatch(JSON.stringify(table), /Philadelphia/);
});

test("supply and demand: the gap the page states covers every month, headline and core", () => {
  const history = readJson("pce_alternatives_history.json");
  const stated = Number(supply.largestGap(history));
  let largest = 0;
  for (const [scope, total] of [["headline", "pce"], ["core", "core"]]) {
    history.months.forEach((_, i) => {
      const parts = supply.ids(scope).map((id) => history.rows[id].yy[i]);
      const whole = history.rows[total].yy[i];
      if (whole !== null && !parts.includes(null)) largest = Math.max(largest, Math.abs(parts.reduce((a, b) => a + b, 0) - whole));
    });
  }
  assert.ok(largest > 0 && largest <= stated && stated - largest < 0.1, `${largest} against ${stated}`);
});

test("the links to Build a chart name series that it has, at rates they have", () => {
  const known = new Map(catalog().map((e) => [e.id, e]));
  for (const s of options) for (const id of parts.BUILDER[s.index]) assert.equal(known.get(id)?.rates[s.rate], null, `${id} ${s.rate}`);
  for (const id of [...supply.ids("headline"), ...supply.ids("core"), ...drawn()]) assert.equal(known.get(id)?.rates.val, null, id);
  for (const id of supply.CYCLICAL) assert.equal(known.get(id)?.rates.yy, null, id);
});
