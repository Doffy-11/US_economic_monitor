import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as overview from "../src/lib/overview.js";
import { TOPICS, redirect } from "../src/lib/topics.js";
import { NAMES } from "../src/lib/url.js";

test("every setting belongs to exactly one topic page", () => {
  for (const name of NAMES) assert.equal(TOPICS.filter((t) => t.prefix && name.startsWith(t.prefix)).length, 1, name);
  assert.deepEqual(TOPICS.map((t) => t.label), ["Overview", "Pulse", "What moved", "Breadth", "Path to 2%", "Gauges", "Notes"]);
});

test("old one-page links go to the right page with that page's settings only", () => {
  assert.equal(redirect("", ""), null);
  assert.equal(redirect("?junk=1", ""), null);
  assert.deepEqual(redirect("", "#breadth"), { path: "breadth/", search: "" });
  assert.deepEqual(redirect("", "#release-note"), { path: "notes/", search: "" });
  assert.deepEqual(redirect("?breadth-index=cpi&path-pace=0.25", "#path"), { path: "path/", search: "?path-pace=0.25" });
  assert.deepEqual(redirect("?breadth-index=cpi&breadth-range=1y", ""), { path: "breadth/", search: "?breadth-index=cpi&breadth-range=1y" });
  // names from before the prefixes: range was Pulse's, index What moved's, breadth the breadth range
  assert.deepEqual(redirect("?range=1y", ""), { path: "pulse/", search: "?pulse-range=1y" });
  assert.deepEqual(redirect("?index=pce&basis=yoy", "#moved"), { path: "what-moved/", search: "?moved-index=pce&moved-basis=yoy" });
  assert.deepEqual(redirect("?breadth=all&scope=ex", "#breadth"), { path: "breadth/", search: "?breadth-range=all&breadth-scope=ex" });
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
