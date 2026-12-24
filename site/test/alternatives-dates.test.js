// Compare inflation measures: the month, quarter and status of each value; what a sort by a rate
// ranks; and downloads that say what the table shows.
import assert from "node:assert/strict";
import test from "node:test";

import { compareView } from "../src/lib/alternatives-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { readJson } from "../src/lib/data.js";
import { shift, shortMonth } from "../src/lib/format.js";
import { measures } from "../src/lib/measures-data.js";

const alt = compareView(COMPARE.inflation);
const { file: data, held } = measures();
const history = alt.withHeld(readJson("pce_alternatives_history.json"), held);
const all = alt.rows(data);
const at = (id, month) => alt.atMonth(data, history, month).find((r) => r.id === id);
const latest = (id) => all.find((r) => r.id === id);
// breakevens run "to date" until the last weekday of their month
const TO_DATE = latest("be5").to_date ? "to date" : "";
const col = (t, name) => t.columns.findIndex((c) => c.startsWith(name));

test("a value names its month, or its quarter; no value is a dash, with the row's latest month when its data end earlier", () => {
  assert.deepEqual(alt.dated(at("cpi", "2026-11"), "2026-11"), {
    month: "2026-11",
    text: "Nov 26",
    status: "",
    latest: "",
  });
  assert.deepEqual(alt.dated(at("gdp_price", "2026-09"), "2026-09"), {
    month: "Q3 2026",
    text: "Q3 2026",
    status: "",
    latest: "",
  });
  const quarter = latest("gdp_price").as_of;
  assert.deepEqual(alt.dated(at("gdp_price", shift(quarter, 1)), shift(quarter, 1)), {
    month: null,
    text: "–",
    status: "",
    latest: `latest ${alt.quarterLabel(quarter)}`,
  });
  // the month after the latest PCE: a dash that names the latest
  const pce = latest("core").as_of;
  assert.deepEqual(alt.dated(at("core", shift(pce, 1)), shift(pce, 1)), {
    month: null,
    text: "–",
    status: "",
    latest: `latest ${shortMonth(pce)}`,
  });
  // a month never published, or before the series starts, is no reason to name a later one
  for (const [id, m] of [
    ["cpi", "2025-10"],
    ["core", "1950-01"],
    ["gdp_price", "2026-08"],
  ])
    assert.deepEqual(alt.dated(at(id, m), m), { month: null, text: "–", status: "", latest: "" }, id);
  assert.equal(alt.dated(latest("gdp_price")).text, alt.quarterLabel(quarter));
});

test("'to date' and 'preliminary' stay with the value, whichever month is chosen", () => {
  const m = latest("be5").as_of;
  assert.equal(alt.dated(latest("be5")).status, TO_DATE);
  assert.equal(alt.dated(at("be5", m), m).status, TO_DATE);
  assert.equal(alt.dated(at("be5", shift(m, -1)), shift(m, -1)).status, "");
  const mich = latest("mich_1y").as_of;
  const early = { ...at("mich_1y", mich), preliminary: true };
  assert.equal(alt.dated(early, mich).status, "preliminary");
  assert.equal(alt.statusAt(early, shift(mich, -1)), "");
});

test("a sort by a rate ranks inflation rates only, the Banks' own included", () => {
  for (const key of Object.keys(alt.RATES)) {
    const got = alt.sorted(data, key);
    assert.ok(
      got.every(
        (r) => r.section !== "expectations" && r.unit !== "share" && !["index", "pp"].includes(r.unit_label),
      ),
      key,
    );
    for (const id of ["ny_mct", "dallas_trimmed", "sf_cyclical", "atl_core_sticky", "gdp_price", "ppi_fd"])
      assert.ok(
        got.some((r) => r.id === id),
        `${key} ${id}`,
      );
    assert.equal(got.length, 63);
  }
  assert.notEqual(alt.sorted(data, "yy")[0].unit, "share");
  assert.equal(
    alt.leftOut("yy", all),
    "105 are not sorted, because they are not inflation rates: 24 shares, 1 index, 8 contributions in percentage points and 72 expectations.",
  );
  assert.equal(
    alt.leftOut(
      "yy",
      all.filter((r) => r.id === "sf_ismi"),
    ),
    "1 is not sorted, because it is not an inflation rate: 1 index.",
  );
  assert.equal(alt.leftOut("groups", all), "");
  assert.equal(alt.leftOut("release", all), "");
});

test("Rates as a file: no quarter where there is no quarterly value, a status, and the latest month the table shows", () => {
  const month = shift(latest("gdp_price").as_of, 1); // no quarter ends in it
  const rows = alt
    .atMonth(data, history, month)
    .filter((r) => ["gdp_price", "core", "cpi", "be5"].includes(r.id));
  const t = alt.table(data, rows, { month });
  const line = (name) => t.rows.find((r) => r[1] === latest(name).name);
  assert.equal(line("gdp_price")[col(t, "month")], null);
  assert.equal(line("gdp_price")[col(t, "latest month")], alt.quarterLabel(latest("gdp_price").as_of));
  const pce = latest("core").as_of;
  for (const id of ["core", "cpi"]) {
    const last = latest(id).as_of;
    assert.deepEqual(
      [line(id)[col(t, "month")], line(id)[col(t, "latest month")]],
      last < month ? [null, last] : [month, null],
      id,
    );
  }
  const ahead = alt
    .table(data, alt.atMonth(data, history, shift(pce, 1)), { month: shift(pce, 1) })
    .rows.find((r) => r[1] === latest("core").name);
  assert.deepEqual([ahead[col(t, "month")], ahead[col(t, "latest month")]], [null, pce]);
  const now = alt.table(data, all, {});
  const st = col(now, "status");
  assert.equal(now.rows.find((r) => r[1] === latest("be5").name)[st], TO_DATE);
  assert.ok(now.rows.every((r) => ["", "to date", "preliminary"].includes(r[st])));
});

test("By month as a file: status, units and the average when it is on show", () => {
  const last = latest("be5").as_of;
  const months = [shift(last, -1), last];
  const t = alt.monthsTable(data, all, "yy", months, (id) => alt.monthValues(history, id, "yy", months), {
    avg: true,
  });
  const line = (id) => t.rows.find((r) => r[1] === latest(id).name);
  if (TO_DATE) {
    assert.equal(line("be5")[col(t, "status")], "to date");
    assert.equal(line("be5")[col(t, "month of the status")], last);
  }
  assert.equal(line("cpi")[col(t, "status")], "");
  assert.equal(line("pce")[col(t, "average y/y")], latest("pce").average);
  assert.equal(line("sf_supply_core")[col(t, "units")], "pp");
  // no month that is still running or preliminary in this period
  const before = alt.monthsTable(data, all, "yy", ["2026-08"], () => [1], {});
  assert.ok(before.rows.every((r) => r[col(before, "status")] === ""));
  assert.equal(col(before, "average"), -1);
});
