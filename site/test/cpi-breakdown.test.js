// Inflation by category, CPI: the numbers on the page are the pipeline's, and every dash has a reason.
import assert from "node:assert/strict";
import test from "node:test";

import { payload } from "../src/lib/breakdown-data.js";
import * as view from "../src/lib/breakdown-view.js";
import { readJson } from "../src/lib/data.js";
import { shift } from "../src/lib/format.js";

const file = readJson("cpi_breakdown.json");
const history = readJson("cpi_breakdown_history.json");
const data = payload("cpi");
const idx = view.index(data.rows);
const base = {
  ...Object.fromEntries(Object.entries(view.SETTINGS).map(([k, v]) => [k, v.fallback])),
  index: "cpi",
  from: "SA0",
  month: data.as_of,
};

test("the CPI tree opens on food, energy and core, in BLS order", () => {
  const rows = view.visible(data, idx, base, view.defaultOpen(idx, "SA0"));
  assert.deepEqual(
    rows.map((r) => r.row.id),
    ["SA0", "SAF1", "SA0E", "SACE", "SEHF", "SA0L1E", "SACL1E", "SASLE"],
  );
  assert.equal(view.visible(data, idx, base, view.allOpen(idx, "SA0")).length, file.rows.length);
  assert.equal(view.indexOf(idx).agency, "BLS");
  assert.equal(view.indexOf(view.index(payload("pce").rows)).agency, "BEA");
  for (const ix of Object.values(view.INDEXES))
    for (const id of [ix.root, ix.core, ...ix.starts, ...ix.open])
      assert.ok(
        readJson(`${ix.label.toLowerCase()}_breakdown.json`).rows.some((r) => r.id === id),
        id,
      );
});

test("a past month shows the pipeline's rates, weights and contributions", () => {
  for (const month of [data.as_of, "2026-01", "2025-11", "2025-10", "2021-06", "2012-06"]) {
    const at = view.atMonth(data.rows, history, month);
    const i = history.months.indexOf(month);
    for (const row of at) {
      const h = history.rows[row.id];
      for (const k of ["mm", "3m", "6m", "yy"]) {
        assert.equal(row.rate[k] ?? null, h[k][i], `${row.id} ${k} ${month}`);
        assert.equal(row.contribution[k] ?? null, h.points[k][i], `${row.id} ${k} ${month} contribution`);
      }
    }
  }
});

test("every dash has a reason, in every month from 2012", () => {
  let dashes = 0;
  const from = history.months.indexOf("2012-01");
  for (let i = from; i < history.months.length; i++) {
    const month = history.months[i];
    for (const row of data.rows) {
      const h = history.rows[row.id];
      for (const k of ["mm", "3m", "6m", "yy"]) {
        for (const [what, value] of [
          ["rate", h[k][i]],
          ["contribution", h.points[k][i]],
        ]) {
          if (value !== null) continue;
          dashes++;
          assert.ok(view.why(data, row, k, month, what), `${row.name} (${row.id}), ${k}, ${month}, ${what}`);
        }
      }
    }
  }
  assert.ok(dashes > 1000);
  for (const row of data.rows) {
    for (const k of ["mm", "3m", "6m", "yy"]) {
      if (row.share_start[k] === null)
        assert.ok(view.why(data, row, k, data.as_of, "share"), `${row.id} ${k} share`);
      if (row.change[k] === null)
        assert.ok(view.why(data, row, k, data.as_of, "change"), `${row.id} ${k} change`);
    }
  }
  assert.match(view.why(data, idx.byId.get("SA0"), "yy", "2025-10"), /data for Oct 2025 are not available/);
  assert.match(view.why(data, idx.byId.get("SA0"), "mm", shift("2025-10", 1)), /Oct 2025/);
});

test("the gap between the main parts and the total is stated for both indexes", () => {
  for (const index of ["pce", "cpi"]) {
    const d = payload(index);
    const x = view.index(d.rows);
    for (const rate of ["mm", "3m", "6m", "yy"]) {
      const g = view.mainGap(x, rate);
      const root = x.byId.get(view.INDEXES[index].root);
      assert.ok(Math.abs(g.sum - g.total - g.gap) < 1e-9 && g.total === root.contribution[rate]);
      assert.match(
        view.mainGapText(x, { ...base, rate }),
        new RegExp(
          `^Food[a-z ]*, energy and core sum to .* pp, compared with .* pp for ${index.toUpperCase()}, a difference of `,
        ),
      );
    }
  }
});
