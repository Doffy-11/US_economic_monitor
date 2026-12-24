import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as overview from "../src/lib/overview.js";
import { COMPARE_RULES, TOPICS, moves, owns, redirect, resolve } from "../src/lib/topics.js";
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
  assert.deepEqual(redirect("?supply-scope=core", ""), {
    path: "inflation/pce/",
    search: "?supply-scope=core",
  });
  assert.deepEqual(redirect("?breadth-index=cpi&path-pace=0.25", "#path"), {
    path: "inflation/path-to-2-percent/",
    search: "?path-pace=0.25",
  });
  assert.deepEqual(redirect("?breadth-index=cpi&breadth-range=1y", ""), {
    path: "inflation/how-widespread/",
    search: "?breadth-index=cpi&breadth-range=1y",
  });
  // names from before the prefixes: range was Pulse's, index What moved's, breadth the breadth range
  assert.deepEqual(redirect("?range=1y", ""), { path: "chart-builder/", search: "?pulse-range=1y" });
  assert.deepEqual(redirect("?index=pce&basis=yoy", "#moved"), {
    path: "inflation/what-moved-this-month/",
    search: "?moved-index=pce&moved-basis=yoy",
  });
  assert.deepEqual(redirect("?breadth=all&scope=ex", "#breadth"), {
    path: "inflation/how-widespread/",
    search: "?breadth-range=all&breadth-scope=ex",
  });
});

test("the overview table carries the pipeline's latest rates", () => {
  const rates = readJson("rates.json");
  const rows = overview.rows(rates);
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Headline CPI", "Core CPI", "Headline PCE", "Core PCE"],
  );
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
  for (const m of all)
    assert.ok(
      m.rules.every((r) => TOPICS.some((t) => t.path === r.to)) &&
        !m.rules.at(-1).if &&
        !TOPICS.some((t) => t.path === m.from),
      m.from,
    );
  const plain = (old) => {
    const found = all.find((m) => m.from === old);
    return found && resolve(found.rules, "").path;
  };
  // every address the site had before the monitors (December 2026), except those that did not move
  for (const old of [
    "all-measures/",
    "expectations/",
    "what-moved-this-month/",
    "how-widespread/",
    "path-to-2-percent/",
  ]) {
    assert.equal(plain(old), `inflation/${old}`);
  }
  for (const [old, to] of [
    ["alternative-measures/", "all-measures/"],
    ["underlying-inflation/", "all-measures/"],
    ["gauges/", "all-measures/"],
    ["pce-breakdown/", "pce/"],
    ["breakdown/", "pce/"],
    ["contributions-over-time/", "pce/"],
    ["goods-housing-services/", "pce/"],
    ["supply-and-demand/", "pce/"],
    ["what-moved/", "what-moved-this-month/"],
    ["breadth/", "how-widespread/"],
    ["path/", "path-to-2-percent/"],
    ["release-notes/", ""],
    ["notes/", ""],
  ])
    assert.equal(plain(old), `inflation/${to}`, old);
  for (const old of ["inflation-rates/", "pulse/"]) assert.equal(plain(old), "chart-builder/", old);
});

test("a former address opens the right page and view, with its settings", () => {
  const go = (from, search = "") => {
    const to = resolve(moves().find((m) => m.from === from).rules, search);
    return to.path + to.search;
  };
  for (const [from, search, to] of [
    ["inflation/breakdown/", "", "inflation/pce/?pce-show=categories"],
    [
      "inflation/breakdown/",
      "?breakdown-view=months&breakdown-row=153",
      "inflation/pce/?breakdown-view=months&breakdown-row=153&pce-show=categories",
    ],
    [
      "breakdown/",
      "?breakdown-index=cpi&breakdown-rate=mm",
      "inflation/cpi/?breakdown-rate=mm&cpi-show=categories",
    ],
    // the old page opened on core
    ["inflation/contributions-over-time/", "", "inflation/pce/?parts-split=goods"],
    [
      "inflation/contributions-over-time/",
      "?parts-index=cpi&parts-rate=3m",
      "inflation/cpi/?parts-rate=3m&parts-split=goods",
    ],
    [
      "inflation/contributions-over-time/",
      "?parts-split=cyclical&parts-what=rate",
      "inflation/pce/?parts-split=cyclical&parts-what=rate",
    ],
    ["inflation/contributions-over-time/", "?supply-range=1y", "inflation/pce/?supply-range=1y"],
    ["supply-and-demand/", "", "inflation/pce/?supply-scope=headline"],
    ["supply-and-demand/", "?supply-scope=core", "inflation/pce/?supply-scope=core"],
    [
      "labor/by-industry/",
      "?breakdown-view=change",
      "labor/jobs/?breakdown-view=change&jobs-show=industries",
    ],
    [
      "labor/contributions-over-time/",
      "?jobs-split=health&jobs-range=all",
      "labor/jobs/?jobs-split=health&jobs-range=all",
    ],
    [
      "labor/contributions-over-time/",
      "?jobs-split=hiring&hiring-span=6&jobs-range=all",
      "labor/breadth-of-hiring/?hiring-span=6&hiring-range=all",
    ],
    ["all-measures/", "?alt-view=months&alt-out=73.153", "inflation/make-your-own-measure/?alt-out=73.153"],
    ["all-measures/", "?alt-view=months", "inflation/all-measures/?alt-view=months"],
  ])
    assert.equal(go(from, search), to);
  // the home page once held them all
  assert.deepEqual(redirect("?breakdown-index=cpi", ""), {
    path: "inflation/cpi/",
    search: "?cpi-show=categories",
  });
  assert.deepEqual(redirect("?alt-out=73", ""), resolve(COMPARE_RULES, "?alt-out=73"));
  assert.deepEqual(redirect("?pce-show=categories", ""), {
    path: "inflation/pce/",
    search: "?pce-show=categories",
  });
});
