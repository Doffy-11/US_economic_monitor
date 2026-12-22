import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as overview from "../src/lib/overview.js";
import { TOPICS, owns, redirect } from "../src/lib/topics.js";
import { NAMES } from "../src/lib/url.js";

test("every setting belongs to exactly one topic page", async () => {
  for (const name of NAMES) assert.equal(TOPICS.filter((t) => owns(t, name)).length, 1, name);
  assert.deepEqual(TOPICS.map((t) => t.label), ["Overview", "Chart builder", "All measures", "Breakdown", "Goods, housing and services", "What moved this month", "How widespread", "Supply and demand", "Expectations", "Path to 2%", "Release notes", "Methods and glossary"]);
  const { groups } = await import("../src/lib/topics.js");
  assert.deepEqual(groups().map((g) => g.group), [null, "How high is inflation?", "What is behind it?", "What could come next?", "Reference"]);
});

test("old one-page links go to the right page with that page's settings only", () => {
  assert.equal(redirect("", ""), null);
  assert.equal(redirect("?junk=1", ""), null);
  assert.deepEqual(redirect("", "#breadth"), { path: "how-widespread/", search: "" });
  assert.deepEqual(redirect("", "#release-note"), { path: "release-notes/", search: "" });
  assert.deepEqual(redirect("?breadth-index=cpi&path-pace=0.25", "#path"), { path: "path-to-2-percent/", search: "?path-pace=0.25" });
  assert.deepEqual(redirect("?breadth-index=cpi&breadth-range=1y", ""), { path: "how-widespread/", search: "?breadth-index=cpi&breadth-range=1y" });
  // names from before the prefixes: range was Pulse's, index What moved's, breadth the breadth range
  assert.deepEqual(redirect("?range=1y", ""), { path: "chart-builder/", search: "?pulse-range=1y" });
  assert.deepEqual(redirect("?index=pce&basis=yoy", "#moved"), { path: "what-moved-this-month/", search: "?moved-index=pce&moved-basis=yoy" });
  assert.deepEqual(redirect("?breadth=all&scope=ex", "#breadth"), { path: "how-widespread/", search: "?breadth-range=all&breadth-scope=ex" });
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

test("every old address has a redirect page to the new one", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  for (const t of TOPICS.filter((x) => x.old)) {
    for (const old of t.old) {
      const file = new URL(`../src/pages/${old}index.astro`, import.meta.url);
      assert.ok(existsSync(file), old);
      assert.match(readFileSync(file, "utf8"), new RegExp(`to="${t.path}"`), old);
    }
  }
});
