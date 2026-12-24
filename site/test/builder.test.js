// Build a chart: every value equals the pipeline's, for every series and rate; links restore the
// chart; units never share an axis; Bank series are never transformed.
import assert from "node:assert/strict";
import test from "node:test";

import { catalog as build, files as buildFiles, settings } from "../src/lib/builder-data.js";
import { measures as activity } from "../src/lib/activity-data.js";
import * as view from "../src/lib/builder-view.js";
import { compareView } from "../src/lib/alternatives-view.js";
import { COMPARE } from "../src/lib/compare-settings.js";
import { measures as allMeasures } from "../src/lib/measures-data.js";
import { readJson, readText } from "../src/lib/data.js";
import { shift } from "../src/lib/format.js";

const { withHeld } = compareView(COMPARE.inflation);
const list = build();
const catalog = new Map(list.map((e) => [e.id, e]));
// a series that is in no file comes with the page (`data`)
const files = {
  ...buildFiles(),
  ...Object.fromEntries(list.filter((e) => e.data).map((e) => [e.id, e.data])),
};
const { file: measuresFile, held } = allMeasures();
const measures = withHeld(readJson("pce_alternatives_history.json"), held);
const tree = readJson("pce_breakdown_history.json");
const items = readJson("cpi_breakdown_history.json");
const extra = readJson("chart_series.json");
const published = (id) =>
  id.startsWith("pce-") && tree.rows[id.slice(4)]
    ? [tree.months, tree.rows[id.slice(4)]]
    : id.startsWith("cpi-")
      ? [items.months, items.rows[id.slice(4)]]
      : [measures.months, measures.rows[id]];
const close = (a, b, tolerance, label) => assert.ok(Math.abs(a - b) <= tolerance, `${label}: ${a} and ${b}`);

const labor = [readJson("labor/compare.json"), activity().file].flatMap((f) =>
  f.groups.flatMap((g) => g.rows),
);
const inflation = list.filter((e) => !e.labels); // the other monitors have their own tests, in labor.test.js and activity.test.js

test("the catalog holds every measure and every PCE and CPI category once", () => {
  const rows = measuresFile.groups.flatMap((g) => g.rows.map((r) => r.id));
  const categories = readJson("pce_breakdown.json").rows.map((r) => extra.alias[r.id] ?? `pce-${r.id}`);
  categories.push(...readJson("cpi_breakdown.json").rows.map((r) => extra.alias[r.id] ?? `cpi-${r.id}`));
  assert.deepEqual(
    [...catalog.keys()].sort(),
    [
      ...new Set([
        ...rows,
        ...categories,
        ...labor.map((r) => r.id),
        ...list
          .filter((e) => /^(jobs-|diffusion_|(pce|cpi)_part_|spending-|ip_diffusion_)/.test(e.id))
          .map((e) => e.id),
      ]),
    ].sort(),
  );
  assert.equal(new Set(list.map((e) => e.name)).size, list.length, "names are unique"); // the industries are counted in jobs.test.js, the parts and spending in menus.test.js
});

test("every monthly rate of every series is the pipeline's value, month by month", () => {
  let compared = 0;
  for (const e of inflation) {
    const [months, rows] = published(e.id);
    for (const key of ["mm", "3m", "6m", "yy", "val"]) {
      if (e.rates[key] !== null) continue;
      const got = new Map(view.points(e, files[e.id], key, "m").map((p) => [p.month, p.value]));
      const source = rows[key === "val" ? "yy" : key];
      months.forEach((m, i) => {
        if (e.quarterly && !/-(03|06|09|12)$/.test(m)) return;
        assert.equal(got.get(m) ?? null, source[i] ?? null, `${e.id} ${key} ${m}`);
        compared++;
      });
    }
  }
  assert.ok(compared > 100000, String(compared));
});

test("a rate is offered if and only if the pipeline has it, and every other has a reason", () => {
  for (const e of inflation) {
    const [, rows] = published(e.id);
    for (const key of ["mm", "3m", "6m", "yy"]) {
      const has = rows[key]?.some((v) => v !== null) ?? false;
      assert.equal(e.rates[key] === null, e.rates.val === null ? false : has, `${e.id} ${key}`);
    }
    for (const freq of ["m", "q"])
      for (const o of view.options(e, freq))
        assert.ok(o.why === null || o.why.length > 5, `${e.id} ${o.key}`);
    assert.equal(e.rates[view.firstRate(e)], null, `${e.id} opens at a rate it has`);
  }
});

test("Federal Reserve Bank series show only what the Banks publish", () => {
  const banks = list.filter((e) => e.bank);
  assert.ok(banks.length > 15);
  for (const e of banks) {
    assert.ok(e.rates.idx && e.rates.qq, e.id);
    assert.ok(!files[e.id].level && !files[e.id].q_yy, e.id);
    assert.ok(
      view.options(e, "q").every((o) => o.why),
      `${e.id}: nothing averaged to quarters`,
    );
    assert.ok(e.credit && e.retrieved, `${e.id}: credited`);
  }
});

test("an index is the published one over its value in the chosen month; its changes are the published rates", () => {
  for (const e of list.filter((x) => x.rates.idx === null)) {
    const more = extra.rows[e.id];
    const at = view.points(e, files[e.id], "idx", "m", "2020-01");
    const quarterly = Boolean(e.quarterly);
    const start = more.level.find((_, i) => shift(more.from, i) === (quarterly ? "2020-03" : "2020-01"));
    if (start === undefined || start === null) {
      assert.ok(
        at.every((p) => p.value === null),
        e.id,
      );
      continue;
    }
    const value = new Map(at.map((p) => [p.month, p.value]));
    close(value.get(quarterly ? "2020-03" : "2020-01"), 100, 1e-9, e.id);
    for (const [m, v] of value) {
      const raw =
        more.level[
          (Number(m.slice(0, 4)) - Number(more.from.slice(0, 4))) * 12 +
            Number(m.slice(5)) -
            Number(more.from.slice(5))
        ];
      if (v === null) assert.ok(raw === null || raw === undefined, `${e.id} ${m}`);
      else close(v, (raw / start) * 100, 1e-9, `${e.id} ${m}`);
    }
    if (quarterly || e.rates.mm !== null || e.source.startsWith("Our calculation")) continue;
    // the same index gives the m/m the pipeline exports
    for (const p of view.points(e, files[e.id], "mm", "m").slice(-60)) {
      const [now, then] = [value.get(p.month), value.get(shift(p.month, -1))];
      if (p.value !== null && now && then)
        close((now / then - 1) * 100, p.value, 1e-5, `${e.id} m/m ${p.month}`);
    }
  }
});

test("quarterly rates are the pipeline's, and agree with rates.json", () => {
  const rates = readJson("rates.json");
  for (const [id, old] of [
    ["pce", "pce_headline"],
    ["core", "pce_core"],
    ["cpi", "cpi_headline"],
    ["cpi_core", "cpi_core"],
  ]) {
    const source = new Map(
      rates.series.find((s) => s.id === old).quarters.map(([q, qq, yy]) => [q, { qq, yy }]),
    );
    for (const key of ["qq", "yy"]) {
      let n = 0;
      for (const p of view.points(catalog.get(id), files[id], key, "q")) {
        if (!source.has(p.key)) continue;
        n++;
        if (p.value === null || source.get(p.key)[key] === null)
          assert.equal(p.value, source.get(p.key)[key], `${id} ${key} ${p.key}`);
        else close(p.value, source.get(p.key)[key], 1e-8, `${id} ${key} ${p.key}`);
      }
      assert.ok(n > 30, id);
    }
  }
  for (const e of list.filter((x) => x.rates.qq === null)) {
    assert.deepEqual(
      view.points(e, files[e.id], "qq", "q").map((p) => p.value),
      extra.rows[e.id].qq,
    );
    assert.deepEqual(
      view.points(e, files[e.id], "yy", "q").map((p) => p.value),
      extra.rows[e.id].yy,
    );
  }
});

test("the latest value of the overview's four indexes is the builder's", () => {
  const rates = readJson("rates.json");
  for (const [id, old] of [
    ["pce", "pce_headline"],
    ["core", "pce_core"],
    ["cpi", "cpi_headline"],
    ["cpi_core", "cpi_core"],
  ]) {
    const s = rates.series.find((x) => x.id === old);
    const [, ...latest] = s.months.find(([m]) => m === s.as_of);
    ["mm", "3m", "6m", "yy"].forEach((k, i) =>
      close(
        view.points(catalog.get(id), files[id], k, "m").find((p) => p.month === s.as_of).value,
        latest[i],
        1e-8,
        `${id} ${k}`,
      ),
    );
  }
});

test("a link restores the chart: series, rates, line styles and hidden lines", () => {
  for (const [, , series] of view.READY) {
    const text = series.join(".");
    assert.equal(view.encode(view.decode(text, catalog)), text, "ready-made charts are valid as written");
  }
  for (const e of list)
    for (const key of Object.keys(e.rates).filter((k) => e.rates[k] === null)) {
      const text = `${e.id}*${key}`;
      assert.ok(view.readable(text), text);
      assert.equal(view.encode(view.decode(text, catalog)), text);
    }
  let items = view.decode("core*yy.pce*3m.cpi*idx*h", catalog);
  items = items.filter((x) => x.id !== "pce"); // a removed series leaves the others' styles alone
  const back = view.decode(view.encode(items), catalog);
  assert.deepEqual(back, items);
  assert.equal(back[1].slot, 2);
  assert.ok(back[1].hidden);
  assert.deepEqual(view.decode("none", catalog), []);
  assert.deepEqual(
    view.decode("nothing*yy.core*wrong", catalog).map((x) => [x.id, x.rate]),
    [["core", "yy"]],
  );
});

test("the default is headline PCE at y/y; ready-made charts name themselves; old Inflation rates links translate", () => {
  assert.equal(view.DEFAULT, "pce*yy");
  assert.deepEqual(
    view.READY.map(([, name]) => name),
    [
      "Core and headline PCE",
      "Core CPI and core PCE",
      "Trend measures",
      "Goods and services",
      "Cyclical and acyclical core PCE",
      "Producer and import prices",
      "Inflation expectations",
      "Payroll jobs",
      "Health care and other private jobs",
      "Goods and private services jobs",
      "Unemployment rate and U-6",
      "Wage measures",
      "Openings, hires and quits",
      "Real GDP and private domestic demand",
      "Real consumer spending and disposable income",
      "Real retail sales and goods spending",
      "Housing starts and permits",
      "Industrial production and manufacturing",
      "Business investment in equipment and intellectual property",
      "Wages and services prices",
      "Unemployment and core inflation",
      "Jobs and GDP",
      "Real pay and real spending",
      "Pay, productivity and unit labor costs",
      "House prices and rents",
      "Goods spending and goods prices",
      "Job openings and wages",
    ],
  );
  assert.deepEqual(
    view.readyGroups().map(([group, charts]) => [group, charts.length]),
    [
      ["Inflation", 7],
      ["Labor market", 6],
      ["Real activity", 6],
      ["Across topics", 8],
    ],
  );
  for (const [id, , series] of view.READY) assert.equal(view.readyFor(series.join(".")), id);
  assert.equal(view.readyFor(view.DEFAULT), "", "headline PCE alone is no ready-made chart");
  assert.equal(view.FORMER_DEFAULT, view.READY[0][2].join("."));
  assert.equal(view.fromRates({ index: "cpi", measure: "headline", rate: "6m" }), "cpi*yy.cpi*6m");
  assert.equal(view.fromRates({ rate: "mm" }), "core*mm");
  assert.equal(view.fromRates({ freq: "q" }), "core*yy.core*qq");
});

test("up to eight series: the ninth is refused with a reason; a double too", () => {
  let items = [];
  for (const e of list.slice(0, 8)) items = view.add(items, e).items;
  assert.equal(items.length, 8);
  assert.deepEqual(
    items.map((x) => x.slot),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  const ninth = view.add(items, list[8]);
  assert.ok(!ninth.added && ninth.items.length === 8);
  assert.match(ninth.why, /up to 8 series/);
  assert.match(view.add(items, list[0]).why, /already in the chart/);
  assert.equal(
    view.decode(
      list
        .slice(0, 12)
        .map((e) => `${e.id}*${view.firstRate(e)}`)
        .join("."),
      catalog,
    ).length,
    8,
  );
});

test("one unit per chart: rates, shares, points, contributions, unit costs and indexes apart", () => {
  const line = (id, key) => ({
    entry: catalog.get(id),
    rate: key,
    unit: view.unitOf(catalog.get(id), key),
    rateLabel: "",
  });
  const made = view.charts([
    line("core", "yy"),
    line("core", "mm"),
    line("core", "idx"),
    line("atl_bie", "val"),
    line("pce_ge3", "val"),
    line("sf_supply_core", "val"),
    line("be5", "val"),
  ]);
  assert.deepEqual(
    made.map((c) => [c.unit, c.lines.length]),
    [
      ["pct", 2],
      ["mm", 1],
      ["idx", 1],
      ["cost", 1],
      ["share", 1],
      ["pp", 1],
    ],
  );
  for (const e of list) assert.ok(view.UNITS[e.unit], `${e.id}: ${e.unit}`);
});

test("levels: a breakeven is the author's calculation, a Bank's series is as published, in menus, reasons, CSV and image", () => {
  for (const id of ["be5", "be10", "be5y5y"]) {
    const e = catalog.get(id);
    const line = { entry: e, rate: "val", unit: view.unitOf(e, "val"), rateLabel: "" };
    assert.equal(view.rateLabel(e, "val", "m"), "Level, author’s calculations");
    assert.equal(view.rateLabel(e, "val", "q"), "Level, author’s calculations");
    assert.match(e.origin, /^Author’s calculations/, id);
    assert.equal(view.unitLabel(e, "val", "m"), "level, author’s calculations, %");
    assert.match(
      view.subtitle(
        { key: "markets", unit: "pct", lines: [line] },
        { freq: "m" },
        { from: "2025-01", to: "2026-01" },
      ),
      /^Percent, author’s calculations, monthly/,
    );
    assert.ok(
      view.options(e, "m").every((o) => !/as published/i.test(`${o.label} ${o.why}`)),
      id,
    );
  }
  assert.equal(view.rateLabel(catalog.get("ny_mct"), "val", "m"), "As published");
  // every series that we calculate and that is not a rate of change says so
  for (const e of inflation.filter((x) => x.rates.val === null))
    assert.equal(
      /as published/i.test(view.levelName(e)),
      Boolean(e.bank) && !/^Author’s calculations/.test(e.origin),
      e.id,
    );
});

test("chart labels: short, one per series, none alike", () => {
  const labels = list.map((e) => e.short ?? e.name);
  assert.equal(new Set(labels).size, list.length);
  assert.deepEqual(
    labels.filter((l) => l.length > 28),
    [],
  );
});

test("households' and markets' expectations are never in one chart; one kind alone joins inflation", () => {
  const line = (id, key = "val") => ({
    entry: catalog.get(id),
    rate: key,
    unit: view.unitOf(catalog.get(id), key),
    rateLabel: "",
  });
  assert.deepEqual(
    view
      .charts(["ny_sce_1y", "ny_sce_3y", "atl_bie", "be5"].map((id) => line(id)))
      .map((c) => [c.key, c.unit, c.lines.length]),
    [
      ["households", "pct", 2],
      ["cost", "cost", 1],
      ["markets", "pct", 1],
    ],
  );
  assert.deepEqual(
    view.charts([line("core", "yy"), line("ny_sce_1y"), line("be5")]).map((c) => c.key),
    ["pct", "households", "markets"],
  );
  assert.deepEqual(
    view.charts([line("core", "yy"), line("be5")]).map((c) => c.key),
    ["pct"],
  );
});

test("a link says what it names and this site lacks", () => {
  const left = { unknown: [], rates: [], over: 0 };
  view.decode(
    ["nothere*yy", "ny_mct*mm", ...list.slice(0, 9).map((e) => `${e.id}*${view.firstRate(e)}`)].join("."),
    catalog,
    left,
  );
  assert.deepEqual([left.unknown, left.rates.length, left.over], [["nothere"], 1, 2]);
  assert.match(
    view.leftOut(left),
    /nothere.*2 series beyond the limit of 8.*no rate “m\/m”: shown as published/,
  );
  assert.equal(view.leftOut({ unknown: [], rates: [], over: 0 }), "");
});

test("one rate for all changes only the series that have it; frequency maps the short rates", () => {
  const items = view.decode("core*yy.median*yy.be5*val", catalog);
  assert.deepEqual(
    view.rateForAll(items, "idx", catalog, "m").map((x) => x.rate),
    ["idx", "yy", "val"],
  );
  assert.equal(view.commonRate(items), "yy");
  const q = view.toFrequency(view.decode("core*3m.median*3m", catalog), "q", catalog);
  assert.deepEqual(
    q.map((x) => x.rate),
    ["qq", "3m"],
  );
  assert.ok(!view.drawable(catalog.get("median"), "3m", "q"));
  assert.deepEqual(
    view.toFrequency(q, "m", catalog).map((x) => x.rate),
    ["3m", "3m"],
  );
});

test("the CSV holds the lines and months shown, with their sources", () => {
  const e = catalog.get("core");
  const bank = catalog.get("ny_mct");
  const lines = [
    [e, "yy"],
    [bank, "val"],
  ].map(([entry, rate]) => ({
    entry,
    rate,
    points: view.points(entry, files[entry.id], rate, "m"),
    unitLabel: view.unitLabel(entry, rate, "m"),
  }));
  const t = view.table(lines, "m", { from: "2024-01", to: "2024-12" });
  assert.deepEqual(t.columns, ["month", "Core PCE prices, y/y, %", `${bank.name}, %`]);
  const [months, rows] = published("core");
  assert.equal(t.rows[0][1], rows.yy[months.indexOf("2024-01")]);
  assert.deepEqual(t.rows[12], []);
  const notes = t.rows.slice(14).flat().join(" ");
  assert.match(notes, /Bureau of Economic Analysis/);
  assert.match(notes, /Federal Reserve Bank of New York.*Retrieved/);
});

test("search: names, everyday words and sources, grouped, best first", () => {
  const first = (q) => view.search(list, q)[0]?.entries[0].name;
  const names = (q) => view.search(list, q).flatMap((g) => g.entries.map((e) => e.name));
  assert.equal(names("").length, list.length);
  assert.match(first("gasoline"), /Gasoline/);
  assert.match(first("supercore"), /Core services excluding/);
  assert.ok(names("groceries").some((n) => /Food/.test(n)));
  assert.ok(names("airfare").some((n) => /[Aa]ir/.test(n)));
  assert.ok(
    view
      .search(list, "san francisco")
      .flatMap((g) => g.entries)
      .every((e) => /San Francisco/.test(e.credit ?? e.origin)),
  );
  assert.deepEqual(view.search(list, "zzzz"), []);
  const groups = view.search(list, "").map((g) => view.topicOf(g));
  assert.equal(new Set(groups).size, groups.length);
});

test("settings come from the pipeline", () => {
  assert.equal(settings().goal, readJson("pce_breakdown.json").goal);
  assert.equal(settings().pace, readJson("pce_breakdown.json").reference.mm);
});

test("the Philadelphia Fed survey is drawn but in no file, and the CSV leaves it out", () => {
  const spf = list.filter((e) => e.download === false && e.family !== "gdpnow"); // GDPNow: activity.test.js
  assert.deepEqual(spf.map((e) => e.id).sort(), [
    "spf_core_q",
    "spf_cpi_10y",
    "spf_cpi_1y",
    "spf_pce_10y",
    "spf_pce_q",
  ]);
  const served =
    JSON.stringify(buildFiles()) +
    readText("pce_alternatives_history.json") +
    readText("pce_alternatives.csv") +
    readText("external.json");
  for (const e of spf) {
    assert.ok(e.data.val.some((v) => v !== null) && e.page.includes("philadelphiafed.org"), e.id);
    assert.ok(!served.includes(e.id), e.id);
  }
  const span = { from: "2025-01", to: "2026-12" };
  const line = (id) => {
    const e = catalog.get(id);
    return {
      entry: e,
      rate: "val",
      unit: view.unitOf(e, "val"),
      points: view.points(e, files[id], "val", "m"),
    };
  };
  const text = JSON.stringify(view.table([line("be5"), line("spf_cpi_1y")], "m", span));
  assert.match(text, /breakeven/i);
  assert.doesNotMatch(text, /forecasters|Philadelphia/i);
});

test("surveys keep their own dates, and price indexes never share a chart with percents", () => {
  const e = catalog.get("sofie_5y");
  const got = view.points(e, files.sofie_5y, "val", "m");
  assert.ok(got.length > 5 && got.every((p) => p.value !== null && p.month.endsWith("-10")));
  const line = (id) => ({
    entry: catalog.get(id),
    rate: "val",
    unit: view.unitOf(catalog.get(id), "val"),
    rateLabel: "",
  });
  assert.deepEqual(
    view
      .charts(["esms_paid_now", "ric_mfg_paid_next", "atl_bie", "sf_ismi", "sofie_1y"].map(line))
      .map((c) => c.unit)
      .sort(),
    ["cost", "diffusion", "own", "pct", "points"],
  );
});

test("the list goes by monitor, then by topic; every series is found by its name and by its topic", () => {
  const groups = view.search(list, "");
  assert.deepEqual(
    [...new Set(groups.map((g) => g.monitor))],
    ["Inflation", "Labor market", "Real activity"],
  );
  assert.equal(
    groups.findLastIndex((g) => g.monitor === "Inflation") + 1,
    groups.findIndex((g) => g.monitor === "Labor market"),
  ); // each monitor in one piece
  for (const g of groups)
    assert.deepEqual(
      view.search(list, "", view.topicOf(g)).flatMap((x) => x.entries),
      g.entries,
    );
  for (const e of list)
    assert.ok(
      view
        .search(list, e.name)
        .flatMap((g) => g.entries)
        .slice(0, 10)
        .includes(e),
      e.name,
    );
  assert.equal(new Set(list.map((e) => e.name)).size, list.length);
  assert.equal(view.search(list, "consumer spending")[0].entries[0].id, "pce_total");
  assert.equal(view.search(list, "house prices")[0].entries[0].id, "housing_purchase_only_house_price_index");
  // real spending and PCE prices of the same thing: neither the name nor the label at the line's end can be taken for the other
  for (const e of list.filter((x) => x.id.startsWith("pce_") && x.monitor === "Real activity"))
    assert.ok(/^Real/.test(e.name) && /^Real/.test(e.short ?? e.name), e.name);
  assert.ok(
    list
      .filter(
        (e) => e.id.startsWith("pce-") || ["pce", "core", "goods", "services", "core_goods"].includes(e.id),
      )
      .every((e) => /PCE prices/.test(e.name)),
  );
});

test("the charts across topics: every line, one chart per unit, titles that fit, the link kept", () => {
  const show = (id) => {
    const [, , series] = view.READY.find(([x]) => x === id);
    const items = view.decode(series.join("."), catalog);
    assert.deepEqual(
      items.map((x) => `${x.id}*${x.rate}`),
      series,
    );
    assert.equal(view.readyFor(view.encode(items)), id);
    const lines = items.map((x) => {
      const e = catalog.get(x.id);
      return {
        entry: e,
        rate: x.rate,
        slot: x.slot,
        unit: view.unitOf(e, x.rate),
        rateLabel: view.rateLabel(e, x.rate, "m"),
        points: view.points(e, files[x.id], x.rate, "m"),
      };
    });
    assert.ok(
      lines.every((l) => l.points.filter((p) => p.value !== null).length > 40),
      id,
    );
    return view.charts(lines);
  };
  const shape = Object.fromEntries(
    view.READY.filter(([, , , g]) => g === "Across topics").map(([id]) => [
      id,
      show(id).map((c) => [c.unit, c.lines.length]),
    ]),
  );
  assert.deepEqual(shape, {
    "wages-prices": [["pct", 2]],
    "unemployment-inflation": [
      ["pct", 1],
      ["level", 1],
    ],
    "jobs-gdp": [["growth", 2]],
    "pay-spending": [["growth", 2]],
    productivity: [["growth", 3]],
    "house-prices": [["growth", 2]],
    "goods-prices": [["growth", 2]],
    "openings-wages": [
      ["pct", 1],
      ["ratio", 1],
    ],
  });
  const [chart] = show("jobs-gdp");
  assert.equal(view.title(chart), "Payroll jobs, total nonfarm; Real GDP: y/y");
  assert.match(
    view.subtitle(chart, { freq: "m" }, { from: "2020-01", to: "2026-11" }),
    /^Percent, monthly and quarterly,/,
  );
  assert.equal(view.reference(chart.unit, { goal: 2 }, chart.lines), null);
  const many = view.charts([...chart.lines, ...show("goods-prices")[0].lines]);
  assert.deepEqual(
    many.map((c) => view.title(c)),
    ["Percent changes, 4 series: y/y"],
  ); // never "Inflation rates"
});
