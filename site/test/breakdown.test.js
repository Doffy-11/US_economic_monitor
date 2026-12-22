import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as view from "../src/lib/breakdown-view.js";

const file = readJson("pce_breakdown.json");
const data = { ...file, rows: file.rows.map(({ recent, ...row }) => row) };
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
  const bars = view.visible(data, idx, { ...s, order: "bar" }, new Set()).map((r) => Math.abs(r.row.contribution["6m"] ?? 0));
  assert.deepEqual(bars, [...bars].sort((a, b) => b - a));
  const csv = view.table(data, rows, s);
  const source = Object.fromEntries(file.rows.map((r) => [r.id, r]));
  assert.deepEqual(csv.columns.slice(5, 7), ["6m ann.", "Contribution, pp"]);
  for (const r of csv.rows) assert.deepEqual([r[5], r[6]], [source[r[0]].rate["6m"], source[r[0]].contribution["6m"]]);
});

test("search keeps the matches and the way to them", () => {
  const rows = view.visible(data, idx, base, new Set(), "eggs");
  assert.deepEqual(rows.map((r) => r.row.name), ["PCE", "Food and drink at home", "Food and nonalcoholic beverages purchased for off-premises consumption", "Food purchased for off-premises consumption", "Milk, dairy products, and eggs", "Eggs"]);
  assert.equal(view.visible(data, idx, base, new Set(), "153").at(-1).row.name, "Housing");
});

test("by month colours: above the 2% reference for the rate, falling, or nothing", () => {
  // the reference comes from the pipeline: 2% a year, and for m/m its monthly pace
  assert.equal(file.goal, 2);
  for (const key of ["yy", "6m", "3m"]) assert.equal(file.reference[key], 2);
  assert.ok(Math.abs((1 + file.reference.mm / 100) ** 12 - 1.02) < 1e-5);
  assert.equal(file.reference.mm.toFixed(2), "0.17");
  assert.equal(view.tone(2.1, 2), "above");
  assert.equal(view.tone(2, 2), "");
  assert.equal(view.tone(0.5, 2), "");
  assert.equal(view.tone(0, 2), "");
  assert.equal(view.tone(-0.1, 2), "falling");
  assert.equal(view.tone(0.18, file.reference.mm), "above");
  assert.equal(view.tone(0.16, file.reference.mm), "");
  assert.equal(view.tone(null, 2), "");
  assert.deepEqual(view.legend(file, "mm"), { above: "Prices rising above 0.17% m/m, the monthly pace of 2% a year", falling: "Prices falling", between: "No colour: in between" });
  assert.equal(view.legend(file, "yy").above, "Prices rising above 2%");
  assert.equal(view.referenceLabel(file, "mm"), "2% a year");
  assert.equal(view.referenceLabel(file, "3m"), "2%");
});

test("the latest reading follows the settings and states facts", () => {
  const text = view.reading(data, idx, base).join(" ");
  assert.match(text, /^In October 2026, PCE prices rose 3\.8% \(y\/y\)\. By part, food and drink at home contributed [+−]\d\.\d\d; energy .*; core PCE .* percentage points of PCE\.$/);
  assert.match(view.reading(data, idx, { ...base, from: "371", bar: "change" }).join(" "), /^In October 2026, energy prices rose 22\.5% \(y\/y\)\. By part, .* contributed, compared with last month, /);
  assert.doesNotMatch(text, /normal/i);
  assert.doesNotMatch(text, /strong|weak|hot|cool|worr|good|bad/i);
});

const historyFile = readJson("pce_breakdown_history.json");
const historyOf = (id) => ({ months: historyFile.months, ...historyFile.rows[id] });

test("the panel follows the table's rate: title, numbers, chart kind and 2% line, for all four rates", () => {
  const row = idx.byId.get("153");
  for (const key of Object.keys(view.RATES)) {
    const s = { ...base, rate: key };
    const m = view.panel(data, row, historyOf("153"), s, view.defaultRange(key));
    assert.equal(m.title, `Housing: ${view.RATES[key]}`);
    assert.equal(m.kind, key === "mm" ? "columns" : "line");
    assert.equal(m.reference, file.reference[key]);
    assert.equal(m.referenceLabel, key === "mm" ? "2% a year" : "2%");
    assert.equal(m.from, key === "mm" ? "2024-11" : "2021-11");
    const last = m.points.at(-1);
    assert.equal(last.month, file.as_of);
    assert.equal(last.value, Number(row.rate[key].toFixed(3)));
    assert.ok(m.points.every((p) => p.month >= m.from));
  }
});

test("panel periods and the compared row", () => {
  const months = historyFile.months;
  assert.equal(view.rangeStart("2016", months), "2016-01");
  assert.deepEqual(view.RANGES.map(([v]) => v), ["2y", "5y", "2016", "all"]);
  assert.equal(view.rangeStart("all", months), months[0]);
  assert.equal(view.compareWith(idx, "153", "core").id, "374");
  assert.equal(view.compareWith(idx, "153", "parent").id, "374");
  assert.equal(view.compareWith(idx, "374", "core"), null);
  assert.equal(view.compareWith(idx, "116", "parent").id, "114");
  assert.equal(view.compareWith(idx, "116", "none"), null);
  const m = view.panel(data, idx.byId.get("116"), historyOf("116"), base, "all", idx.byId.get("374"), historyOf("374"));
  assert.equal(m.compare.name, "Core PCE");
  assert.equal(m.compare.points.at(-1).value, Number(idx.byId.get("374").rate.yy.toFixed(3)));
});

test("largest parts follow the bar setting; change from last month can sort", () => {
  for (const bar of Object.keys(view.BARS)) {
    const s = { ...base, bar, rate: "3m" };
    const parts = view.parts(idx, "xh", s);
    assert.ok(parts.length <= 6 && parts.length > 0);
    const sizes = parts.map((p) => Math.abs(p[bar]["3m"] ?? 0));
    assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a));
  }
  const ranked = view.visible(data, idx, { ...base, layout: "ranked", order: "change", rate: "mm" }, new Set()).map((r) => Math.abs(r.row.change.mm ?? 0));
  assert.deepEqual(ranked, [...ranked].sort((a, b) => b - a));
});

test("the CSV carries the source and release date", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "1"));
  const t = view.table(data, rows, base, { release: "2026-11-25" });
  assert.deepEqual(t.columns.slice(-3), ["month", "source", "release"]);
  assert.deepEqual(t.rows[0].slice(-3), [file.as_of, "U.S. Bureau of Economic Analysis, Tables 2.4.4U and 2.4.5U; our calculation", "2026-11-25"]);
});
