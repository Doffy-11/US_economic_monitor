import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as view from "../src/lib/breakdown-view.js";

const file = readJson("pce_breakdown.json");
const data = { ...file, rows: file.rows.map(({ recent, yearly, ...row }) => row) };
const idx = view.index(data.rows);
const base = Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, v.fallback]));

test("the tree: 334 rows, 222 at the lowest level, PCE at the top", () => {
  assert.equal(data.rows.length, 334);
  assert.equal(data.rows.filter((r) => !idx.kids.has(r.id)).length, 222);
  assert.deepEqual(idx.kids.get("1"), ["73", "371", "374"]);
  assert.deepEqual(idx.kids.get("374"), ["375", "153", "xh"]);
  assert.deepEqual(view.trail(idx, "116"), ["PCE", "Energy", "Gasoline and other energy goods", "Motor vehicle fuels, lubricants, and fluids", "Lubricants and fluids"]);
});

test("nested: the start row and the children of open rows, in BEA order", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "1"));
  assert.deepEqual(rows.map((r) => [r.row.id, r.level]), [["1", 0], ["73", 1], ["371", 1], ["113", 2], ["169", 2], ["374", 1], ["375", 2], ["153", 2], ["xh", 2]]);
  const all = view.visible(data, idx, base, view.allOpen(idx, "1"));
  assert.equal(all.length, 334);
  const energy = view.visible(data, idx, { ...base, from: "371" }, view.allOpen(idx, "371"));
  assert.deepEqual(energy.map((r) => r.row.id), ["371", "113", "114", "115", "116", "117", "118", "119", "169", "170", "171"]);
});

test("ranked: the lowest-level rows under the start row, sorted, with the pipeline's numbers", () => {
  const s = { ...base, layout: "ranked", order: "rate", from: "375", rate: "6m" };
  const rows = view.visible(data, idx, s, new Set());
  assert.ok(rows.length > 50 && rows.every((r) => !idx.kids.has(r.row.id)));
  const rates = rows.map((r) => r.row.rate["6m"] ?? -Infinity);
  assert.deepEqual(rates, [...rates].sort((a, b) => b - a));
  const bars = view.visible(data, idx, { ...s, order: "bar" }, new Set()).map((r) => Math.abs(r.row.above["6m"] ?? 0));
  assert.deepEqual(bars, [...bars].sort((a, b) => b - a));
  const csv = view.table(data, rows, s);
  const source = Object.fromEntries(file.rows.map((r) => [r.id, r]));
  for (const r of csv.rows) assert.deepEqual([r[5], r[6], r[7]], [source[r[0]].rate["6m"], source[r[0]].normals["6m"], source[r[0]].above["6m"]]);
});

test("search keeps the matches and the way to them", () => {
  const rows = view.visible(data, idx, base, new Set(), "eggs");
  assert.deepEqual(rows.map((r) => r.row.name), ["PCE", "Food and drink at home", "Food and nonalcoholic beverages purchased for off-premises consumption", "Food purchased for off-premises consumption", "Milk, dairy products, and eggs", "Eggs"]);
  assert.equal(view.visible(data, idx, base, new Set(), "153").at(-1).row.name, "Housing");
});

test("by month colours: above or below the row's own normal, nothing near it", () => {
  assert.equal(view.tone(3.0, 2.0, "yy"), "above");
  assert.equal(view.tone(1.4, 2.0, "yy"), "below");
  assert.equal(view.tone(2.3, 2.0, "yy"), "");
  assert.equal(view.tone(0.3, 0.17, "mm"), "above");
  assert.equal(view.tone(null, 2.0, "yy"), "");
});

test("the latest reading follows the settings and states facts", () => {
  const text = view.reading(data, idx, base).join(" ");
  assert.match(text, /^In October 2026, PCE prices rose 3\.8% \(y\/y\); the 2016 to 2019 normal is 1\.6%\. By part, food and drink at home contributed, above its own normal, [+−]\d\.\d\d; energy .*; core PCE .* percentage points of PCE\.$/);
  assert.match(view.reading(data, idx, { ...base, from: "371", bar: "difference" }).join(" "), /^In October 2026, energy prices rose 22\.5% \(y\/y\)/);
  assert.doesNotMatch(text, /strong|weak|hot|cool|worr|good|bad/i);
});
