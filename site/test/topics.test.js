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

test("overview lines carry the pipeline's numbers", () => {
  const rates = readJson("rates.json");
  const cpi = rates.series.find((s) => s.id === "cpi_core");
  const row = cpi.months.find(([m]) => m === cpi.as_of);
  assert.ok(overview.pulse(rates)[1].includes(`12-month ${row[4].toFixed(1)}%; 3-month annualized ${row[2].toFixed(1)}%`), overview.pulse(rates)[1]);
  const b = readJson("breadth.json");
  const m = b.measures.pce_core;
  assert.ok(overview.breadth(b)[1].startsWith(`Core PCE, ${"Oct 2026"}: ${Math.round(m.months.find(([k]) => k === m.as_of)[1])}% of spending`));
  const p = readJson("path.json");
  assert.ok(overview.path(p)[0].includes(`${p.measures.cpi_core.required[1][2].toFixed(2)}%`));
  const g = readJson("gauges.json");
  assert.ok(overview.gauges(g)[0].includes(`median ${g.series.cpi_median.months.at(-1)[2].toFixed(1)}%`));
});

test("overview text states facts only", () => {
  const text = [
    ...overview.pulse(readJson("rates.json")), ...overview.moved(readJson("contributions.json")), ...overview.breadth(readJson("breadth.json")),
    ...overview.path(readJson("path.json")), ...overview.gauges(readJson("gauges.json")),
  ].join(" ");
  assert.doesNotMatch(text, /not available|undefined|NaN/);
  assert.doesNotMatch(text, /building|fading|mixed|steady|close to|soft|firm|faster|slower|strong|weak|usual|likely|expect|will|high|low|elevated|cool|hot/i);
});
