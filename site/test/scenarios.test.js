import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import { withHistory } from "../src/lib/path.js";
import * as s from "../src/lib/scenarios.js";

const file = readJson("path.json");
// The browser must give the pipeline's numbers (AGENTS.md rule 9), within the exported eight
// decimals (the page rounds both the same way, once).
const close = (a, b, where) => assert.ok(a === b || Math.abs(a - b) <= 6e-9, `${where}: ${a} vs ${b}`);
for (const [id, m] of Object.entries(file.measures)) {
  const { adjusted, plain } = m.levels;
  const exact = s.paces(adjusted, m.as_of, file.goal);
  test(`${id}: paces match the pipeline`, () => {
    for (const kind of ["recent", "year", "goal"]) {
      close(exact[kind] * 100, m.paces[kind].monthly, `${kind} monthly`);
      close(s.yearly(exact[kind]), m.paces[kind].annualized, `${kind} annualized`);
    }
  });
  test(`${id}: scenarios match the pipeline`, () => {
    for (const kind of ["recent", "goal"]) {
      const pace = exact[kind];
      const mine = s.scenario(adjusted, plain, m.as_of, pace, m.scenarios[kind].length);
      assert.deepEqual(
        mine.map(([month]) => month),
        m.scenarios[kind].map(([month]) => month),
      );
      mine.forEach(([month, v], i) => close(v, m.scenarios[kind][i][1], `${kind} ${month}`));
    }
  });
  test(`${id}: paces needed match the pipeline`, () => {
    for (const [target, , monthlyPct, annualized] of m.required) {
      const pace = s.required(adjusted, plain, m.as_of, target, file.goal);
      close(pace * 100, monthlyPct, `${target} monthly`);
      close(s.yearly(pace), annualized, `${target} annualized`);
    }
  });
  test(`${id}: a reader's target is reached exactly`, () => {
    for (const goal of [0, 1.5, 2.5, 4]) {
      for (const [target, h] of m.required) {
        const pace = s.required(adjusted, plain, m.as_of, target, goal);
        const reached = Object.fromEntries(s.scenario(adjusted, plain, m.as_of, pace, h))[target];
        assert.ok(Math.abs(reached - goal) < 1e-9, `${target} ${goal}: ${reached}`);
      }
    }
  });
}

test("the monthly pace of a 2% year", () => {
  assert.ok(Math.abs(s.yearly(s.monthly(2)) - 2) < 1e-12);
  assert.equal(s.monthsBetween("2026-11", "2027-02"), 3);
});

test("the page shows the same two decimals whether it rounds the pipeline's value or its own", async () => {
  const { two } = await import("../src/lib/path.js");
  for (const m of Object.values(file.measures)) {
    const exact = s.paces(m.levels.adjusted, m.as_of, file.goal);
    for (const kind of ["recent", "year", "goal"])
      assert.equal(two(m.paces[kind].monthly), two(exact[kind] * 100));
    for (const [target, , monthlyPct] of m.required) {
      assert.equal(
        two(monthlyPct),
        two(s.required(m.levels.adjusted, m.levels.plain, m.as_of, target, file.goal) * 100),
      );
    }
  }
});

test("Path to 2%: the longer published history carries the same y/y as the scenarios file", () => {
  const source = readJson("path.json");
  const long = withHistory(source, readJson("rates.json"));
  for (const [id, m] of Object.entries(source.measures)) {
    const got = new Map(long.measures[id].history);
    assert.ok(long.measures[id].history.length > 60, id);
    assert.equal(long.measures[id].history.at(-1)[0], m.as_of);
    for (const [k, v] of m.history) assert.equal(got.get(k), v, `${id} ${k}`);
  }
});
