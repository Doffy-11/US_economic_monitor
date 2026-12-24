import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { ALIASES, NAMES, normalise, read, write } from "../src/lib/url.js";

test("every name belongs to a section and is unique", () => {
  const sections = [
    "chart",
    "pulse",
    "moved",
    "breadth",
    "path",
    "breakdown",
    "alt",
    "parts",
    "supply",
    "expect",
    "overview",
    "labor",
    "people",
    "openings",
    "wages",
    "jobs",
    "hiring",
    "activity",
    "consumers",
    "housing",
    "business",
    "gdp",
    "nowcast",
    "pce",
    "cpi",
    "production",
    "calendar",
  ];
  assert.equal(new Set(NAMES).size, NAMES.length);
  for (const name of NAMES) assert.ok(sections.includes(name.split("-")[0]), name);
  for (const target of Object.values(ALIASES)) assert.ok(NAMES.includes(target), target);
});

test("every setting the page uses is registered", () => {
  const folder = new URL("../src/lib/", import.meta.url);
  const used = new Set();
  for (const file of readdirSync(folder)) {
    const text = readFileSync(new URL(file, folder), "utf8");
    for (const m of text.matchAll(/url\.(?:get|set)\(\s*"([a-z-]+)"/g)) used.add(m[1]);
    for (const m of text.matchAll(/(?:dates|dateChoice)\(\s*"[a-z-]+",\s*"([a-z-]+)"/g)) used.add(m[1]);
    for (const m of text.matchAll(/\b(?:pick|get)\(\s*"([a-z]+-[a-z-]+)"/g)) used.add(m[1]);
    // settings declared as data, read through url.get(setting.name, ...)
    for (const m of text.matchAll(/name: "([a-z]+-[a-z-]+)",\s*(?:values|label)[:,]/g)) used.add(m[1]);
    if (file === "topics.js") for (const m of text.matchAll(/"([a-z]+-index)"/g)) used.add(m[1]); // read by the redirects alone
  }
  for (const f of ["labor-view.js", "activity-view.js"])
    for (const m of readFileSync(new URL(f, folder), "utf8").matchAll(/pick(?: =|:) "([a-z-]+)"/g))
      used.add(m[1]);
  assert.ok(used.size >= NAMES.length - 0, `found ${[...used]}`);
  for (const name of used) assert.ok(NAMES.includes(name), name);
});

test("old links keep working, and a new name wins over its old alias", () => {
  assert.equal(
    normalise("?range=1y&index=pce&scope=ex").toString(),
    "pulse-range=1y&moved-index=pce&breadth-scope=ex",
  );
  assert.equal(normalise("?index=cpi&moved-index=pce").get("moved-index"), "pce");
  assert.equal(normalise("?moved-index=pce&index=cpi").get("moved-index"), "pce");
  assert.equal(
    normalise("?hiring-scope=manufacturing&hiring-range=all").toString(),
    "hiring-scope=manufacturing&hiring-range=all",
  ); // Breadth of hiring has its page again
  assert.equal(normalise("?utm_source=x&pulse-range=all").toString(), "pulse-range=all"); // unknown names dropped
});

test("read falls back on missing or invalid values", () => {
  const p = normalise("?moved-index=xyz&pulse-range=1y");
  assert.equal(read(p, "moved-index", ["cpi", "pce"], "cpi"), "cpi");
  assert.equal(read(p, "pulse-range", ["1y", "5y"], "5y"), "1y");
  assert.equal(read(p, "breadth-index", ["cpi", "pce"], "pce"), "pce");
  assert.equal(
    read(normalise("?pulse-range=7"), "pulse-range", (v) => /^\d+$/.test(v), "x"),
    "7",
  );
  assert.throws(() => read(p, "no-such-setting", [], null));
});

test("defaults are not written, so a plain view has a plain address", () => {
  const p = new URLSearchParams();
  write(p, "moved-index", "pce", "cpi");
  write(p, "moved-basis", "core", "core");
  assert.equal(p.toString(), "moved-index=pce");
  write(p, "moved-index", "cpi", "cpi");
  assert.equal(p.toString(), "");
  assert.throws(() => write(p, "index", "pce", "cpi"));
});
