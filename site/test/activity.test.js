// Real activity: what the pages draw and write is the pipeline's number (AGENTS.md, rule 9), and GDPNow is in no file.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { gdp as gdpFile, measures, nowcasts } from "../src/lib/activity-data.js";
import * as pages from "../src/lib/activity-view.js";
import { compareView, dated } from "../src/lib/alternatives-view.js";
import { catalog, files } from "../src/lib/builder-data.js";
import * as builder from "../src/lib/builder-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { readJson, readText } from "../src/lib/data.js";
import * as gdp from "../src/lib/gdp-view.js";
import { HEADS, cell, headsOf } from "../src/lib/labor-format.js";
import * as view from "../src/lib/labor-view.js";
import { latest } from "../src/lib/latest.js";
import * as now from "../src/lib/nowcast-view.js";
import { colorer } from "../src/lib/tones.js";

const { file, history } = measures();
const alt = compareView(COMPARE.activity);
const rows = alt.rows(file);
const ready = alt.ready(file, history);
const only = readJson("activity/display_only.json");
const entries = new Map(catalog().map((e) => [e.id, e]));

test("Build a chart draws every series exactly as the pipeline has it; GDPNow comes with the page, in no file", () => {
  let compared = 0;
  for (const r of rows) {
    const e = entries.get(r.id);
    const held = r.download === false;
    assert.equal(files()[r.id] === undefined, held, r.id);
    for (const { key } of builder.options(e, "m")) {
      const k = { mm: "d1", "3m": "d3", "6m": "d6", yy: "d12", val: "lv", c1: "d1", c3: "d3", c12: "d12" }[
        key
      ];
      const got = new Map(
        builder.points(e, held ? e.data : files()[r.id], key, "m").map((p) => [p.month, p.value]),
      );
      history.months.forEach((m, i) => {
        const want = (held ? only.history[r.id][m] : history.rows[r.id][k][i]) ?? null;
        assert.equal(got.get(m) ?? null, want, `${r.id} ${key} ${m}`);
        if (want !== null) compared++;
      });
    }
  }
  assert.ok(compared > 15000, String(compared));
  assert.deepEqual(
    rows.filter((r) => r.download === false).map((r) => r.publisher),
    ["gdpnow"],
  );
  const line = (id, rate) => ({
    entry: entries.get(id),
    rate,
    unit: builder.unitOf(entries.get(id), rate),
    rateLabel: "",
    unitLabel: "%",
    points: [{ month: "2026-09", value: 1 }],
  });
  const both = [line("nowcast_atlanta_fed_gdpnow", "val"), line("gdp_real_gdp", "3m")];
  assert.equal(
    builder
      .charts([...both, line("pce_total", "mm"), line("income_personal_saving_rate", "val")])
      .map((c) => c.unit)
      .join(),
    "real,realmm,saving",
  );
  assert.equal(builder.reference("real", { goal: 2 }, both), null); // the 2% line is for inflation only
  assert.doesNotMatch(
    JSON.stringify(builder.table(both, "m", { from: "2026-01", to: "2026-12" })),
    /GDPNow|Atlanta/,
  );
});

test("no data file the site offers holds a GDPNow estimate", () => {
  const folder = new URL("../src/pages/data/", import.meta.url);
  const served = readdirSync(folder).flatMap((f) =>
    /\.js$/.test(f)
      ? [...readFileSync(new URL(f, folder), "utf8").matchAll(/readText\("([^"]+)"\)/g)].map((m) => m[1])
      : [],
  );
  assert.ok(served.includes("activity/nowcasts.csv") && !served.includes("activity/display_only.json"));
  const values = Object.values(only.nowcasts.gdpnow.last)
    .map(([, v]) => String(v))
    .filter((v) => v.length > 8); // long enough to be no other number
  assert.ok(values.length > 20);
  for (const f of served.filter((x) => x.startsWith("activity/"))) {
    const text = readText(f);
    assert.ok(!values.some((v) => text.includes(v)), f);
    assert.doesNotMatch(text, /GDPNow/, f);
  }
  const past = now.past(nowcasts());
  for (const t of [
    now.dayTable(nowcasts(), nowcasts().quarter),
    now.pastTable(past),
    alt.table(file, rows, {}),
  ])
    assert.doesNotMatch(JSON.stringify(t), /GDPNow|Atlanta/);
});

test("the Compare table: one unit and one rhythm a group, the pipeline's numbers in every view, colors with ten years of history", () => {
  for (const g of file.groups) {
    assert.equal(new Set(g.rows.map((r) => `${r.frequency}${r.unit}`)).size, 1, g.label);
    assert.equal(headsOf(g.rows[0]), HEADS[g.heads], g.label);
    assert.match(g.basis, /^(inflation-adjusted|in current dollars|a count|an index|a rate)/, g.label);
  }
  const at = alt.atMonth(file, ready, "2025-10");
  const retail = at.find((r) => r.id.startsWith("retail"));
  assert.equal(retail.rate.d12, null);
  assert.match(
    alt.reason(retail, "2025-10", "d12"),
    /^not available because of the federal government shutdown/,
  );
  assert.match(alt.reason(retail, "2026-10", "d12"), /^requires data for Oct 2025/);
  const color = colorer(COMPARE.activity, file, ready, "main");
  for (const r of rows) {
    assert.equal(color.has(r), r.id !== "investment_data_centers", r.id); // published from 2020: too short for colors
    assert.deepEqual(
      ready.rows[r.id].main,
      ["real", "nominal"].includes(r.unit)
        ? history.rows[r.id].d12
        : r.unit === "pace"
          ? history.rows[r.id].d3
          : r.download === false
            ? history.months.map((m) => only.history[r.id][m] ?? null)
            : history.rows[r.id].lv,
    );
  }
  assert.equal(cell(rows[0], 4.25, "d3"), "4.3");
  assert.equal(
    cell(
      rows.find((r) => r.id === "pce_total"),
      0.339,
      "d1",
    ),
    "0.34",
  );
});

test("the Overview and Consumers: every view has its series, and the FOMC line only on the y/y of real GDP", () => {
  for (const page of Object.keys(pages.PAGES))
    for (const s of view.everyView(page)) {
      const c = view.chart(page, s);
      assert.ok(c.title && c.note && c.unit && (c.lines.length <= view.MOST_LINES || c.choose), c.id);
      for (const [id, key] of view.seriesOf(c))
        assert.equal(entries.get(id)?.rates[key], null, `${c.id}: ${id}`);
      assert.equal(Boolean(c.reference), c.id === "real-gdp-yy", c.id);
    }
  assert.equal(file.longer_run_gdp.value > 0 && /^\d{4}-\d{2}$/.test(file.longer_run_gdp.month), true);
  for (const [i, [id, , , k]] of pages.MAIN.entries()) {
    const r = rows.find((x) => x.id === id);
    const row = latest({ file, history }, pages.MAIN)[i];
    assert.equal(row.values[0], cell(r, r.rate[k], k), id);
  }
});

test("Housing and Business and industry: a stock never with yearly rates, at most five lines at first, after inflation only where a price matches", () => {
  const unit = (id, key) => builder.unitOf(entries.get(id), key);
  assert.notEqual(unit("housing_homes_under_construction", "val"), unit("housing_housing_starts", "val"));
  for (const page of ["housing", "business"])
    for (const s of view.everyView(page)) {
      const c = view.chart(page, s);
      assert.equal(new Set(c.lines.map(([id, key]) => unit(id, key))).size, 1, c.id);
      assert.equal(c.scale, unit(...c.lines[0]), c.id); // the axis of Build a chart
      if (c.choose) assert.ok((c.open ?? c.lines).length <= view.MOST_LINES, c.id);
    }
  const priced = rows
    .filter((r) => r.id.startsWith("m3_") && r.id.endsWith("_real"))
    .map((r) => r.id.slice(0, -5));
  assert.deepEqual([...pages.REAL_ORDERS].sort(), priced.sort());
  const { when } = pages.PAGES.business.dollars;
  assert.equal(when({ show: "orders", dollars: "current", lines: ["m3_new_orders_durable_goods"] }), false);
  assert.equal(when({ show: "orders", dollars: "current", lines: [pages.REAL_ORDERS[0]] }), true);
  const durable = rows.find((r) => r.id === "m3_new_orders_durable_goods");
  assert.equal(dated({ ...durable, advance: durable.as_of }).status, "advance");
});

test("the GDP page: the table is the pipeline's, and both splits add up to the growth BEA publishes", () => {
  const all = gdpFile();
  const last = all.quarters.length - 1;
  for (const r of gdp.oneQuarter(all, last)) {
    const own = all.rows.find((x) => x.line === r.line);
    assert.deepEqual([r.q, r.c, r.before, r.y], [own.q[last], own.c[last], own.c[last - 1], own.y[last]]);
    assert.equal(r.q === null, r.signs, r.name);
  }
  for (const [key, parts] of Object.entries(all.splits))
    all.quarters.forEach((q, i) => {
      const gap = Math.abs(parts.reduce((s, p) => s + p.values[i], 0) - all.growth[i]);
      // BEA rounds each contribution to two decimals and the growth to one
      assert.ok(gap <= 0.05 + 0.005 * (key === "four" ? 4 : 5) + 1e-9, `${key} ${q}: ${gap}`);
    });
  const quarters = gdp.period(all, "2020-06");
  assert.equal(quarters.length, gdp.QUARTERS);
  const t = gdp.table(all, { view: "quarters", rate: "q" }, quarters);
  assert.equal(t.rows[0].at(-2), all.rows[0].q[all.quarters.indexOf("2020-06")]);
  assert.equal(
    gdp.table(all, { view: "one" }, ["2020-06"]).rows[1][4],
    all.rows[1].c[all.quarters.indexOf("2020-06")],
  );
});

test("nowcasts: the last estimate comes before BEA's first, the difference is theirs, and missing quarters are named", () => {
  const data = nowcasts();
  const past = now.past(data);
  for (const r of past)
    for (const e of r.models)
      if (e) {
        assert.ok(e.day < r.first.day, r.quarter);
        assert.ok(Math.abs(e.value - r.first.value - e.gap) < 1e-7);
      }
  assert.deepEqual(
    [now.history(data, "gdpnow").from, now.history(data, "ny_nowcast").from],
    ["2011-09", "2016-03"],
  );
  assert.deepEqual(now.history(data, "ny_nowcast").missing, Object.keys(data.gaps.ny_nowcast));
  assert.equal(now.stretches(["2021-09", "2021-12", "2023-03"]), "Q3 2021 to Q4 2021, Q1 2023");
  assert.ok(now.choices(data).includes(data.quarter));
  const [atlanta, newYork] = now.latest(data);
  assert.equal(atlanta.value, only.nowcasts.gdpnow.now[data.quarter].at(-1)[1]);
  assert.equal(
    newYork.value,
    history.rows.nowcast_new_york_fed_staff_nowcast.lv.findLast((v) => v !== null),
  );
  assert.equal(
    now.byDay(data, data.quarter).filter((r) => r.values[1] !== null).length,
    data.models.ny_nowcast.now[data.quarter].length,
  );
});
