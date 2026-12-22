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
    for (const [s, from] of [[{ weight: "spending", show: "share" }, 0], [{ weight: "equal", show: "share" }, n + 2], [{ weight: "spending", show: "contribution" }, 2 * n + 2], [{ weight: "equal", show: "contribution" }, 3 * n + 2]]) {
      assert.deepEqual(breadth.pick(last, { ...s, view: "above" }), raw.slice(from, from + n), `${id} ${JSON.stringify(s)}`);
    }
    assert.deepEqual(breadth.pick(last, { view: "faster", weight: "equal" }), [raw[n + 1]]);
    assert.deepEqual(breadth.pick(last, { view: "faster", weight: "spending" }), [raw[n]]);
  }
});

test("shares fall as the threshold rises, and so do contributions", () => {
  for (const m of Object.values(file.measures)) {
    for (const r of breadth.rows(m, T)) {
      if (r.shares[0] === null) continue;
      for (const k of ["shares", "counts", "contrib", "contribCount"]) for (let i = 1; i < T.length; i++) assert.ok(r[k][i] <= r[k][i - 1] + 1e-9, `${m.family} ${r.month} ${k}`);
    }
  }
});

test("a reader's threshold gives each kind, matching the fixed thresholds where they meet", () => {
  for (const t of T.filter((x) => csv.thresholds.includes(x))) {
    const i = T.indexOf(t);
    const m = file.measures.pce_core;
    for (const [s, k] of [[{ weight: "spending", show: "share" }, "shares"], [{ weight: "equal", show: "share" }, "counts"], [{ weight: "spending", show: "contribution" }, "contrib"], [{ weight: "equal", show: "contribution" }, "contribCount"]]) {
      const own = breadth.customShares(csv, "pce_core", t, breadth.customKind(s));
      const last = breadth.rows(m, T).find((r) => r.month === m.as_of);
      assert.equal(own[m.as_of], last[k][i], `${t} ${k}`);
    }
  }
});

test("titles, readings, notes and the CSV follow the settings", () => {
  const m = file.measures.pce_core;
  const s = { weight: "equal", show: "contribution" };
  assert.match(breadth.viewTitle(m, "above", T, null, s), /^Core PCE: contribution to y\/y of categories with y\/y above 3%, 5% and 7%, counted equally$/);
  assert.match(breadth.viewTitle(m, "above", T, null, { weight: "equal", show: "share" }), /^Core PCE: share of categories with y\/y inflation above/);
  const text = breadth.viewReading(m, T, "above", "2000-01", "9999-12", null, s).join(" ");
  assert.match(text, /^In October 2026, categories with core PCE y\/y above 3% contributed \d+\.\d pp to its y\/y, counting each category equally\./);
  assert.match(breadth.viewNote("above", s), /Counted equally/);
  const span = { id: "all", from: "2000-01", to: "9999-12" };
  const t = breadthAbove(m, T, span, null, s);
  assert.equal(t.name, "breadth-contribution-pce-core-counted-all");
  assert.equal(t.columns[1], "contribution of categories with y/y above 3%, pp (counted equally)");
  assert.deepEqual(t.rows.find((r) => r[0] === m.as_of).slice(1), breadth.rows(m, T).find((r) => r.month === m.as_of).contribCount);
});
