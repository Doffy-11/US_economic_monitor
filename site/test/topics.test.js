import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as overview from "../src/lib/overview.js";
import { TOPICS, moves, owns, redirect } from "../src/lib/topics.js";
import { NAMES } from "../src/lib/url.js";

test("every setting belongs to exactly one topic page", async () => {
  for (const name of NAMES) assert.equal(TOPICS.filter((t) => owns(t, name)).length, 1, name);
});

test("the home page keeps its address, and an old link with settings still leaves it", () => {
  assert.equal(redirect("?utm=1", ""), null);
  assert.equal(redirect("?alt-rate=yy", "").path, "inflation/all-measures/");
});

test("old one-page links go to the right page with that page's settings only", () => {
  assert.equal(redirect("", ""), null);
  assert.equal(redirect("?junk=1", ""), null);
  assert.deepEqual(redirect("", "#breadth"), { path: "inflation/how-widespread/", search: "" });
  assert.equal(redirect("", "#release-note"), null, "the release notes were on the Overview, and are gone");
  assert.deepEqual(redirect("?supply-scope=core", ""), { path: "inflation/contributions-over-time/", search: "?supply-scope=core" });
  assert.deepEqual(redirect("?breadth-index=cpi&path-pace=0.25", "#path"), { path: "inflation/path-to-2-percent/", search: "?path-pace=0.25" });
  assert.deepEqual(redirect("?breadth-index=cpi&breadth-range=1y", ""), { path: "inflation/how-widespread/", search: "?breadth-index=cpi&breadth-range=1y" });
  // names from before the prefixes: range was Pulse's, index What moved's, breadth the breadth range
  assert.deepEqual(redirect("?range=1y", ""), { path: "chart-builder/", search: "?pulse-range=1y" });
  assert.deepEqual(redirect("?index=pce&basis=yoy", "#moved"), { path: "inflation/what-moved-this-month/", search: "?moved-index=pce&moved-basis=yoy" });
  assert.deepEqual(redirect("?breadth=all&scope=ex", "#breadth"), { path: "inflation/how-widespread/", search: "?breadth-range=all&breadth-scope=ex" });
});

test("the overview table carries the pipeline's latest rates", () => {
  const rates = readJson("rates.json");
  const rows = overview.rows(rates);
  assert.deepEqual(rows.map((r) => r.name), ["Headline CPI", "Core CPI", "Headline PCE", "Core PCE"]);
  for (const r of rows) {
    const s = rates.series.find((x) => x.id === r.id);
    const [, ...latest] = s.months.find(([m]) => m === s.as_of);
    assert.deepEqual(r.values, latest);
    assert.equal(r.asOf, s.as_of);
  }
  assert.deepEqual(overview.columns(), ["mm", "ann3", "ann6", "yy"]);
});

test("every former address goes to its page, once, and no former address is a page of today", () => {
  const all = moves();
  const from = all.map((m) => m.from);
  assert.equal(new Set(from).size, from.length);
  for (const m of all) assert.ok(TOPICS.some((t) => t.path === m.to) && !TOPICS.some((t) => t.path === m.from), m.from);
  // every address the site had before the monitors (December 2026), except those that did not move
  for (const old of ["all-measures/", "expectations/", "breakdown/", "contributions-over-time/", "what-moved-this-month/", "how-widespread/", "path-to-2-percent/"]) {
    assert.equal(all.find((m) => m.from === old)?.to, `inflation/${old}`);
  }
  for (const [old, to] of [["alternative-measures/", "all-measures/"], ["underlying-inflation/", "all-measures/"], ["gauges/", "all-measures/"], ["pce-breakdown/", "breakdown/"],
    ["goods-housing-services/", "contributions-over-time/"], ["supply-and-demand/", "contributions-over-time/"], ["what-moved/", "what-moved-this-month/"], ["breadth/", "how-widespread/"],
    ["path/", "path-to-2-percent/"], ["release-notes/", ""], ["notes/", ""]]) assert.equal(all.find((m) => m.from === old)?.to, `inflation/${to}`, old);
  for (const old of ["inflation-rates/", "pulse/"]) assert.equal(all.find((m) => m.from === old)?.to, "chart-builder/", old);
  assert.equal(all.find((m) => m.from === "supply-and-demand/").add, "supply-scope=headline");
});
