// Change, the third view of Inflation by category: two dates side by side. The numbers come from the
// pipeline's files, the changes add up within the gap the page states, and a dash has a reason.
import assert from "node:assert/strict";
import test from "node:test";

import { payload } from "../src/lib/breakdown-data.js";
import * as view from "../src/lib/breakdown-view.js";
import { readJson } from "../src/lib/data.js";
import { month, rate, shift, signed } from "../src/lib/format.js";

const RATES = Object.keys(view.RATES);
const sets = Object.fromEntries(
  ["pce", "cpi"].map((index) => {
    const data = payload(index);
    return [
      index,
      {
        data,
        file: readJson(`${index}_breakdown.json`),
        history: readJson(`${index}_breakdown_history.json`),
        root: data.rows.find((r) => r.id === view.INDEXES[index].root),
      },
    ];
  }),
);
const base = {
  ...Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, v.fallback])),
  view: "change",
};
const numbers = ({ data, history }, m) => view.monthNumbers(data.rows, history, m);
const compare = (set, from, to) =>
  view.index(view.between(set.data.rows, numbers(set, from), numbers(set, to)));

test("Change: the later date's numbers are the pipeline's, for every row and rate, and the change is To minus From", () => {
  for (const set of Object.values(sets)) {
    const [from, to] = [shift(set.data.as_of, -12), set.data.as_of];
    const idx = compare(set, from, to);
    const before = view.atMonth(set.data.rows, set.history, from);
    set.file.rows.forEach((r, i) =>
      RATES.forEach((k) => {
        const row = idx.byId.get(r.id);
        for (const what of ["rate", "contribution"]) {
          if (r[what][k] === null) assert.equal(row[what][k], null, `${r.id} ${what} ${k}`);
          else
            assert.ok(
              Math.abs(row[what][k] - r[what][k]) < 2e-6 * Math.max(1, Math.abs(r[what][k])),
              `${r.id} ${what} ${k}: ${row[what][k]} ${r[what][k]}`,
            );
        }
        const [a, b] = [before[i].contribution[k], row.contribution[k]];
        if (a === null || b === null) assert.equal(row.diff[k], null);
        else assert.ok(Math.abs(row.diff[k] - (b - a)) < 1e-8);
      }),
    );
  }
});

test("Change from the previous month is the pipeline's own change from last month", () => {
  for (const set of Object.values(sets)) {
    const idx = compare(set, shift(set.data.as_of, -1), set.data.as_of);
    for (const r of set.file.rows)
      for (const k of RATES) {
        if (r.change[k] !== null)
          assert.ok(
            Math.abs(idx.byId.get(r.id).diff[k] - r.change[k]) <
              4e-6 * Math.max(1, Math.abs(r.contribution[k])),
            `${r.id} ${k}`,
          );
      }
  }
});

test("the line above the table and the gap come from unrounded values", () => {
  const { pce } = sets;
  const to = pce.data.as_of;
  const from = shift(to, -11);
  const idx = compare(pce, from, to);
  const [was, now] = [from, to].map((m) => pce.history.rows["1"].yy[pce.history.months.indexOf(m)]);
  assert.equal(
    view.changeLine(idx, base, { from, to }),
    `PCE y/y: ${rate(was, 1)}% in ${month(from)}, ${rate(now, 1)}% in ${month(to)}.`,
  );
  // a change worked out by hand from BEA's raw tables is in tests/test_pce_breakdown_vintage.py
  const sum = ["73", "371", "374"].reduce((a, id) => a + idx.byId.get(id).diff.yy, 0);
  const total = idx.byId.get("1").diff.yy;
  const text = view.changeGapText(idx, base, view.visible(pce.data, idx, base, view.defaultOpen(idx, "1")));
  assert.ok(
    text.includes(
      `sum to ${signed(sum, 2)} pp, compared with ${signed(total, 2)} pp for PCE, a difference of ${Math.abs(sum - total) < 0.005 ? "less than 0.01" : signed(sum - total, 2)} pp.`,
    ),
    text,
  );
});

test("every level adds up within the gap stated, at every rate, for both indexes", () => {
  for (const [index, set] of Object.entries(sets))
    for (const steps of [1, 3, 12]) {
      const idx = compare(set, shift(set.data.as_of, -steps), set.data.as_of);
      const s0 = { ...base, from: view.INDEXES[index].root };
      for (const k of RATES) {
        const s = { ...s0, rate: k };
        const rows = view.visible(set.data, idx, s, view.allOpen(idx, s.from));
        const text = view.changeGapText(idx, s, rows);
        const step = 10 ** -view.digitsFor(s);
        const gapOf = (id) => {
          const kids = idx.kids.get(id).map((c) => idx.byId.get(c).diff[k]);
          const whole = idx.byId.get(id).diff[k];
          return whole === null || kids.includes(null)
            ? null
            : Math.abs(kids.reduce((a, b) => a + b, 0) - whole);
        };
        if (idx.byId.get(s.from).diff[k] === null) {
          assert.equal(text, "");
          continue;
        }
        const stated = Number(/a difference of (?:less than )?[+−]?([\d.]+) pp/.exec(text)[1]);
        assert.ok(gapOf(s.from) <= stated + step / 2 + 1e-9, `${index} ${k}: ${text}`);
        const largest = Number(
          (/largest difference between a total and the sum of its components is ([\d.]+) pp/.exec(text) ??
            /within ([\d.]+) pp/.exec(text))[1],
        );
        for (const r of rows)
          if (r.open && r.row.id !== s.from) {
            const g = gapOf(r.row.id);
            if (g === null) assert.match(text, /are not compared/);
            else assert.ok(g <= largest + 0.05 + 1e-9, `${index} ${k} ${r.row.name}: ${g} > ${largest}`);
          }
      }
    }
});

test("dates: never the same, never From after To, and the first month", () => {
  for (const { data } of Object.values(sets)) {
    const months = data.all_months;
    const [first, last] = [months[0], months.at(-1)];
    for (const from of [first, months[1], months[14], months.at(-2), last])
      for (const to of [first, months[1], months[14], months.at(-2), last])
        for (const chosen of ["vfrom", "vto"]) {
          const d = view.orderDates(months, from, to, chosen);
          assert.ok(
            d.from < d.to && months.includes(d.from) && months.includes(d.to),
            `${from} ${to} ${chosen}: ${d.from} ${d.to}`,
          );
          if (from < to) assert.deepEqual(d, { from, to });
          else if (chosen === "vfrom" && from !== last) assert.equal(d.from, from);
          else if (chosen === "vto" && to !== first) assert.equal(d.to, to);
        }
  }
  assert.deepEqual(view.changeDates({ versus: "12", vto: "2026-10" }), { from: "2025-10", to: "2026-10" });
  assert.deepEqual(view.changeDates({ versus: "custom", vfrom: "2025-11", vto: "2026-10" }), {
    from: "2025-11",
    to: "2026-10",
  });
});

test("a date that cannot be used says why; October 2025 CPI is never filled in", () => {
  const { pce, cpi } = sets;
  assert.equal(view.cannot(cpi.data, "yy", "2025-10"), "not available");
  assert.equal(view.cannot(cpi.data, "yy", "2026-10"), "requires Oct 2025, not available");
  assert.equal(view.cannot(cpi.data, "yy", "2026-11"), "");
  assert.equal(view.cannot(cpi.data, "yy", "2025-11"), "");
  assert.equal(view.cannot(pce.data, "yy", "2025-10"), "");
  assert.equal(view.cannot(pce.data, "yy", pce.data.all_months[0]), "y/y contributions not available");
  assert.equal(view.cannot(pce.data, "yy", shift(pce.data.as_of, 1)), "not published yet");
  assert.equal(view.cannot(pce.data, "yy", "1999-01"), "before the first month");
  // a usable month has a contribution for the total, and an unusable one has none
  for (const set of Object.values(sets))
    for (const m of set.data.all_months) {
      const root = view.atMonth([set.root], set.history, m)[0];
      for (const k of RATES)
        assert.equal(
          root.contribution[k] === null,
          view.cannot(set.data, k, m) !== "",
          `${set.data.index} ${m} ${k}`,
        );
    }
  const idx = compare(cpi, "2025-10", "2026-11");
  for (const r of idx.byId.values())
    for (const k of RATES) assert.ok(r.was.contribution[k] === null && r.diff[k] === null, r.id);
  assert.match(
    view.changeLine(idx, base, { from: "2025-10", to: "2026-11" }),
    /not available for Oct 2025, 3\.7% in Nov 2026\.$/,
  );
});

test("order, and the download: both dates, both weights, and the change", () => {
  const { pce } = sets;
  const idx = compare(pce, "2025-11", "2026-10");
  const s = { ...base, layout: "ranked", corder: "size", order: "rate" };
  const sizes = view.visible(pce.data, idx, s, new Set()).map((r) => Math.abs(r.row.diff.yy ?? 0));
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => b - a),
  );
  // the order of Bars has no effect here
  const rows = view.visible(pce.data, idx, { ...base, order: "rate" }, view.defaultOpen(idx, "1"));
  assert.deepEqual(
    rows.map((r) => r.row.id),
    ["1", "73", "371", "113", "169", "374", "375", "153", "xh"],
  );
  const csv = view.changeTable(pce.data, rows, base, { from: "2025-11", to: "2026-10" }, { release: "x" });
  assert.equal(csv.name, "pce-by-category-change-1-yy-2025-11-to-2026-10");
  for (const r of csv.rows) {
    assert.equal(r.length, csv.columns.length);
    const row = idx.byId.get(r[0]);
    assert.deepEqual(r.slice(4, 11), [
      row.was.rate.yy,
      row.rate.yy,
      row.was.share_start.yy,
      row.share_start.yy,
      row.was.contribution.yy,
      row.contribution.yy,
      row.diff.yy,
    ]);
  }
});
