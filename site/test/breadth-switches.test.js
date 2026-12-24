import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as breadth from "../src/lib/breadth.js";
import { breadthAbove } from "../src/lib/tables.js";
import { GET } from "../src/pages/data/breadth-more.json.js";

const file = readJson("breadth.json");
const T = file.thresholds;
const more = JSON.parse(await GET().text());
const csv = readJson("breadth_custom.json");

// The page shows the pipeline's numbers for every Count and Show setting (AGENTS.md rule 9):
// the lazy file gives the same values as breadth.json, and each setting picks its own column.
test("each setting picks the pipeline's column", () => {
  const n = T.length;
  for (const [id, m] of Object.entries(file.measures)) {
    const short = { ...m, months: m.months.map((r) => r.slice(0, n + 3)) };
    const full = breadth.rows(m, T);
    const lazy = breadth.rows(short, T, more.measures[id]);
    assert.deepEqual(lazy, full, id);
    const last = full.find((r) => r.month === m.as_of);
    const raw = m.months.find((r) => r[0] === m.as_of).slice(1);
    for (const [s, from] of [
      [{ weight: "spending", show: "share" }, 0],
      [{ weight: "equal", show: "share" }, n + 2],
      [{ weight: "spending", show: "contribution" }, 2 * n + 2],
    ]) {
      assert.deepEqual(
        breadth.pick(last, { ...s, view: "above" }),
        raw.slice(from, from + n),
        `${id} ${JSON.stringify(s)}`,
      );
    }
    assert.deepEqual(breadth.pick(last, { view: "faster", weight: "equal" }), [raw[n + 1]]);
    assert.deepEqual(breadth.pick(last, { view: "faster", weight: "spending" }), [raw[n]]);
  }
});

test("shares fall as the threshold rises, and so do contributions", () => {
  for (const m of Object.values(file.measures)) {
    for (const r of breadth.rows(m, T)) {
      if (r.shares[0] === null) continue;
      for (const k of ["shares", "counts", "contrib"])
        for (let i = 1; i < T.length; i++)
          assert.ok(r[k][i] <= r[k][i - 1] + 1e-9, `${m.family} ${r.month} ${k}`);
    }
  }
});

test("a reader's threshold gives each kind, matching the fixed thresholds where they meet", () => {
  for (const t of T.filter((x) => csv.thresholds.includes(x))) {
    const i = T.indexOf(t);
    const m = file.measures.pce_core;
    for (const [s, k] of [
      [{ weight: "spending", show: "share" }, "shares"],
      [{ weight: "equal", show: "share" }, "counts"],
      [{ weight: "spending", show: "contribution" }, "contrib"],
    ]) {
      const own = breadth.customShares(csv, "pce_core", t, breadth.customKind(s));
      const last = breadth.rows(m, T).find((r) => r.month === m.as_of);
      assert.equal(own[m.as_of], last[k][i], `${t} ${k}`);
    }
  }
});

test("counted equally applies to shares only; titles, notes and the CSV follow the settings", () => {
  const m = file.measures.pce_core;
  // with Contribution chosen, "Counted equally" is turned off: contributions are by spending
  assert.deepEqual(breadth.settings({ view: "above", weight: "equal", show: "contribution" }), {
    view: "above",
    weight: "spending",
    show: "contribution",
  });
  assert.deepEqual(breadth.settings({ view: "above", weight: "equal", show: "share" }), {
    view: "above",
    weight: "equal",
    show: "share",
  });
  assert.equal(breadth.EQUAL_OFF, "Contributions are always weighted by spending.");
  assert.equal(breadth.VIEWS.above, "Categories at or above thresholds");
  const s = { weight: "spending", show: "contribution" };
  assert.equal(
    breadth.viewTitle(m, "above", T, null, s),
    "Contribution to core PCE inflation of categories with inflation at or above 3%, 5% and 7%, y/y",
  );
  assert.match(
    breadth.viewTitle(m, "above", T, null, { weight: "equal", show: "share" }),
    /^Share of core PCE categories with inflation at or above/,
  );
  assert.match(breadth.viewNote("above", { weight: "equal", show: "share" }), /counted equally/);
  assert.match(breadth.viewNote("above", s), /contributions of all categories sum to/);
  const span = { id: "all", from: "2000-01", to: "9999-12" };
  const t = breadthAbove(m, T, span, null, { weight: "equal", show: "contribution" });
  assert.equal(t.name, "breadth-contribution-pce-core-all");
  assert.equal(t.columns[1], "contribution of categories with y/y at or above 3%, pp");
  assert.deepEqual(
    t.rows.find((r) => r[0] === m.as_of).slice(1),
    breadth.rows(m, T).find((r) => r.month === m.as_of).contrib,
  );
  assert.equal(breadth.valueText(3.04, { view: "above", show: "contribution" }), "3.0 pp");
  assert.equal(breadth.valueText(51.2, { view: "above", show: "share" }), "51%");
});
