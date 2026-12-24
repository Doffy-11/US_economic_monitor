import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import { span } from "../src/lib/ranges.js";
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
  assert.deepEqual(view.trail(idx, "116"), [
    "PCE",
    "Energy",
    "Gasoline and other fuels",
    "Motor fuel and fluids",
    "Lubricants and fluids",
  ]);
});

test("nested: the start row and the children of open rows, in BEA order", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "1"));
  assert.deepEqual(
    rows.map((r) => [r.row.id, r.level]),
    [
      ["1", 0],
      ["73", 1],
      ["371", 1],
      ["113", 2],
      ["169", 2],
      ["374", 1],
      ["375", 2],
      ["153", 2],
      ["xh", 2],
    ],
  );
  const all = view.visible(data, idx, base, view.allOpen(idx, "1"));
  assert.equal(all.length, 334);
  const energy = view.visible(data, idx, { ...base, from: "371" }, view.allOpen(idx, "371"));
  assert.deepEqual(
    energy.map((r) => r.row.id),
    ["371", "113", "114", "115", "116", "117", "118", "119", "169", "170", "171"],
  );
});

test("ranked: the lowest-level rows under the start row, sorted, with the pipeline's numbers", () => {
  const s = { ...base, layout: "ranked", order: "rate", from: "375", rate: "6m" };
  const rows = view.visible(data, idx, s, new Set());
  assert.ok(rows.length > 50 && rows.every((r) => !idx.kids.has(r.row.id)));
  const rates = rows.map((r) => r.row.rate["6m"] ?? -Infinity);
  assert.deepEqual(
    rates,
    [...rates].sort((a, b) => b - a),
  );
  const bars = view
    .visible(data, idx, { ...s, order: "bar" }, new Set())
    .map((r) => Math.abs(r.row.contribution["6m"] ?? 0));
  assert.deepEqual(
    bars,
    [...bars].sort((a, b) => b - a),
  );
  const csv = view.table(data, rows, s);
  const source = Object.fromEntries(file.rows.map((r) => [r.id, r]));
  assert.deepEqual(csv.columns.slice(5, 7), ["6m ann.", "Contribution, pp"]);
  for (const r of csv.rows)
    assert.deepEqual([r[5], r[6]], [source[r[0]].rate["6m"], source[r[0]].contribution["6m"]]);
});

test("search keeps the matches and the way to them, by plain name, BEA name or line", () => {
  const rows = view.visible(data, idx, base, new Set(), "eggs");
  assert.deepEqual(
    rows.map((r) => r.row.name),
    [
      "PCE",
      "Food and drink at home",
      "Food and nonalcoholic drinks at home",
      "Food at home, excluding drinks",
      "Milk, dairy products, and eggs",
      "Eggs",
    ],
  );
  assert.equal(view.visible(data, idx, base, new Set(), "153").at(-1).row.name, "Housing");
  // BEA's official name finds the plain one
  assert.equal(
    view.visible(data, idx, base, new Set(), "imputed rental of owner").at(-1).row.name,
    "Owners' housing (imputed rent)",
  );
  assert.ok(
    view
      .visible(data, idx, base, new Set(), "tenant rent")
      .some((r) => r.row.bea === "Rental of tenant-occupied nonfarm housing"),
  );
});

test("plain names, with BEA's official name kept", () => {
  const name = (id) => idx.byId.get(id).name;
  assert.deepEqual(["73", "99", "160", "154"].map(name), [
    "Food and drink at home",
    "Alcohol at home",
    "Owners' housing (imputed rent)",
    "Tenant rent",
  ]);
  assert.equal(idx.byId.get("160").bea, "Imputed rental of owner-occupied nonfarm housing");
  for (const r of data.rows) assert.doesNotMatch(r.bea ?? "", /\(\d/, r.id); // no cross-references
  assert.deepEqual(
    view.INDEXES.pce.starts.map((id) => view.startName(idx, id)),
    [
      "All PCE",
      "Food and drink at home",
      "Energy",
      "Core goods",
      "Housing",
      "Core services excluding housing",
    ],
  );
});

test("bars: one scale for all visible rows, never clipped, lengths proportional", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "1"));
  const values = rows.map((r) => view.barValue(r.row, base));
  const scale = view.barScale(values);
  const box = (id) => view.barBox(idx.byId.get(id).contribution.yy, scale);
  // PCE is longer than core PCE, in proportion
  assert.ok(
    Math.abs(
      box("1").width / box("374").width -
        idx.byId.get("1").contribution.yy / idx.byId.get("374").contribution.yy,
    ) < 1e-9,
  );
  assert.ok(box("1").width > box("374").width);
  for (const v of values) {
    const b = view.barBox(v, scale);
    assert.ok(b.left >= -1e-9 && b.left + b.width <= 100 + 1e-9, `clipped: ${v}`);
    assert.ok(Math.abs(b.width - (Math.abs(v) / scale.span) * 100) < 1e-9);
  }
  // all positive: bars start at the left edge; with negatives, room is left for them
  assert.equal(scale.zero, 0);
  assert.equal(box("1").left, 0);
  const mixed = view.barScale([3, -1]);
  assert.equal(mixed.zero, 0.25);
  assert.deepEqual(view.barBox(-1, mixed), { left: 0, width: 25 });
  assert.deepEqual(view.barBox(3, mixed), { left: 25, width: 75 });
});

test("the share column is the share at the start of the window: share x rate = contribution", () => {
  for (const key of Object.keys(view.RATES)) {
    for (const r of data.rows) {
      const share = view.shareValue(r, { rate: key });
      if (share === null || r.rate[key] === null || r.contribution[key] === null) continue;
      if (r.id === "xh") continue; // shows BEA's published rate; its contribution uses our own (tested below)
      assert.ok(Math.abs((share * r.rate[key]) / 100 - r.contribution[key]) < 1e-4, `${r.id} ${key}`);
    }
  }
});

test("by month colors follow the number as displayed: above the 2% reference, falling, or nothing", () => {
  // the reference comes from the pipeline: 2% a year, and for m/m its monthly pace
  assert.equal(file.goal, 2);
  for (const key of ["yy", "6m", "3m"]) assert.equal(file.reference[key], 2);
  assert.ok(Math.abs((1 + file.reference.mm / 100) ** 12 - 1.02) < 1e-5);
  assert.equal(file.reference.mm.toFixed(2), "0.17");
  // the same rule at every rate: shown as 2.0 or 0.0, no color
  for (const key of ["yy", "6m", "3m"]) {
    assert.equal(view.tone(2.1, 2, key), "above");
    assert.equal(view.tone(2.04, 2, key), "");
    assert.equal(view.monthText(2.04, key), "2.0");
    assert.equal(view.tone(2.06, 2, key), "above"); // shown as 2.1
    assert.equal(view.tone(0.5, 2, key), "");
    assert.equal(view.tone(-0.04, 2, key), "");
    assert.equal(view.monthText(-0.04, key), "0.0");
    assert.equal(view.tone(-0.06, 2, key), "falling"); // shown as −0.1
  }
  // m/m: two decimals, so 0.17 (the monthly pace of 2%) is told apart from 0.18
  const ref = file.reference.mm;
  assert.equal(view.monthText(0.171, "mm"), "0.17");
  assert.equal(view.tone(0.171, ref, "mm"), "");
  assert.equal(view.tone(0.176, ref, "mm"), "above");
  assert.equal(view.tone(-0.004, ref, "mm"), "");
  assert.equal(view.monthText(-0.004, "mm"), "0.00");
  assert.equal(view.tone(-0.006, ref, "mm"), "falling");
  assert.equal(view.tone(null, 2, "yy"), "");
  // every cell: colored exactly when its displayed number says so
  for (const key of Object.keys(view.RATES)) {
    for (const r of file.rows)
      for (const v of r.recent[key]) {
        if (v === null) continue;
        const shown = Number(view.monthText(v, key).replace("−", "-"));
        const expected =
          shown > Number(file.reference[key].toFixed(view.monthDigits(key)))
            ? "above"
            : shown < 0
              ? "falling"
              : "";
        assert.equal(view.tone(v, file.reference[key], key), expected);
      }
  }
  const lg = view.legend(file, "mm");
  assert.equal(lg.falling, "Prices falling");
  assert.equal(lg.between, "No color: 0 to 2%");
  assert.deepEqual(
    lg.shades.map((x) => x.text),
    ["Above 0.17% (2% annual rate)", "Above 0.25% (3% annual rate)", "Above 0.41% (5% annual rate)"],
  );
  assert.deepEqual(
    view.legend(file, "yy").shades.map((x) => [x.tone, x.text]),
    [
      ["above", "Above 2%"],
      ["above2", "Above 3%"],
      ["above3", "Above 5%"],
    ],
  );
  assert.equal(view.legend(file, "yy").above, "Prices rising above 2%");
  assert.equal(view.referenceLabel(file, "mm"), "2% annual rate");
  assert.equal(view.referenceLabel(file, "3m"), "2%");
});

const historyFile = readJson("pce_breakdown_history.json");
/** The months a panel shows for one address value. */
const dates = (h, rate, value) => {
  const { first, last } = view.panelBounds(h, rate);
  return span(value, first, last);
};
const historyOf = (id) => ({ months: historyFile.months, ...historyFile.rows[id] });

test("the panel follows the table's rate: title, numbers, chart kind and 2% line, for all four rates", () => {
  const row = idx.byId.get("153");
  for (const key of Object.keys(view.RATES)) {
    const s = { ...base, rate: key };
    const m = view.panel(data, row, historyOf("153"), s, dates(historyOf("153"), key, "5y"));
    assert.equal(m.title, `Housing, ${view.RATES[key]}`);
    assert.equal(m.kind, key === "mm" ? "columns" : "line");
    assert.equal(m.reference, file.reference[key]);
    assert.equal(m.referenceLabel, key === "mm" ? "2% annual rate" : "2%");
    assert.equal(m.from, dates(historyOf("153"), "yy", "5y").from);
    const last = m.points.at(-1);
    assert.equal(last.month, file.as_of);
    assert.ok(Math.abs(last.value - row.rate[key]) <= 5.1e-5);
    assert.ok(m.points.every((p) => p.month >= m.from));
  }
});

test("panel periods and the compared row", () => {
  const months = historyFile.months;
  assert.equal(dates(historyOf("153"), "yy", "2016").from, "2016-01");
  const all = dates(historyOf("153"), "yy", "all");
  assert.equal(all.from, months[historyOf("153").yy.findIndex((v) => v !== null)]);
  assert.equal(all.to, file.as_of);
  assert.equal(view.compareWith(idx, "153", "core").id, "374");
  assert.equal(view.compareWith(idx, "153", "parent").id, "374");
  assert.equal(view.compareWith(idx, "374", "core"), null);
  assert.equal(view.compareWith(idx, "116", "parent").id, "114");
  assert.equal(view.compareWith(idx, "116", "none"), null);
  const m = view.panel(
    data,
    idx.byId.get("116"),
    historyOf("116"),
    base,
    dates(historyOf("116"), base.rate, "all"),
    idx.byId.get("374"),
    historyOf("374"),
  );
  assert.equal(m.compare.name, "Core PCE");
  assert.ok(Math.abs(m.compare.points.at(-1).value - idx.byId.get("374").rate.yy) <= 5.1e-5);
});

test("largest parts follow the bar setting; change from last month can sort", () => {
  for (const bar of Object.keys(view.BARS)) {
    const s = { ...base, bar, rate: "3m" };
    const parts = view.parts(idx, "xh", s);
    assert.ok(parts.length <= 6 && parts.length > 0);
    const sizes = parts.map((p) => Math.abs(p[bar]["3m"] ?? 0));
    assert.deepEqual(
      sizes,
      [...sizes].sort((a, b) => b - a),
    );
  }
  const ranked = view
    .visible(data, idx, { ...base, layout: "ranked", order: "change", rate: "mm" }, new Set())
    .map((r) => Math.abs(r.row.change.mm ?? 0));
  assert.deepEqual(
    ranked,
    [...ranked].sort((a, b) => b - a),
  );
});

test("the CSV carries the source and release date", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "1"));
  const t = view.table(data, rows, base, { release: "2026-11-25" });
  assert.deepEqual(t.columns.slice(-3), ["month", "source", "release"]);
  assert.deepEqual(t.rows[0].slice(-3), [
    file.as_of,
    "U.S. Bureau of Economic Analysis, Tables 2.4.4U and 2.4.5U; author’s calculations",
    "2026-11-25",
  ]);
});

const fullHistory = readJson("pce_breakdown_history.json");

test("a past month is rebuilt with the pipeline's arithmetic: rate, starting share, contribution, change", () => {
  const latest = view.atMonth(data.rows, fullHistory, file.as_of);
  const before = view.atMonth(
    data.rows,
    fullHistory,
    fullHistory.months[fullHistory.months.indexOf(file.as_of) - 1],
  );
  const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
  const [now, prev] = [byId(latest), byId(before)];
  let checked = 0;
  for (const r of data.rows) {
    for (const k of Object.keys(view.RATES)) {
      const mine = now.get(r.id);
      // rates: six decimals in the history, four on the page; equal within that rounding
      assert.ok(
        mine.rate[k] === r.rate[k] || Math.abs(mine.rate[k] - r.rate[k]) <= 5.1e-5,
        `${r.id} ${k} rate`,
      );
      assert.equal(mine.share_start[k], r.share_start[k], `${r.id} ${k} share`);
      if (r.contribution[k] === null) continue;
      // equal as the page shows them: three decimals for m/m contributions, two for the others
      const d = k === "mm" ? 3 : 2;
      assert.equal(
        view.points(mine.contribution[k], d),
        view.points(r.contribution[k], d),
        `${r.id} ${k} contribution`,
      );
      // last month's contribution: the pipeline's, minus its change from last month
      // (the expected value is a difference of two rounded numbers, so compare within their rounding)
      if (r.change[k] !== null)
        assert.ok(
          Math.abs(prev.get(r.id).contribution[k] - (r.contribution[k] - r.change[k])) < 2e-4,
          `${r.id} ${k} last month`,
        );
      if (r.change[k] !== null)
        assert.equal(view.points(mine.change[k], d), view.points(r.change[k], d), `${r.id} ${k} change`);
      checked++;
    }
  }
  assert.ok(checked > 1200);
});

test("By month shows any period, at most twelve months", () => {
  const months = fullHistory.months;
  assert.deepEqual(view.monthRange(months, "2026-01", "2026-03"), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(view.monthRange(months, "2026-03", "2026-01"), ["2026-01", "2026-02", "2026-03"]);
  const long = view.monthRange(months, "2020-01", "2026-10");
  assert.equal(long.length, 12);
  assert.deepEqual([long[0], long.at(-1)], ["2025-11", "2026-10"]);
  assert.deepEqual(view.monthRange(months, null, null).at(-1), file.as_of);
  assert.equal(view.monthRange(months, null, null).length, 12);
  const t = view.monthsTable(
    data,
    [{ row: idx.byId.get("1"), level: 0 }],
    { ...base, rate: "mm" },
    ["2026-09", "2026-10"],
    () => [0.1, 0.2],
    { release: "2026-11-25" },
  );
  assert.deepEqual(t.columns.slice(4, 6), ["m/m 2026-09", "m/m 2026-10"]);
  assert.deepEqual(t.rows[0].slice(4, 6), [0.1, 0.2]);
});

test("core services excluding housing: BEA's published rate, our own contribution", () => {
  const xh = idx.byId.get("xh");
  const altFile = readJson("pce_alternatives.json");
  const bea = altFile.groups.flatMap((g) => g.rows).find((r) => r.id === "services_ex_housing");
  for (const k of ["mm", "3m", "6m", "yy"]) assert.ok(Math.abs(xh.rate[k] - bea.rate[k]) < 1e-6, k);
  const i = fullHistory.months.indexOf(file.as_of);
  const own = fullHistory.rows.xh.contribution_yy[i];
  assert.ok(Math.abs((xh.share_start.yy * own) / 100 - xh.contribution.yy) < 1e-6);
});

test("by month: three shades of orange above 2%, 3% and 5%, compared as displayed", () => {
  const cuts = view.cutsFor(file, "yy");
  assert.deepEqual(cuts, [2, 3, 5]);
  assert.equal(view.tone(2.04, cuts, "yy"), "");
  assert.equal(view.tone(2.06, cuts, "yy"), "above");
  assert.equal(view.tone(3.0, cuts, "yy"), "above");
  assert.equal(view.tone(3.06, cuts, "yy"), "above2");
  assert.equal(view.tone(5.04, cuts, "yy"), "above2");
  assert.equal(view.tone(5.05, cuts, "yy"), "above3"); // shown as 5.1
  assert.equal(view.tone(-0.06, cuts, "yy"), "falling");
  const mm = view.cutsFor(file, "mm");
  for (const [p, c] of [
    [2, mm[0]],
    [3, mm[1]],
    [5, mm[2]],
  ])
    assert.ok(Math.abs(c - ((1 + p / 100) ** (1 / 12) - 1) * 100) < 1e-8, String(p));
  assert.equal(view.tone(0.25, mm, "mm"), "above"); // 0.25 is not above 0.25 as displayed
  assert.equal(view.tone(0.26, mm, "mm"), "above2");
  assert.equal(view.tone(0.42, mm, "mm"), "above3");
  // every cell of every row and rate gets exactly one tone, its level set by the cut points
  for (const r of data.rows)
    for (const k of ["mm", "3m", "6m", "yy"]) {
      const v = r.rate[k];
      if (v === null) continue;
      const t = view.tone(v, view.cutsFor(file, k), k);
      assert.ok(["", "above", "above2", "above3", "falling"].includes(t));
    }
});
