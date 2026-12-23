import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as alt from "../src/lib/alternatives-view.js";
import { rateOf } from "../src/lib/format.js";

const data = readJson("pce_alternatives.json");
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
    for (const key of ["mm", "3m", "6m", "yy"]) assert.ok(same(mine.rate[key], pipe.rate[key], key), `${id} ${key}: ${mine.rate[key]} vs ${pipe.rate[key]}`);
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
  assert.equal(alt.rows(data).length, 101);
  assert.deepEqual(alt.sections(data).map((x) => x.label), ["PCE", "CPI", "Producer prices (PPI)", "Import prices", "GDP prices (quarterly)", "Inflation expectations"]);
  assert.deepEqual(Object.values(alt.RATES), ["m/m", "3m ann.", "6m ann.", "y/y"]);
  assert.deepEqual(alt.sorted(data, "groups").map((r) => r.id), alt.rows(data).map((r) => r.id));
  for (const key of Object.keys(alt.RATES)) {
    // missing values sort last
    const v = alt.sorted(data, key).map((r) => r.rate[key] ?? -Infinity);
    assert.deepEqual(v, [...v].sort((a, b) => b - a), key);
  }
});

test("the CSV holds the rows in the order shown, at all four rates, with source and release", () => {
  const shown = alt.sorted(data, "3m");
  const t = alt.table(data, shown, { release: "2026-11-25" });
  assert.deepEqual(t.columns, ["group", "measure", "explanation", "m/m", "3m ann.", "6m ann.", "y/y", "month", "source", "release", "units", "credit (third-party data, not under our CC BY license)"]);
  assert.deepEqual(t.rows.map((r) => r[1]), shown.map((r) => r.name));
  assert.deepEqual(t.rows[0].slice(3, 7), Object.keys(alt.RATES).map((k) => shown[0].rate[k]));
  assert.equal(t.rows[0][t.columns.indexOf("release")], "2026-11-25");
});

test("the median and trimmed mean say they cover all of PCE, and the trims are the Dallas Fed's", () => {
  assert.equal(row("median").name, "Median PCE, all items");
  assert.equal(row("trimmed").name, "Trimmed-mean PCE, all items");
  for (const id of ["median", "trimmed"]) assert.match(row(id).explain, /all PCE( spending)?, food and energy included/);
  assert.deepEqual(data.middle, { components: 177, trims: [24, 31] });
});

test("no 2016–2019 normal is left in the data the pages read", () => {
  const breakdownFile = readJson("pce_breakdown.json");
  for (const f of [data, breakdownFile]) {
    assert.ok(!("normal_years" in f) && !("near" in f));
    for (const r of f.rows ?? alt.rows(f)) for (const k of ["normal", "normals", "above", "difference"]) assert.ok(!(k in r), `${r.id} ${k}`);
  }
  assert.ok(!("normal_months" in customData));
  assert.equal(data.goal, 2);
});

const altHistory = readJson("pce_alternatives_history.json");

test("any month: values come from the history; the latest month equals the page's", () => {
  // each measure at its own latest month (CPI, PCE, PPI and GDP are released apart)
  for (const page of alt.rows(data)) {
    const r = alt.atMonth(data, altHistory, page.as_of).find((x) => x.id === page.id);
    for (const k of Object.keys(alt.RATES)) assert.ok(page.rate[k] === null ? r.rate[k] === null : Math.abs(r.rate[k] - page.rate[k]) <= 5.1e-4, `${page.id} ${k}`);
  }
  const older = alt.atMonth(data, altHistory, "2020-04");
  const i = altHistory.months.indexOf("2020-04");
  assert.equal(older.find((r) => r.id === "core").rate.yy, altHistory.rows.core.yy[i]);
  assert.deepEqual(alt.monthValues(altHistory, "pce", "mm", ["2020-03", "2020-04"]), [altHistory.rows.pce.mm[i - 1], altHistory.rows.pce.mm[i]]);
});

test("sorting: by group, by latest release (most recent index first), by a column", () => {
  const list = [{ id: "a", family: "pce", rate: { yy: 1 } }, { id: "b", family: "cpi", rate: { yy: 3 } }, { id: "c", family: "pce", rate: { yy: 2 } }];
  const released = { pce: "2026-11-25", cpi: "2026-12-10" };
  assert.deepEqual(alt.sorted(data, "groups", list).map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(alt.sorted(data, "release", list, released).map((r) => r.id), ["b", "a", "c"]);
  assert.deepEqual(alt.sorted(data, "yy", list).map((r) => r.id), ["b", "c", "a"]);
});

test("a missing value says why", () => {
  const name = (m) => ({ "2025-10": "Oct 2025", "2026-10": "Oct 2026" })[m] ?? m;
  const unpublished = { cpi: { "2025-10": "Not published" } };
  const cpi = { family: "cpi" };
  assert.equal(alt.reason(cpi, "2025-10", "mm", unpublished, name), "Oct 2025 not published");
  assert.equal(alt.reason(cpi, "2026-10", "yy", unpublished, name), "needs Oct 2025, not published");
  assert.equal(alt.reason({ family: "pce" }, "2000-01", "yy", unpublished, name, "2008-01"), "before the series starts");
});

test("the CSV holds the month chosen, the average when shown, and By month's months", () => {
  const shown = alt.atMonth(data, altHistory, "2024-06");
  const t = alt.table(data, shown, { release: "r", month: "2024-06", avg: true });
  assert.equal(t.name, "inflation-measures-2024-06");
  assert.deepEqual(t.columns.slice(3, 9), ["m/m", "3m ann.", "6m ann.", "y/y", "average y/y 2016-2019", "month"]);
  assert.equal(t.rows[0][7], row(shown[0].id).average);
  assert.equal(t.rows[0][8], "2024-06");
  const m = alt.monthsTable(shown.slice(0, 1), "mm", ["2024-05", "2024-06"], (id) => alt.monthValues(altHistory, id, "mm", ["2024-05", "2024-06"]));
  assert.deepEqual(m.columns.slice(2, 4), ["m/m 2024-05", "m/m 2024-06"]);
  assert.equal(rateOf("yy", row("pce").average), "1.6");
});

test("shares, quarterly series and unreleased months say why a value is missing", () => {
  const name = (m) => m;
  const share = row("pce_ge3");
  assert.equal(share.only, "yy");
  assert.equal(share.rate.mm, null);
  assert.equal(alt.reason(share, "2026-10", "mm", {}, name), "a share of spending or categories, on y/y only");
  const gdp = row("gdp_price");
  assert.equal(gdp.frequency, "quarterly");
  assert.equal(alt.reason(gdp, "2026-09", "mm", {}, name), "quarterly series: no m/m");
  assert.equal(alt.reason(gdp, "2026-08", "yy", {}, name), "quarterly series: values at quarter ends");
  assert.equal(alt.reason(row("core"), "2026-11", "yy", {}, name), "not yet released");
  // CPI y/y for Oct 2026 needs Oct 2025, never published
  assert.equal(alt.reason(row("cpi"), "2026-10", "yy", { cpi: { "2025-10": "x" } }, (m) => ({ "2025-10": "Oct 2025" })[m] ?? m), "needs Oct 2025, not published");
  const i = altHistory.months.indexOf("2026-10");
  assert.equal(altHistory.rows.cpi.yy[i], null);
});

test("latest release first: the newest month first, the group order kept within it", () => {
  const order = alt.sorted(data, "release", alt.rows(data), data.released).map((r) => r.as_of);
  assert.deepEqual(order, [...order].sort().reverse());
});

test("only gaps in the data are listed under the table", () => {
  assert.equal(alt.structural("a share of spending or categories, on y/y only"), true);
  assert.equal(alt.structural("quarterly series: no m/m"), true);
  assert.equal(alt.structural("needs Oct 2025, not published"), false);
  assert.match(row("cpi_median").source, /BLS CPI components/);
  assert.match(row("median").source, /BEA PCE components/);
});

test("Bank and Treasury rows: as published, with units, credit and retrieval date, and a reason for each empty column", () => {
  const dallas = row("dallas_trimmed");
  assert.equal(dallas.group, "middle");
  assert.match(dallas.credit, /^Source: Federal Reserve Bank of Dallas/);
  assert.equal(dallas.rate.mm, null);
  assert.equal(alt.reason(dallas, dallas.as_of, "mm", {}, (m) => m), "not in the source's data");
  assert.equal(dallas.average, null);
  const sce = row("ny_sce_1y");
  assert.equal(sce.unit, "level");
  assert.equal(sce.unit_label, "%");
  assert.match(sce.credit, /Survey of Consumer Expectations, © 2013-2026 Federal Reserve Bank of New York \(FRBNY\).*disclaims any responsibility/);
  assert.equal(alt.reason(sce, sce.as_of, "3m", {}, (m) => m), "a level (%), not a rate: shown in the last column");
  assert.ok(alt.structural(alt.reason(sce, sce.as_of, "3m", {}, (m) => m)));
  assert.equal(row("sf_ismi").unit_label, "index");
  assert.equal(row("sf_supply_core").unit_label, "pp");
  assert.match(row("be5y5y").credit, /Treasury.*our calculation/);
  for (const r of alt.rows(data).filter((x) => x.credit)) {
    assert.ok(r.retrieved && r.status === "ok" && r.page.startsWith("https://"), r.id);
    assert.doesNotMatch(r.page, /stlouisfed|fred/i, r.id);
  }
  const t = alt.table(data, [sce], {});
  assert.equal(t.rows[0].at(-1), sce.credit);
  assert.equal(t.rows[0].at(-2), "%");
});

test("first view: PCE and CPI open with headline measures, parts, underlying and Federal Reserve Bank measures; the rest closed", () => {
  const { shut, closed } = alt.defaultOpenness(data);
  assert.deepEqual(shut, ["expectations", "gdp", "imports", "ppi"]);
  assert.deepEqual(closed, ["cpi_all_breadth", "cpi_breadth", "pce_all_breadth", "pce_breadth"]);
  const lines = alt.layout(data, alt.rows(data), new Set(shut), new Set(closed));
  const heads = lines.filter((l) => l.kind !== "row").map((l) => `${l.kind === "section" ? "" : "  "}${l.label} ${l.open ? "open" : "closed"} ${l.count}`);
  assert.deepEqual(heads.filter((h) => !h.startsWith(" ")), ["PCE open 46", "CPI open 29", "Producer prices (PPI) closed 15", "Import prices closed 2", "GDP prices (quarterly) closed 2", "Inflation expectations closed 7"]);
  assert.ok(heads.includes("  Median and trimmed mean open 3"));
  assert.ok(heads.includes("  Core excluding more items open 4"));
  const shown = lines.filter((l) => l.kind === "row").map((l) => l.row.group);
  assert.deepEqual([...new Set(shown)], ["published", "parts", "less", "middle", "pce_banks", "cpi_published", "cpi_parts", "cpi_middle", "cpi_banks"]);
});

test("closing a main group keeps its subheadings as they were; open and close all", () => {
  const shut = new Set();
  const closed = new Set(["parts"]);
  const rowsOf = () => alt.layout(data, alt.rows(data), shut, closed).filter((l) => l.kind === "row").map((l) => l.row.group);
  assert.ok(!rowsOf().includes("parts") && rowsOf().includes("less"));
  shut.add("pce");
  assert.ok(!rowsOf().some((g) => ["published", "parts", "less"].includes(g)));
  // the PCE heading stays, its subheadings are hidden, and "parts" is still remembered as closed
  assert.ok(alt.layout(data, alt.rows(data), shut, closed).some((l) => l.kind === "section" && l.id === "pce" && !l.open));
  shut.delete("pce");
  assert.ok(!rowsOf().includes("parts") && rowsOf().includes("less"));
  // a main group with one subheading shows no subheading line; its measures sit one step in
  const ppi = alt.layout(data, alt.rows(data), new Set(), new Set()).filter((l) => l.row?.section === "ppi" || l.id === "ppi");
  assert.equal(ppi.filter((l) => l.kind === "group").length, 0);
  assert.ok(ppi.filter((l) => l.kind === "row").every((l) => l.level === 1));
});

test("the address keeps the open and closed state", () => {
  const { shut } = alt.defaultOpenness(data);
  assert.equal(alt.encodeSet(new Set(shut)), "expectations.gdp.imports.ppi");
  assert.deepEqual([...alt.decodeSet("cpi.pce", shut)], ["cpi", "pce"]);
  assert.deepEqual([...alt.decodeSet("none", shut)], []);
  assert.deepEqual([...alt.decodeSet("bad value!", shut)], shut);
  assert.deepEqual([...alt.decodeSet(alt.encodeSet(new Set(["parts", "less"])), [])], ["less", "parts"]);
});

test("sorting ignores closed headings", () => {
  const { shut, closed } = alt.defaultOpenness(data);
  const open = alt.openRows(data, alt.rows(data), new Set(shut), new Set(closed));
  const fast = alt.sorted(data, "yy", open);
  assert.ok(fast.every((r) => ["pce", "cpi"].includes(r.section)));
  assert.ok(!fast.some((r) => r.group.endsWith("breadth")));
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
  assert.equal(b.to_date, true);
  assert.match(b.through, /^2026-12-\d\d$/);
  assert.equal(row("be5").as_of, "2026-12");
});

test("make your own: the difference from core PCE is zero with food and energy left out, and PCE minus core with nothing out", () => {
  const core = row("core").rate;
  const both = alt.difference(alt.custom(customData, new Set(["73", "371"])).rate, core);
  for (const k of ["mm", "3m", "6m", "yy"]) assert.ok(Math.abs(both[k]) < 1e-6, k);
  const none = alt.difference(alt.custom(customData, new Set()).rate, core);
  for (const k of ["mm", "3m", "6m", "yy"]) assert.ok(Math.abs(none[k] - (row("pce").rate[k] - core[k])) < 1e-6, k);
  assert.equal(alt.difference({ mm: null, "3m": 1, "6m": 1, yy: 1 }, core).mm, null);
});
