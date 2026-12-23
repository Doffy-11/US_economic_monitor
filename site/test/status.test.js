// "to date" and "preliminary" go with the value wherever it is shown or downloaded.
import assert from "node:assert/strict";
import test from "node:test";

import { catalog, files } from "../src/lib/builder-data.js";
import * as view from "../src/lib/builder-view.js";
import { statusAfter, statusOf } from "../src/lib/status.js";

test("only a series' latest month can be to date or preliminary", () => {
  assert.equal(statusOf({ to_date: "2026-12-21" }, "2026-12", "2026-12"), "to date");
  assert.equal(statusOf({ to_date: "2026-12-21" }, "2026-12", "2026-11"), "");
  assert.equal(statusOf({ preliminary: true }, "2026-12", "2026-12"), "preliminary");
  assert.equal(statusOf({}, "2026-12", "2026-12"), "");
  assert.equal(statusAfter({ preliminary: true }, "2026-12", "2026-12"), ", preliminary");
});

test("Build a chart: the file names the series whose month is still running; other files have no such column", () => {
  const line = (id, rate) => {
    const entry = catalog().find((e) => e.id === id);
    return { entry, rate, unitLabel: view.unitLabel(entry, rate, "m", "2020-01"), points: view.points(entry, files()[id], rate, "m", "2020-01") };
  };
  const span = { from: "2026-10", to: "2026-12" };
  const t = view.table([line("be5", "val"), line("cpi", "yy")], "m", span);
  const i = t.columns.indexOf("status");
  assert.equal(t.rows.find((r) => r[0] === "2026-12")[i], `${line("be5", "val").entry.name}: to date`);
  assert.equal(t.rows.find((r) => r[0] === "2026-11")[i], "");
  assert.ok(!view.table([line("cpi", "yy")], "m", span).columns.includes("status"));
  assert.ok(!view.table([line("be5", "val")], "m", { from: "2026-10", to: "2026-11" }).columns.includes("status"));
});
