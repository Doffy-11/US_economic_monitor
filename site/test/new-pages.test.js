// Contributions over time; Inflation expectations: what the pages draw is the
// pipeline's number, and the Banks' series are untouched.
import assert from "node:assert/strict";
import test from "node:test";

import { catalog } from "../src/lib/builder-data.js";
import { bankFile } from "../src/lib/contributions-bank.js";
import { measures } from "../src/lib/measures-data.js";
import { readJson } from "../src/lib/data.js";
import { month, shift } from "../src/lib/format.js";
import * as expect from "../src/lib/expect-view.js";
import * as parts from "../src/lib/parts-view.js";
import { segments } from "../src/lib/stack-chart.js";

const file = readJson("core_parts.json");
const rates = readJson("rates.json");
const external = readJson("external.json");
const bank = bankFile();
const near = (a, b, t, label) => assert.ok(Math.abs(a - b) <= t, `${label}: ${a} and ${b}`);
const options = Object.keys(parts.INDEXES).flatMap((index) =>
  Object.keys(parts.RATES).map((rate) => ({ ...parts.DEFAULTS, split: "goods", index, rate })),
);

test("the core line is the published core rate, and the parts' own rates are those of the other pages", () => {
  const builder = readJson("pce_alternatives_history.json");
  for (const s of options) {
    const core = rates.series.find((x) => x.id === `${s.index}_core`);
    const published = new Map(core.months.map((m) => [m[0], m[{ "3m": 2, yy: 4 }[s.rate]]]));
    const rows = parts.rows(file, { ...s, what: "rate" });
    assert.equal(rows.at(-1).month, core.as_of);
    for (const r of rows) {
      if (published.has(r.month))
        assert.equal(r.whole, published.get(r.month), `${s.index} ${s.rate} ${r.month}`);
      parts
        .builder(s)
        .slice(1)
        .forEach(([id], i) => {
          const v = builder.rows[id][s.rate][builder.months.indexOf(r.month)] ?? null;
          if (v !== null && r.values[i] !== null) near(r.values[i], v, 1e-6, `${id} ${s.rate} ${r.month}`);
        });
    }
  }
});

test("three contributions and the stated gap add up to core; October 2025 CPI is empty", () => {
  for (const s of options) {
    const rows = parts.rows(file, s);
    for (const r of rows)
      if (r.gap !== null) near(r.values.reduce((a, b) => a + b, 0) - r.gap, r.whole, 1e-6, r.month);
    assert.match(
      parts.gapText(rows, s),
      /^In \w{3} \d{4}, the three components sum to .* a difference of .* pp\. The largest difference in the period shown is .* pp \(\w{3} \d{4}\)\.$/,
    );
    if (s.index === "cpi")
      assert.deepEqual(rows.find((r) => r.month === "2025-10").values, [null, null, null]);
  }
});

test("the headline split: the line is published headline, the parts are those of By category, and the sum and its gap are as stated", () => {
  const ids = {
    pce: [["73", "371"], ["375"], ["153"], ["xh"]],
    cpi: [["SAF1", "SA0E"], ["SACL1E"], ["SAH1"]],
  };
  for (const s of options.map((x) => ({ ...x, split: "headline" }))) {
    const total = rates.series.find((x) => x.id === `${s.index}_headline`);
    const published = new Map(total.months.map((m) => [m[0], m[{ "3m": 2, yy: 4 }[s.rate]]]));
    const rows = parts.rows(file, s);
    const last = rows.at(-1);
    assert.equal(last.month, total.as_of);
    for (const r of rows) {
      if (published.has(r.month)) assert.equal(r.whole, published.get(r.month), r.month);
      if (r.gap !== null) near(r.values.reduce((a, b) => a + b, 0) - r.gap, r.whole, 1e-6, r.month);
    }
    assert.match(
      parts.gapText(rows, s),
      /^In \w{3} \d{4}, the four components sum to .* for headline (PCE|CPI), a difference of /,
    );
    // at 3m ann. energy's own yearly rate is far from its part of the whole, so PCE's parts are scaled (docs/METHODS.md)
    if (s.index === "pce" && s.rate === "3m") continue;
    const table = new Map(
      readJson(`${s.index}_breakdown.json`).rows.map((r) => [r.id, r.contribution[s.rate]]),
    );
    ids[s.index].forEach((list, i) =>
      near(
        list.reduce((a, id) => a + table.get(id), 0),
        last.values[i],
        1e-6,
        `${s.index} ${s.rate} ${list}`,
      ),
    );
  }
});

test("stacked pieces: above zero go up, below zero go down, and a missing part draws nothing", () => {
  assert.deepEqual(segments([1, -0.5, 2]), [
    [0, 1],
    [-0.5, 0],
    [1, 3],
  ]);
  assert.deepEqual(segments([-1, -2, 0]), [
    [-1, 0],
    [-3, -1],
    [0, 0],
  ]);
  assert.equal(segments([1, null, 2]), null);
});

test("the San Francisco Fed's series are drawn exactly as stored and as its files have them, with their credit", () => {
  const history = readJson("pce_alternatives_history.json");
  for (const s of parts.BANK_VIEWS) {
    const rows = new Map(parts.rows(bank, s).map((r) => [r.month, r]));
    parts.bankIds(s).forEach((id, i) => {
      history.months.forEach((m, k) =>
        assert.equal(rows.get(m)?.values[i] ?? null, history.rows[id].yy[k] ?? null, `${id} ${m}`),
      );
      const months = external.series[id].months;
      assert.ok(Object.keys(months).length > 400, id);
      for (const [m, v] of Object.entries(months))
        assert.equal(rows.get(m).values[i], Object.values(v)[0], `${id} ${m}`);
      assert.match(bank.rows[id].credit, /Federal Reserve Bank of San Francisco/);
    });
  }
});

test("the three splits are of the same published core PCE, y/y", () => {
  const goods = new Map(
    parts.rows(file, { ...parts.DEFAULTS, split: "goods" }).map((r) => [r.month, r.whole]),
  );
  for (const s of parts.BANK_VIEWS.filter((x) => x.scope === "core")) {
    const both = parts.rows(bank, s).filter((r) => r.whole !== null && goods.has(r.month));
    assert.ok(both.length > 200);
    for (const r of both) near(r.whole, goods.get(r.month), 1e-6, `${s.split} ${r.month}`);
  }
});

test("the settings: a split keeps those it has, and old addresses open the same view", () => {
  const cpi = { split: "goods", index: "cpi", scope: "core", what: "rate", rate: "3m" };
  assert.deepEqual(parts.settle(cpi), cpi);
  assert.deepEqual(parts.settle({ ...cpi, index: "pce", split: "supply" }), {
    ...parts.DEFAULTS,
    split: "supply",
  });
  assert.deepEqual(parts.settle({ ...cpi, index: "pce", split: "cyclical" }), {
    ...parts.DEFAULTS,
    split: "cyclical",
    what: "rate",
  });
  assert.deepEqual(parts.settle({ ...cpi, split: "headline" }), {
    ...cpi,
    split: "headline",
    what: "contribution",
  });
  const open = (q, index) => {
    const p = new URLSearchParams(q);
    return parts.fromAddress((k) => p.get(k), index);
  };
  assert.deepEqual(open(""), { state: parts.DEFAULTS, range: null });
  assert.deepEqual(open("parts-split=goods&parts-what=rate&parts-rate=3m&parts-range=1y", "cpi"), {
    state: cpi,
    range: "1y",
  });
  assert.deepEqual(
    open("parts-split=supply", "cpi").state,
    { ...parts.DEFAULTS, index: "cpi" },
    "the Bank's splits are of PCE only",
  );
  assert.deepEqual(open("supply-scope=headline").state, {
    ...parts.DEFAULTS,
    split: "supply",
    scope: "headline",
  });
  assert.deepEqual(open("supply-range=2019"), {
    state: { ...parts.DEFAULTS, split: "supply", scope: "headline" },
    range: "2019",
  });
  assert.deepEqual(open("supply-scope=core&supply-range=1y"), {
    state: { ...parts.DEFAULTS, split: "supply" },
    range: "1y",
  });
  assert.deepEqual(open("parts-split=nonsense&parts-index=x").state, parts.DEFAULTS);
});

const { file: measuresFile } = measures();
const byId = Object.fromEntries(measuresFile.groups.flatMap((g) => g.rows).map((r) => [r.id, r]));
const latest = byId.fomc_pce_y1.as_of;
const charts = expect
  .everyView()
  .filter((s) => s.who !== "overview")
  .map((s) => ({ s, c: expect.chart(s, latest) }));
const drawn = () => [...new Set(charts.flatMap(({ c }) => c.lines.map(([id]) => id)))];

test("expectations: every measure of the group is in a view, and percent never meets an index", () => {
  const listed = measuresFile.groups
    .filter((g) => g.id.startsWith("expect_"))
    .flatMap((g) => g.rows.map((r) => r.id));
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

test("the San Francisco Fed's splits: the gap the page states covers every month", () => {
  for (const split of ["supply", "cyclical"]) {
    const views = parts.BANK_VIEWS.filter((s) => s.split === split);
    const stated = Number(parts.largestGap(bank, views));
    const largest = Math.max(
      ...views
        .flatMap((s) => parts.rows(bank, s))
        .filter((r) => r.gap !== null)
        .map((r) => Math.abs(r.gap)),
    );
    assert.ok(
      largest > 0 && largest <= stated && stated - largest < 0.1,
      `${split}: ${largest} against ${stated}`,
    );
  }
  const s = parts.BANK_VIEWS[1];
  const rows = parts.rows(bank, s);
  assert.match(parts.startText(rows, rows, s), /^Data for core PCE start in Jan 2008/);
  assert.equal(parts.startText(rows.slice(-12), rows, s), "");
  // bars that end before BEA's latest month say so, and the line stops with them
  const last = rows.at(-1).month;
  assert.ok(rows.at(-1).values.every((v) => v !== null) && rows.at(-1).whole !== null);
  assert.match(
    parts.endText(rows, s, shift(last, 1)),
    new RegExp(`end in ${month(last)}, while core PCE is available to ${month(shift(last, 1))}`),
  );
  assert.equal(parts.endText(rows, s, last), "");
});

test("the links to Build a chart name series that it has, at rates they have", () => {
  const known = new Map(catalog().map((e) => [e.id, e]));
  for (const s of [...options, ...options.map((x) => ({ ...x, split: "headline" })), ...parts.BANK_VIEWS])
    for (const [id, rate] of parts.builder(s))
      assert.equal(known.get(id)?.rates[rate], null, `${id} ${rate}`);
  for (const id of drawn()) assert.equal(known.get(id)?.rates.val, null, id);
});
