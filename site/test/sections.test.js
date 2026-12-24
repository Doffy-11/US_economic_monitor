import assert from "node:assert/strict";
import test from "node:test";

import * as breadth from "../src/lib/breadth.js";
import { readJson } from "../src/lib/data.js";
import { longMonth } from "../src/lib/format.js";
import * as path from "../src/lib/path.js";

test("breadth facts and counts", () => {
  const file = readJson("breadth.json");
  // core and core excluding shelter for the Inflation breadth page, all items for Compare inflation measures
  assert.equal(Object.keys(file.measures).length, 6);
  assert.equal(breadth.name(file.measures.pce_all), "All-items PCE");
  assert.match(
    breadth.facts(file),
    new RegExp(
      `^Core CPI, ${longMonth(file.measures.cpi_core.as_of)}, share of core spending with 12-month change \\(y/y\\) at or above 3%, \\d+%; at or above 5%, \\d+%; at or above 7%, \\d+%\\. Core PCE, ${longMonth(file.measures.pce_core.as_of)}, share of core spending with y/y at or above`,
    ),
  );
  assert.equal(
    breadth.titles(file.thresholds).above,
    "Share of core spending with inflation at or above 3%, 5% and 7%",
  );
  for (const m of Object.values(file.measures)) {
    assert.match(
      breadth.counts(m, "buckets"),
      new RegExp(`^${breadth.name(m)}: ${m.listed} categories; ${m.with_year} used in`),
    );
    for (const r of breadth.rows(m, file.thresholds)) {
      if (r.shares[0] === null) continue;
      assert.ok(r.shares.every((v, i) => v >= 0 && v <= 100 && (i === 0 || v <= r.shares[i - 1])));
    }
  }
  for (const id of ["cpi_core", "pce_core"]) {
    const family = id.startsWith("cpi") ? "CPI" : "PCE";
    assert.match(
      breadth.largest(file.measures[id], file.measures[id].components[0]),
      new RegExp(`^Largest category: .*, \\d+% of core ${family} spending covered\\.$`),
    );
  }
  const m = {
    moves: [
      ["2024-11", "2024-10", 5, -12.3, "Owners' equivalent rent: South"],
      ["2025-11", "2025-09", 3, -23.5, null],
    ],
  };
  assert.deepEqual(breadth.moveRows(m, "2021-01"), [
    ["Nov 2024", "5%", "Owners' equivalent rent: South", "−12"],
    ["Nov 2025 (from Sep 2025)", "3%", "Several categories", "−24"],
  ]);
  assert.deepEqual(breadth.moveRows(m, "2021-01", "2025-06").length, 1);
  assert.deepEqual(breadth.moveRows(m, "2026-01"), []);
  assert.equal(
    breadth.titles(file.thresholds, 4.5).above,
    "Share of core spending with inflation at or above 3%, 5%, 7% and 4.5%",
  );
  const cov = breadth.coverageRows(
    { ...file.measures.cpi_core, top: file.measures.cpi_core.components[0] },
    file.thresholds,
    "2021-01",
  );
  assert.equal(cov[0][0], "Categories");
  assert.ok(
    cov.some(
      ([what, detail]) =>
        what === "Months for which the share is not available" && detail.includes("Oct 2025"),
    ),
  );
  assert.ok(cov.some(([what]) => what === "Largest category"));
  assert.ok(
    !breadth
      .coverageRows({ ...file.measures.cpi_core, top: null }, file.thresholds, "2019-01", "2024-12")
      .some(([what]) => what.startsWith("Months")),
  );
});

test("path facts and the negative-pace note", () => {
  const file = readJson("path.json");
  assert.match(
    path.facts(file),
    new RegExp(
      `^Core CPI, ${longMonth(file.measures.cpi_core.as_of)}: 12-month change \\(y/y\\) \\d\\.\\d%; average change from the previous month, seasonally adjusted, not annualized \\(m/m\\) over the latest 3 months −?\\d\\.\\d\\d%; constant m/m pace for a y/y of 2% 3 months ahead −?\\d\\.\\d\\d%, 6 months ahead −?\\d\\.\\d\\d% and 9 months ahead −?\\d\\.\\d\\d%\\. Core PCE, ${longMonth(file.measures.pce_core.as_of)}: y/y `,
    ),
  );
  assert.equal(
    path.negativeNote(file),
    "A negative pace means that prices would have to fall every month until the target month.",
  );
  assert.equal(path.negativeNote({ measures: { x: { required: [["2027-02", 3, 0.1, 1.2]] } } }), "");
  assert.equal(file.label, "Arithmetic scenarios, not forecasts");
});

test("no verdicts in the new sections", () => {
  const b = readJson("breadth.json");
  const p = readJson("path.json");
  const text = [
    breadth.facts(b),
    ...Object.values(breadth.titles(b.thresholds)),
    ...Object.values(b.measures).map((m) => breadth.counts(m, "faster")),
    path.facts(p),
    path.TITLES.leaving,
    path.TITLES.path,
    path.TITLES.needed(p),
    path.negativeNote(p),
    ...path.historyGaps(p).flat(),
  ].join(" ");
  assert.doesNotMatch(
    text,
    /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|likely|expect|will|forecast(?!s\b)/i,
  );
});

test("custom breadth thresholds: the fixed ones agree with the published lines", () => {
  const file = readJson("breadth.json");
  const custom = readJson("breadth_custom.json");
  assert.deepEqual(
    [custom.thresholds[0], custom.thresholds.at(-1), custom.thresholds.length],
    [file.custom_range[0], file.custom_range[1], 19],
  );
  for (const [key, m] of Object.entries(file.measures)) {
    file.thresholds.forEach((t, i) => {
      const line = breadth.customShares(custom, key, t);
      for (const [month, ...values] of m.months)
        assert.equal(line[month], values[i], `${key} ${month} above ${t}`);
    });
    for (const shares of Object.values(custom.measures[key])) {
      if (shares) assert.ok(shares.every((v, i) => v >= 0 && v <= 100 && (i === 0 || v <= shares[i - 1])));
    }
  }
  assert.equal(breadth.customShares(custom, "pce_core", 2.75), null);
});

test("how widespread: titles name the view", () => {
  const file = readJson("breadth.json");
  const m = file.measures.pce_core;
  assert.match(
    breadth.viewTitle(m, "above", file.thresholds, 4.5),
    /^Share of core PCE spending with inflation at or above 3%, 5%, 7% and 4\.5%, y\/y$/,
  );
});

test("path to 2%: with a pace set, the chart subtitle gives y/y at the end of that scenario", () => {
  assert.equal(
    path.mineLine(0.25, "2027-10", 3.1),
    "At your pace of 0.25% a month, y/y would be 3.1% in Oct 2027.",
  );
  assert.equal(path.mineLine(0.25, "2027-10", null), "");
  assert.doesNotMatch(path.mineLine(0.25, "2027-10", 3.1), /will|expect|likely|forecast(?!s)/i);
});
