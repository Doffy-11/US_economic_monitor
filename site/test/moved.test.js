import assert from "node:assert/strict";
import test from "node:test";

import * as breadth from "../src/lib/breadth.js";
import { readJson } from "../src/lib/data.js";
import * as moved from "../src/lib/moved.js";
import { month, points } from "../src/lib/format.js";
import * as pulse from "../src/lib/pulse.js";

const file = readJson("contributions.json");

test("facts line", () => {
  const m = {
    family: "cpi",
    measure: "core",
    as_of: "2026-11",
    total: { now: 0.245, usual: 0.2404 },
    groups: [
      { tag: "core goods", now: -0.027 },
      { tag: "shelter", now: 0.182 },
    ],
  };
  assert.match(
    moved.facts({ cpi_core: m, pce_core: { ...m, family: "pce", as_of: "2026-10" } }),
    /^Core CPI, November 2026: change from the previous month, seasonally adjusted, not annualized \(m\/m\) 0\.2[45]%; contributions core goods −0\.03, shelter \+0\.18 percentage points \(pp\); average m\/m of the previous 12 months 0\.24%\. Core PCE, October 2026: m\/m /,
  );
});

test("the note names items averaged over few months", () => {
  const m = {
    total: { months: 11 },
    components: [
      { name: "Car insurance", months: 10 },
      { name: "Rent", months: 11 },
    ],
  };
  assert.equal(
    moved.averageNote(m),
    "Averages cover the 11 of the previous 12 months for which data are available. ",
  );
  assert.equal(moved.averageNote({ total: { months: 12 }, components: [{ name: "Rent", months: 12 }] }), "");
  assert.deepEqual(moved.fewRows(m, 11), [["Car insurance", "10"]]);
});

test("rows shown add up to the total, in both views", () => {
  for (const m of Object.values(file.measures)) {
    for (const all of [false, true]) {
      const rows = moved.componentRows(m, all);
      for (const field of ["now", "usual", "gap"]) {
        const sum = rows.reduce((t, r) => t + r[field], 0);
        assert.ok(Math.abs(sum - m.total[field]) < 0.001, `${m.family} ${m.measure} ${field} ${sum}`);
      }
    }
    assert.equal(moved.componentRows(m, false).length, 13);
    assert.ok(
      m.components.every((c) => ["shelter", "core goods", "core services", "energy", "food"].includes(c.tag)),
    );
  }
});

test("the breadth facts line is complete", () => {
  assert.doesNotMatch(breadth.facts(readJson("breadth.json")), /null|NaN|undefined|–/);
});

test("generated text holds no verdicts", () => {
  const rates = pulse.readings(readJson("rates.json"));
  const data = readJson("breadth.json");
  const text = [
    pulse.facts(rates),
    moved.facts(file.measures),
    ...Object.values(file.measures).flatMap((m) => [
      moved.componentTitle(m),
      moved.subtitle(m),
      moved.averageNote(m),
    ]),
    breadth.facts(data),
    ...Object.values(breadth.titles(data.thresholds)),
    breadth.largest(data.measures.pce_core, data.measures.pce_core.components[0]),
    ...Object.values(data.measures).map(
      (m) => breadth.counts(m, "above") + breadth.gaps(m, data.thresholds, "2021-01", "faster"),
    ),
  ].join(" ");
  assert.doesNotMatch(
    text,
    /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|stood out|excess|shortfall|momentum|pickup|only/i,
  );
});

test("what moved: an earlier month from the history file has the pipeline's numbers", () => {
  const file = readJson("contributions.json");
  const history = readJson("contributions_history.json");
  for (const [key, m] of Object.entries(file.measures)) {
    const same = moved.fromHistory(history, key, m.as_of, m);
    const r5 = (v) => (v === null || v === undefined ? null : Number(v.toFixed(5)));
    for (const f of ["now", "usual", "gap", "low", "high"])
      assert.equal(r5(same.total[f]), r5(m.total[f]), `${key} total ${f}`);
    assert.deepEqual(
      same.components.map((c) => [c.full_name, r5(c.now), c.marked]),
      m.components.map((c) => [c.full_name, r5(c.now), c.marked]),
    );
    const months = Object.keys(history.measures[key].months);
    assert.ok(months.length >= 20, key);
    const earlier = moved.fromHistory(history, key, months.sort()[0], m);
    const sum = earlier.components.reduce((s, c) => s + c.now, earlier.other.now);
    assert.ok(Math.abs(sum - earlier.total.now) < 0.001, `${key} components and the remainder add up`);
  }
  assert.equal(moved.fromHistory(history, "cpi_core", "2025-10", file.measures.cpi_core), null); // never published
});

test("what moved: sort, group filter, reading and item history", () => {
  const file = readJson("contributions.json");
  const history = readJson("contributions_history.json");
  const m = file.measures.cpi_core;
  const shelter = moved.chartRows(m, { group: "shelter", sort: "now" });
  assert.ok(shelter.length > 0 && shelter.every((r) => r.tag === "shelter"));
  assert.ok(shelter.every((r, i) => i === 0 || shelter[i - 1].now >= r.now));
  const byName = moved.chartRows(m, { sort: "name", all: true }).filter((r) => !r.rest);
  assert.deepEqual(
    byName.map((r) => r.name),
    [...byName.map((r) => r.name)].sort((a, b) => a.localeCompare(b)),
  );
  // the 12-month average m/m, once in the "Latest reading" box, is in the chart subtitle
  assert.equal(
    moved.subtitle(m),
    `Percentage points, ${month(m.as_of)}. Core CPI m/m ${points(m.total.now)}%; average of the previous 12 months ${points(m.total.usual)}%.`,
  );
  const h = moved.itemHistory(history, "cpi_core", m.components[0].full_name);
  assert.equal(h.at(-1).now, m.components[0].now);
  assert.ok(h.every((r, i) => i === 0 || h[i - 1].month < r.month));
  assert.equal(h.find((r) => r.month === "2025-10").now, null); // never published: a gap, not a missing bar
});

test("overview: the five largest contributions to headline PCE, and five years of PCE y/y", async () => {
  const overview = await import("../src/lib/overview.js");
  const m = overview.topMoved(readJson("contributions.json"));
  const all = readJson("contributions.json").measures.pce_headline.components;
  const sizes = m.items.map((c) => Math.abs(c.now));
  assert.equal(m.items.length, 5);
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => b - a),
  );
  assert.equal(sizes[4], [...all.map((c) => Math.abs(c.now))].sort((a, b) => b - a)[4]);
  const rows = overview.pceYears(readJson("rates.json"));
  assert.equal(rows.length, 60);
  const pce = readJson("rates.json").series.find((s) => s.id === "pce_headline");
  assert.equal(rows.at(-1).month, pce.as_of);
  assert.equal(rows.at(-1).headline, pce.months.find(([k]) => k === pce.as_of)[4]);
});

test("what moved: the Item menu uses the chart's short names; the full name identifies each item", () => {
  for (const id of ["pce_core", "cpi_core", "pce", "cpi"]) {
    const comps = file.measures[id]?.components ?? [];
    if (!comps.length) continue;
    const items = moved.itemChoices(comps);
    assert.equal(items.length, comps.length);
    assert.equal(new Set(items.map((c) => c.short)).size, items.length, `${id}: short names unique`);
    assert.deepEqual(new Set(items.map((c) => c.full)), new Set(comps.map((c) => c.full_name)));
    for (const c of comps) assert.ok(items.some((x) => x.full === c.full_name && x.short.startsWith(c.name)));
  }
  const pce = moved.itemChoices(file.measures.pce_core.components);
  assert.ok(pce.some((c) => c.short === "Airline fares" && c.full === "Air transportation"));
});
