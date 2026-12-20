import assert from "node:assert/strict";
import test from "node:test";

import * as breadth from "../src/lib/breadth.js";
import { readJson } from "../src/lib/data.js";
import * as moved from "../src/lib/moved.js";
import * as pulse from "../src/lib/pulse.js";

const file = readJson("contributions.json");

test("facts line", () => {
  const m = {
    family: "cpi", measure: "core", as_of: "2026-11", total: { now: 0.245, usual: 0.2404 },
    groups: [{ tag: "core goods", now: -0.027 }, { tag: "shelter", now: 0.182 }],
  };
  assert.match(
    moved.facts({ cpi_core: m, pce_core: { ...m, family: "pce", as_of: "2026-10" } }),
    /^Core CPI, November 2026: 0\.2[45]% over one month \(core goods −0\.03, shelter \+0\.18 points\); average of the prior 12 months 0\.24%\. Core PCE, October 2026/,
  );
});

test("the note names items averaged over few months", () => {
  const m = { total: { months: 11 }, components: [{ name: "Car insurance", months: 10 }, { name: "Rent", months: 11 }] };
  assert.equal(moved.averageNote(m, 11), "Averages use the 11 of the prior 12 months that have a published change. Fewer than 11 months: car insurance (10). ");
  assert.equal(moved.averageNote({ total: { months: 12 }, components: [{ name: "Rent", months: 12 }] }, 11), "");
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
    assert.ok(m.components.every((c) => ["shelter", "core goods", "core services", "energy", "food"].includes(c.tag)));
  }
});

test("breadth shares add up and the facts line is complete", () => {
  const data = readJson("breadth.json");
  for (const m of Object.values(data.measures)) {
    for (const r of breadth.rows(m)) if (r.shares[0] !== null) assert.ok(Math.abs(r.shares.reduce((a, b) => a + b) - 100) < 0.01);
  }
  assert.doesNotMatch(breadth.facts(data), /null|NaN|undefined/);
});

test("generated text holds no verdicts", () => {
  const rates = pulse.readings(readJson("rates.json"));
  const data = readJson("breadth.json");
  const text = [
    pulse.facts(rates), ...Object.values(pulse.TITLES), moved.facts(file.measures),
    ...Object.values(file.measures).flatMap((m) => [moved.groupTitle(m), moved.componentTitle(m), moved.subtitle(m), moved.averageNote(m, 11)]),
    breadth.facts(data), ...Object.values(breadth.TITLES), breadth.notes(data, "2021-01", "buckets"), breadth.notes(data, "2021-01", "above"),
  ].join(" ");
  assert.doesNotMatch(text, /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|stood out|excess|shortfall|momentum|pickup|only/i);
});
