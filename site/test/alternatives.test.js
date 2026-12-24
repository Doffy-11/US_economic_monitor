import assert from "node:assert/strict";
import test from "node:test";

import { measures } from "../src/lib/measures-data.js";
import { readJson } from "../src/lib/data.js";
import { compareView } from "../src/lib/alternatives-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { rateOf, shift } from "../src/lib/format.js";

const alt = compareView(COMPARE.inflation);
const { file: data, held } = measures();
const customData = readJson("pce_custom.json");
const row = (id) => alt.rows(data).find((r) => r.id === id);
// equal as shown on the page, and within the export's eight decimals
const same = (a, b, k) => rateOf(k, a) === rateOf(k, b) && Math.abs(a - b) < 1e-6;

// Make your own must give the pipeline's numbers (AGENTS.md rule 9).
for (const [name, outs, id] of [
  ["nothing left out is published PCE", [], "pce"],
  ["food and energy out is published core PCE", ["73", "371"], "core"],
  ["core excluding housing", ["73", "371", "153"], "core_ex_housing"],
  ["core excluding health care", ["73", "371", "172"], "core_ex_health"],
  ["core excluding housing and health care", ["73", "371", "153", "172"], "core_ex_both"],
  ["food out is published PCE excluding food", ["73"], "ex_food"],
  ["energy out is published PCE excluding energy", ["371"], "ex_energy"],
]) {
  test(`make your own: ${name}`, () => {
    const mine = alt.custom(customData, new Set(outs));
    const pipe = row(id);
    for (const key of ["mm", "3m", "6m", "yy"])
      assert.ok(
        same(mine.rate[key], pipe.rate[key], key),
        `${id} ${key}: ${mine.rate[key]} vs ${pipe.rate[key]}`,
      );
  });
}

test("the starting point follows food and energy", () => {
  assert.deepEqual(alt.baseFor(customData, new Set()), { base: "1", rest: [] });
  assert.deepEqual(alt.baseFor(customData, new Set(["73", "153"])), { base: "372", rest: ["153"] });
  assert.deepEqual(alt.baseFor(customData, new Set(["371", "73", "172"])), { base: "374", rest: ["172"] });
});

test("a Less: line enters with a negative share", () => {
  assert.equal(customData.signs["149"], -1);
  assert.equal(customData.signs["338"], -1);
  const out = alt.custom(customData, new Set(["149"]));
  assert.ok(Number.isFinite(out.rate.yy));
});

test("every measure in its section and group; empty sections hidden; a column heading sorts, fastest first", () => {
  assert.equal(alt.rows(data).length, 168);
  assert.deepEqual(
    alt.sections(data).map((x) => x.label),
    [
      "PCE",
      "CPI",
      "Producer prices (PPI)",
      "Import prices",
      "GDP prices (quarterly)",
      "Inflation expectations",
    ],
  );
  assert.deepEqual(Object.values(alt.RATES), ["m/m", "3m ann.", "6m ann.", "y/y"]);
  assert.deepEqual(
    alt.sorted(data, "groups").map((r) => r.id),
    alt.rows(data).map((r) => r.id),
  );
  for (const key of Object.keys(alt.RATES)) {
    // missing values sort last
    const v = alt.sorted(data, key).map((r) => r.rate[key] ?? -Infinity);
    assert.deepEqual(
      v,
      [...v].sort((a, b) => b - a),
      key,
    );
  }
});

test("the CSV holds the rows in the order shown, at all four rates, with source and release", () => {
  const shown = alt.sorted(data, "3m");
  const t = alt.table(data, shown, { release: "2026-11-25" });
  assert.deepEqual(t.columns, [
    "group",
    "measure",
    "explanation",
    "m/m",
    "3m ann.",
    "6m ann.",
    "y/y",
    "month",
    "status",
    "source",
    "release",
    "units",
    "credit (third-party data, not under our CC BY license)",
  ]);
  assert.deepEqual(
    t.rows.map((r) => r[1]),
    shown.filter((r) => r.download !== false).map((r) => r.name),
  );
  assert.deepEqual(
    t.rows[0].slice(3, 7),
    Object.keys(alt.RATES).map((k) => shown[0].rate[k]),
  );
  assert.equal(t.rows[0][t.columns.indexOf("release")], "2026-11-25");
});

test("the median and trimmed mean say they cover all of PCE, and the trims are the Dallas Fed's", () => {
  assert.equal(row("median").name, "Median PCE, all items");
  assert.equal(row("trimmed").name, "Trimmed-mean PCE, all items");
  for (const id of ["median", "trimmed"])
    assert.match(row(id).explain, /all PCE( spending)?, including food and energy/);
  assert.deepEqual(data.middle, { components: 177, trims: [24, 31] });
});

test("no 2016–2019 normal is left in the data the pages read", () => {
  const breakdownFile = readJson("pce_breakdown.json");
  for (const f of [data, breakdownFile]) {
    assert.ok(!("normal_years" in f) && !("near" in f));
    for (const r of f.rows ?? alt.rows(f))
      for (const k of ["normal", "normals", "above", "difference"]) assert.ok(!(k in r), `${r.id} ${k}`);
  }
  assert.ok(!("normal_months" in customData));
  assert.equal(data.goal, 2);
});

const altHistory = alt.withHeld(readJson("pce_alternatives_history.json"), held);

test("any month: values come from the history; the latest month equals the page's", () => {
  // each measure at its own latest month (CPI, PCE, PPI and GDP are released apart)
  for (const page of alt.rows(data)) {
    const r = alt.atMonth(data, altHistory, page.as_of).find((x) => x.id === page.id);
    for (const k of Object.keys(alt.RATES))
      assert.ok(
        page.rate[k] === null ? r.rate[k] === null : Math.abs(r.rate[k] - page.rate[k]) <= 5.1e-4,
        `${page.id} ${k}`,
      );
  }
  const older = alt.atMonth(data, altHistory, "2020-04");
  const i = altHistory.months.indexOf("2020-04");
  assert.equal(older.find((r) => r.id === "core").rate.yy, altHistory.rows.core.yy[i]);
  assert.deepEqual(alt.monthValues(altHistory, "pce", "mm", ["2020-03", "2020-04"]), [
    altHistory.rows.pce.mm[i - 1],
    altHistory.rows.pce.mm[i],
  ]);
});

test("sorting: by group, by latest release (most recent index first), by a column", () => {
  const list = [
    { id: "a", family: "pce", rate: { yy: 1 } },
    { id: "b", family: "cpi", rate: { yy: 3 } },
    { id: "c", family: "pce", rate: { yy: 2 } },
  ];
  const released = { pce: "2026-11-25", cpi: "2026-12-10" };
  assert.deepEqual(
    alt.sorted(data, "groups", list).map((r) => r.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    alt.sorted(data, "release", list, released).map((r) => r.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    alt.sorted(data, "yy", list).map((r) => r.id),
    ["b", "c", "a"],
  );
});

test("a missing value says why", () => {
  const name = (m) => ({ "2025-10": "Oct 2025", "2026-10": "Oct 2026" })[m] ?? m;
  const unpublished = { cpi: { "2025-10": "Not available because of X" } };
  const cpi = { family: "cpi" };
  assert.equal(alt.reason(cpi, "2025-10", "mm", unpublished, name), "not available because of X");
  assert.equal(
    alt.reason(cpi, "2026-10", "yy", unpublished, name),
    "requires data for Oct 2025, which are not available because of X",
  );
  assert.equal(
    alt.reason({ family: "pce" }, "2000-01", "yy", unpublished, name, "2008-01"),
    "not available before the series starts",
  );
});

test("the CSV holds the month chosen, the average when shown, and By month's months", () => {
  const shown = alt.atMonth(data, altHistory, "2024-06");
  const t = alt.table(data, shown, { release: "r", month: "2024-06", avg: true });
  assert.equal(t.name, "inflation-measures-2024-06");
  assert.deepEqual(t.columns.slice(3, 9), [
    "m/m",
    "3m ann.",
    "6m ann.",
    "y/y",
    "average y/y 2016-2019",
    "month",
  ]);
  assert.equal(t.rows[0][7], row(shown[0].id).average);
  assert.equal(t.rows[0][8], "2024-06");
  const m = alt.monthsTable(data, shown.slice(0, 1), "mm", ["2024-05", "2024-06"], (id) =>
    alt.monthValues(altHistory, id, "mm", ["2024-05", "2024-06"]),
  );
  assert.deepEqual(m.columns.slice(2, 4), ["m/m 2024-05", "m/m 2024-06"]);
  assert.equal(rateOf("yy", row("pce").average), "1.6");
});

test("shares, quarterly series and unreleased months say why a value is missing", () => {
  const name = (m) => m;
  const share = row("pce_ge3");
  assert.equal(share.only, "yy");
  assert.equal(share.rate.mm, null);
  assert.equal(
    alt.reason(share, "2026-10", "mm", {}, name),
    "a share of spending or categories, available at y/y only",
  );
  const gdp = row("gdp_price");
  assert.equal(gdp.frequency, "quarterly");
  assert.equal(alt.reason(gdp, "2026-09", "mm", {}, name), "quarterly series, with no m/m");
  assert.equal(
    alt.reason(gdp, "2026-08", "yy", {}, name),
    "quarterly series, dated to the last month of the quarter",
  );
  assert.equal(alt.reason(row("core"), shift(row("core").as_of, 1), "yy", {}, name), "not yet released");
  // CPI y/y for Oct 2026 needs Oct 2025, never published
  assert.equal(
    alt.reason(
      row("cpi"),
      "2026-10",
      "yy",
      { cpi: { "2025-10": "Not available because of X" } },
      (m) => ({ "2025-10": "Oct 2025" })[m] ?? m,
    ),
    "requires data for Oct 2025, which are not available because of X",
  );
  const i = altHistory.months.indexOf("2026-10");
  assert.equal(altHistory.rows.cpi.yy[i], null);
});

test("latest release first: the newest month first, the group order kept within it", () => {
  const order = alt.sorted(data, "release", alt.rows(data), data.released).map((r) => r.as_of);
  assert.deepEqual(order, [...order].sort().reverse());
});

test("only gaps in the data are listed under the table", () => {
  assert.equal(alt.structural("a share of spending or categories, available at y/y only"), true);
  assert.equal(alt.structural("quarterly series, with no m/m"), true);
  assert.equal(alt.structural("requires data for Oct 2025, which are not available because of X"), false);
  assert.match(row("cpi_median").source, /BLS CPI components/);
  assert.match(row("median").source, /BEA PCE components/);
});

test("Bank and Treasury rows: as published, with units, credit and retrieval date, and a reason for each empty column", () => {
  const dallas = row("dallas_trimmed");
  assert.equal(dallas.group, "middle");
  assert.match(dallas.credit, /^Source: Federal Reserve Bank of Dallas/);
  assert.equal(dallas.rate.mm, null);
  assert.equal(
    alt.reason(dallas, dallas.as_of, "mm", {}, (m) => m),
    "not in the source's data",
  );
  assert.equal(dallas.average, null);
  const sce = row("ny_sce_1y");
  assert.equal(sce.unit, "level");
  assert.equal(sce.unit_label, "%");
  assert.match(
    sce.credit,
    /Survey of Consumer Expectations, © 2013-2026 Federal Reserve Bank of New York \(FRBNY\).*disclaims any responsibility/,
  );
  assert.equal(
    alt.reason(sce, sce.as_of, "3m", {}, (m) => m),
    "a level (%), not a rate, shown in the last column",
  );
  assert.ok(alt.structural(alt.reason(sce, sce.as_of, "3m", {}, (m) => m)));
  assert.equal(row("sf_ismi").unit_label, "index");
  assert.equal(row("sf_supply_core").unit_label, "pp");
  assert.match(row("be5y5y").credit, /Treasury.*author’s calculations/);
  for (const r of alt.rows(data).filter((x) => x.credit)) {
    assert.ok(r.retrieved && ["ok", "stale"].includes(r.status) && r.page.startsWith("https://"), r.id);
    assert.doesNotMatch(r.page, /stlouisfed|fred/i, r.id);
  }
  const t = alt.table(data, [sce], {});
  assert.equal(t.rows[0].at(-1), sce.credit);
  assert.equal(t.rows[0].at(-2), "%");
});

const heads = (lines) =>
  lines
    .filter((l) => l.kind !== "row")
    .map((l) => `${l.kind === "section" ? "" : "  "}${l.label} ${l.open ? "open" : "closed"} ${l.count}`);
const rowIds = (lines) => lines.filter((l) => l.kind === "row").map((l) => l.id);

test("first view: every main group closed, its key rows in view, and the count of all its measures", () => {
  const lines = alt.layout(data, alt.rows(data), alt.nothingOpen());
  assert.deepEqual(heads(lines), [
    "PCE closed 48",
    "CPI closed 29",
    "Producer prices (PPI) closed 15",
    "Import prices closed 2",
    "GDP prices (quarterly) closed 2",
    "Inflation expectations closed 72",
  ]);
  assert.deepEqual(rowIds(lines), [
    "pce",
    "core",
    "cpi",
    "cpi_core",
    "ppi_fd",
    "ppi_fd_core",
    "import_all",
    "import_ex_fuels",
    "gdp_price",
    "ny_sce_1y",
    "be5",
  ]);
  // import prices have no measure beyond their key rows, so there is nothing to open
  assert.deepEqual(
    lines.filter((l) => l.kind === "section" && !l.more).map((l) => l.id),
    ["imports"],
  );
  for (const [section, ids] of Object.entries(data.key_rows))
    for (const id of ids) assert.equal(alt.rows(data).find((r) => r.id === id)?.section, section, id);
});

test("an open group shows its subheadings, closed, under the key rows; no measure is lost or listed twice", () => {
  const open = alt.nothingOpen();
  open.sections.add("cpi");
  const cpi = alt.layout(data, alt.rows(data), open);
  const at = cpi.findIndex((l) => l.id === "cpi" && l.kind === "section");
  assert.deepEqual(
    cpi.slice(at + 1, at + 4).map((l) => [l.kind, l.id]),
    [
      ["row", "cpi"],
      ["row", "cpi_core"],
      ["group", "cpi_published"],
    ],
  );
  assert.ok(cpi.filter((l) => l.kind === "group").every((l) => !l.open));
  const all = alt.layout(data, alt.rows(data), alt.everythingOpen(data));
  assert.deepEqual(
    [...rowIds(all)].sort(),
    alt
      .rows(data)
      .map((r) => r.id)
      .sort(),
  );
  // a main group's count is all its measures; a subheading's, the rows listed under it
  for (const [i, l] of all.entries()) {
    const next = all.findIndex(
      (x, k) => k > i && (x.kind === "section" || (l.kind === "group" && x.kind === "group")),
    );
    if (l.kind !== "row")
      assert.equal(rowIds(all.slice(i, next < 0 ? undefined : next)).length, l.count, l.label);
  }
  // one subheading only: its measures come straight under the heading
  assert.ok(!all.some((l) => l.kind === "group" && ["ppi", "gdp"].includes(l.id)));
});

test("closing a main group keeps its subheadings as they were", () => {
  const open = alt.nothingOpen();
  open.groups.add("less");
  assert.ok(!rowIds(alt.layout(data, alt.rows(data), open)).includes("core_ex_both"));
  open.sections.add("pce");
  assert.ok(rowIds(alt.layout(data, alt.rows(data), open)).includes("core_ex_both"));
});

test("the address keeps what is open; an older address opens the view it had", () => {
  const read = (text) => alt.encodeOpen(data, alt.decodeOpen(data, text));
  for (const text of ["none", "all", "cpi.cpi_parts", "less", "expect_markets.expectations.ppi"])
    assert.equal(read(text), text);
  assert.equal(read("nonsense.imports"), "none");
  const shown = (shut, closed) =>
    rowIds(alt.layout(data, alt.rows(data), alt.openFromOld(data, shut, closed)));
  // no name in the old address: PCE and CPI open, except for their breadth shares
  const usual = shown(null, null);
  for (const r of alt.rows(data)) {
    const wanted =
      (["pce", "cpi"].includes(r.section) && !r.group.endsWith("breadth")) ||
      data.key_rows[r.section].includes(r.id);
    assert.equal(usual.includes(r.id), wanted, r.id);
  }
  assert.equal(shown("none", "none").length, alt.rows(data).length);
  assert.equal(shown("cpi.expectations.gdp.imports.pce.ppi", null).length, 11);
  assert.ok(shown("pce", null).includes("ppi_labs") && !shown("pce", null).includes("median"));
  assert.ok(!shown(null, "parts").includes("housing") && shown(null, "parts").includes("pce_ge3"));
});

test("search opens the headings that hold a match, and only those", () => {
  const lines = alt.layout(data, alt.search(data, alt.rows(data), " Median "), alt.nothingOpen(), true);
  assert.ok(rowIds(lines).includes("median") && rowIds(lines).includes("cpi_median"));
  assert.ok(lines.filter((l) => l.kind !== "row").every((l) => l.open && l.found >= 1 && l.found <= l.count));
  assert.ok(!lines.some((l) => l.id === "ppi"));
  assert.equal(alt.search(data, alt.rows(data), "no such thing").length, 0);
  assert.equal(alt.search(data, alt.rows(data), "").length, alt.rows(data).length);
});

test("sorting covers every measure, open or not", () => {
  const fast = alt.sorted(data, "yy", alt.search(data, alt.rows(data), ""));
  assert.equal(fast.length + Number(alt.leftOut("yy", alt.rows(data)).split(" ")[0]), alt.rows(data).length);
  const values = fast.map((r) => r.rate.yy ?? -Infinity);
  assert.deepEqual(
    values,
    [...values].sort((a, b) => b - a),
  );
});

test("each Fed measure sits with its subject, the Bank in its name; GDP rows name their quarter", () => {
  const at = (id) => alt.rows(data).find((r) => r.id === id);
  assert.equal(at("dallas_trimmed").section, "pce");
  assert.match(at("dallas_trimmed").name, /\(Dallas Fed\)$/);
  for (const id of ["sf_cyclical", "sf_ismi", "ny_mct"]) assert.equal(at(id).section, "pce", id);
  for (const id of ["atl_sticky", "atl_core_flexible"]) assert.equal(at(id).section, "cpi", id);
  for (const id of ["ny_sce_1y", "atl_bie", "be5"]) assert.equal(at(id).section, "expectations", id);
  assert.match(at("sf_cyclical").name, /San Francisco Fed/);
  assert.match(at("atl_sticky").name, /Atlanta Fed/);
  assert.equal(alt.quarterLabel("2026-09"), "Q3 2026");
  assert.equal(alt.quarterLabel("2026-12"), "Q4 2026");
  const gdp = alt.rows(data).filter((r) => r.section === "gdp");
  const csv = alt.table(data, gdp, {});
  const mi = csv.columns.indexOf("month");
  assert.ok(csv.rows.every((r) => /^Q[1-4] \d{4}$/.test(r[mi])));
  assert.ok(csv.rows.every((r) => /q\/q ann\./.test(r[csv.columns.indexOf("units")])));
});

test("breakevens: two decimals, the running month labeled to date", () => {
  const b = row("be5y5y");
  assert.equal(b.digits, 2);
  assert.equal(typeof b.to_date, "boolean");
  assert.equal(b.through.slice(0, 7), b.as_of); // the average runs to a day of the month shown
  assert.equal(row("be5").as_of, b.as_of);
});

test("make your own: the difference from core PCE is zero with food and energy left out, and PCE minus core with nothing out", () => {
  const core = row("core").rate;
  const both = alt.difference(alt.custom(customData, new Set(["73", "371"])).rate, core);
  for (const k of ["mm", "3m", "6m", "yy"]) assert.ok(Math.abs(both[k]) < 1e-6, k);
  const none = alt.difference(alt.custom(customData, new Set()).rate, core);
  for (const k of ["mm", "3m", "6m", "yy"])
    assert.ok(Math.abs(none[k] - (row("pce").rate[k] - core[k])) < 1e-6, k);
  assert.equal(alt.difference({ mm: null, "3m": 1, "6m": 1, yy: 1 }, core).mm, null);
});

test("an index has no place in a sort by a rate; the Philadelphia Fed survey is in no CSV", () => {
  assert.ok(!alt.sorted(data, "yy").some((r) => r.unit_label === "index"));
  const shown = alt.rows(data);
  assert.ok(shown.some((r) => r.id === "spf_cpi_1y"));
  assert.doesNotMatch(
    JSON.stringify(alt.table(data, shown, { release: "r" })),
    /Philadelphia|forecasters, /i,
  );
  assert.equal(alt.monthsTable(data, shown, "yy", ["2026-11"], () => [1]).rows.length, 163);
});

test("a survey says how often it is published where a month has no value", () => {
  assert.equal(
    alt.reason(row("sofie_5y"), "2026-09", "yy", {}, (m) => m),
    "published annually, not available for this month",
  );
});

test("a row can be read on its own: its index is known, no two rows share a name and an index, and no description needs the row above", () => {
  const list = alt.rows(data);
  assert.ok(list.every((r) => alt.indexOf(r)));
  assert.equal(new Set(list.map((r) => `${r.name} ${alt.indexOf(r)}`)).size, list.length);
  assert.deepEqual(list.filter((r) => r.name === "Energy").map(alt.indexOf), ["PCE", "CPI"]);
  for (const r of list) assert.doesNotMatch(r.explain, /^The same|\bboth\b|\babove\b(?! )/, r.id);
});
