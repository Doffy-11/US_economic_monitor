import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as moved from "../src/lib/moved.js";

const wording = { ordinary_points: 0.05, notable_points: 0.02 };
const row = (name, gap, extra = {}) => ({ name, now: 0.01 + gap, usual: 0.01, gap, low: 0, high: 0.02, ...extra });
const measure = (family, gap, components, groups = []) => ({
  family, measure: "core", as_of: "2026-11", components, groups,
  total: { now: 0.25 + gap, usual: 0.25, gap, low: 0, high: 1, months: 12 },
  other: { now: 0, usual: 0, gap: 0, low: 0, high: 0 },
});
const say = (m) => moved.lead({ cpi_core: m, pce_core: measure("pce", 0, []) }, wording);

test("an ordinary total can hide offsetting moves", () => {
  const text = say(measure("cpi", 0.01, [row("Hotels", 0.06), row("Car insurance", 0.04), row("Used cars", -0.04), row("Rent", 0.01)]));
  assert.match(text, /^Core CPI came in close to its recent average in November 2026, but large moves cancelled out underneath: hotels and car insurance added more than usual, used cars less\./);
  assert.match(text, /Core PCE came in close.*no component strayed far/);
});

test("an unusual total is explained by the side that drove it", () => {
  const rows = [row("Hotels", 0.1), row("Used cars", -0.03)];
  assert.match(say(measure("cpi", 0.07, rows)), /rose more than usual in November 2026, mainly because of hotels, partly offset by used cars\./);
  assert.match(say(measure("cpi", -0.06, rows)), /rose less than usual in November 2026, mainly because of used cars, partly offset by hotels\./);
  assert.match(say(measure("cpi", 0.2, [])), /no single component behind it/);
});

test("rows shown add up to the total, in both views", () => {
  const file = readJson("contributions.json");
  for (const m of Object.values(file.measures)) {
    for (const all of [false, true]) {
      const rows = moved.componentRows(m, all);
      for (const field of ["now", "usual", "gap"]) {
        const sum = rows.reduce((t, r) => t + r[field], 0);
        assert.ok(Math.abs(sum - m.total[field]) < 0.001, `${m.family} ${m.measure} ${field} ${sum}`);
      }
    }
    assert.equal(moved.componentRows(m, false).length, 13);
  }
});

test("two quiet totals are described once, with what each hides", () => {
  const rows = [row("Lodging", 0.06), row("Used vehicles", -0.04)];
  const text = moved.lead({ cpi_core: measure("cpi", 0.01, rows), pce_core: measure("pce", 0.02, rows) }, wording);
  assert.match(text, /both came in close to their recent averages.*In CPI, lodging added more than usual, used vehicles less\. In PCE/);
});

test("the note names the component behind the most unusual group", () => {
  const shelter = (gap) => [{ name: "Shelter", gap }];
  const part = (name, gap) => row(name, gap, { group: "Shelter" });
  const note = (gap, parts) => moved.groupNote(measure("cpi", 0, parts, shelter(gap)), wording);
  assert.match(note(0.05, [part("Lodging", 0.06), part("Rent", -0.01)]), /^All of shelter’s excess came from lodging\./);
  assert.match(note(-0.05, [part("Lodging", -0.03), part("Rent", -0.02)]), /^Most of shelter’s shortfall came from lodging\./);
  assert.match(note(0.05, [part("Lodging", 0.02), part("Rent", 0.015), part("Other", 0.015)]), /^No single component/);
  assert.equal(note(0.01, [part("Lodging", 0.01)]), "");
});

test("range flag", () => {
  assert.equal(moved.unusual({ now: 0.03, low: 0, high: 0.02, gap: 0.02 }), true);
  assert.equal(moved.unusual({ now: 0.02, low: 0, high: 0.02, gap: 0.02 }), false);
  assert.equal(moved.unusual({ now: 0.021, low: 0, high: 0.02, gap: 0.004 }), false);
});
