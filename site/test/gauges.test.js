import assert from "node:assert/strict";
import test from "node:test";

import { readJson } from "../src/lib/data.js";
import * as gauges from "../src/lib/gauges.js";
import { readdirSync, readFileSync } from "node:fs";
import { published, sorted } from "../src/lib/releases.js";

test("gauges facts line", () => {
  const file = readJson("gauges.json");
  const text = gauges.facts(file);
  assert.match(text, /^CPI, November 2026, 12-month change \(y\/y\), with the 3-month change, annualized \(3m ann\.\) in brackets: median \d\.\d% \(\d\.\d%\), trimmed mean/);
  assert.match(text, /PCE, October 2026, y\/y \(3m ann\.\): median/);
  assert.doesNotMatch(text, /null|NaN|undefined|–|building|fading|close to|usual/);
  assert.equal(Object.keys(file.series).length, 10);
});

test("release notes: newest first, dated by file name", () => {
  const notes = sorted([{ id: "release-2026-11-25" }, { id: "release-2026-12-10" }, { id: "draft" }]);
  assert.deepEqual(notes.map((n) => n.date), ["2026-12-10", "2026-11-25"]);
});

test("release notes: hidden until written and released", () => {
  const notes = sorted([
    { id: "release-2027-01-13", body: "" },
    { id: "release-2026-12-23", body: "Text." },
    { id: "release-2026-12-10", body: "Text." },
  ]);
  assert.deepEqual(published(notes, "2026-12-10").map((n) => n.date), ["2026-12-10"]);
  assert.deepEqual(published(notes, "2026-12-23").map((n) => n.date), ["2026-12-23", "2026-12-10"]);
  assert.deepEqual(published(notes, "2027-01-13").map((n) => n.date), ["2026-12-23", "2026-12-10"]); // empty template
  assert.deepEqual(published(notes, null), []);
});

test("a release note's front-matter date matches its file name", () => {
  const folder = new URL("../../notes/", import.meta.url);
  for (const file of readdirSync(folder).filter((f) => /^release-\d{4}-\d{2}-\d{2}\.md$/.test(f))) {
    const front = readFileSync(new URL(file, folder), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
    const date = front.match(/^date:\s*(\S+)/m)?.[1];
    if (date) assert.equal(date, file.slice(8, 18), file);
  }
});
