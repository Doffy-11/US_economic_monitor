import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_RANGE, MIN_SPAN, RANGES, span, valid, within } from "../src/lib/ranges.js";

const FIRST = "2000-01";
const LAST = "2026-11";

test("presets end at the latest month and start no earlier than the data", () => {
  assert.deepEqual(span("1y", FIRST, LAST), { id: "1y", preset: true, from: "2025-11", to: LAST });
  assert.deepEqual(span("5y", FIRST, LAST).from, "2021-11");
  assert.deepEqual(span("all", FIRST, LAST).from, FIRST);
  assert.deepEqual(span("2019", "2020-06", LAST).from, "2020-06");
});

test("a custom span is kept, clamped to the data, and never narrower than the minimum", () => {
  assert.deepEqual(span("2019-03_2024-06", FIRST, LAST), {
    id: "2019-03_2024-06",
    preset: false,
    from: "2019-03",
    to: "2024-06",
  });
  assert.equal(span("1990-01_2030-12", FIRST, LAST).id, `${FIRST}_latest`);
  assert.equal(span("2024-01_2024-03", FIRST, LAST).id, "2024-01_2024-03");
  assert.equal(span("2026-11_2026-12", FIRST, LAST).id, "2026-10_latest");
  const n = (s) => (s.to.slice(0, 4) - s.from.slice(0, 4)) * 12 + (s.to.slice(5) - s.from.slice(5));
  for (const v of ["2024-01_2024-02", "2026-10_2026-11", "1999-01_2000-02"])
    assert.ok(n(span(v, FIRST, LAST)) >= MIN_SPAN, v);
});

test("a span ending at the latest month moves forward with new data", () => {
  assert.deepEqual(span("2019-03_2026-11", FIRST, LAST), {
    id: "2019-03_latest",
    preset: false,
    from: "2019-03",
    to: LAST,
  });
  assert.deepEqual(span("2019-03_latest", FIRST, "2027-02"), {
    id: "2019-03_latest",
    preset: false,
    from: "2019-03",
    to: "2027-02",
  });
  assert.equal(span("2026-06_latest", FIRST, LAST).id, "2026-06_latest");
  assert.equal(valid("latest_2020-01"), false);
});

test("anything else in the address falls back to the default", () => {
  for (const v of [null, "", "3y", "2024-13_2025-01", "2025-01_2024-01", "2024-01-2025-01", "<b>"]) {
    assert.equal(valid(v), false, String(v));
    assert.equal(span(v, FIRST, LAST).id, DEFAULT_RANGE);
  }
});

test("the month filter includes both ends", () => {
  const keep = within(span("2020-01_2021-01", FIRST, LAST));
  assert.deepEqual(["2019-12", "2020-01", "2021-01", "2021-02"].map(keep), [false, true, true, false]);
});

test("one set of periods everywhere, five years by default; the panels' old periods still open", () => {
  assert.deepEqual(
    RANGES.map((r) => r.label),
    ["1 year", "5 years", "Since 2019", "All"],
  );
  assert.equal(DEFAULT_RANGE, "5y");
  // the panels' "2 years" was 24 columns, and "Since 2016" began in January 2016
  assert.deepEqual(span("2y", FIRST, LAST), {
    id: "2024-12_latest",
    preset: false,
    from: "2024-12",
    to: LAST,
  });
  assert.deepEqual(span("2016", FIRST, LAST), {
    id: "2016-01_latest",
    preset: false,
    from: "2016-01",
    to: LAST,
  });
});
