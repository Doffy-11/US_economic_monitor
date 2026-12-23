// The menu, in the order and words chosen (docs/DECISIONS.md), and the same names on every page.
// The built pages are read with BUILT=1: `make site` does so after its build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { TOPICS, groups, nameOf } from "../src/lib/topics.js";

const MENU = [
  [null, ["Overview"]],
  ["Data", ["Compare inflation measures", "Inflation expectations"]],
  ["Breakdown", ["By category", "By goods, housing and services", "By supply and demand", "What moved this month", "Inflation breadth"]],
  ["Tools", ["Build a chart", "Path to 2%"]],
  ["Reference", ["Release notes", "Methods and glossary"]],
];
const FULL = { "By category": "Inflation by category", "By goods, housing and services": "Inflation by goods, housing and services", "By supply and demand": "Inflation by supply and demand" };
const dist = new URL("../dist/", import.meta.url);
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

test("the menu has these groups and pages, in this order; three pages have a longer name outside it", () => {
  assert.deepEqual(groups().map((g) => [g.group, g.items.map((t) => t.label)]), MENU);
  for (const t of TOPICS) assert.equal(nameOf(t.id), FULL[t.label] ?? t.label);
});

test("built pages: menu, page title and tab title agree; the Overview names every page once", { skip: !process.env.BUILT && "after a build: make site" }, () => {
  for (const t of TOPICS) {
    const html = readFileSync(new URL(`${t.path}index.html`, dist), "utf8");
    const nav = html.match(/<nav id="site-nav"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...nav.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]), MENU.flatMap(([, x]) => x), t.path);
    assert.deepEqual([...nav.matchAll(/<p class="nav-heading"[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]), MENU.slice(1).map(([g]) => g), t.path);
    assert.equal(nav.match(/<a [^>]*aria-current="page"[^>]*>([^<]*)</)[1], t.label);
    assert.equal(html.match(/<title>([^<]*)</)[1], `${nameOf(t.id)} · US Inflation Monitor`);
    assert.equal(html.match(/<h2[^>]*>([^<]*)</)[1], nameOf(t.id));
  }
  const list = readFileSync(new URL("index.html", dist), "utf8").match(/<div class="page-groups"[\s\S]*?<\/section>/)[0];
  // the pages named in the two lists at the top are not listed again
  const ABOVE = ["Inflation expectations", "Build a chart", "Path to 2%"];
  assert.deepEqual([...list.matchAll(/<h4[^>]*>([^<]*)</g)].map((m) => m[1]), ["Data", "Breakdown", "Reference"]);
  const items = [...list.matchAll(/<a [^>]*>([^<]*)<\/a><span[^>]*>([^<]*)</g)];
  assert.deepEqual(items.map((m) => m[1]), MENU.slice(1).flatMap(([, x]) => x.filter((l) => !ABOVE.includes(l)).map((l) => FULL[l] ?? l)));
  assert.ok(items.every((m) => m[2].length > 20 && m[2].length < 100));
});

test("no old page name is left: in the built pages, the data they load, the scripts and the docs", () => {
  const OLD = [/\bAll measures\b(?! of)/, /\bChart builder\b/, /\bHow widespread\b/i, /(?<!by )\bGoods, housing and services\b/, /\bSupply and demand\b/, /(?<!Consumer |Inflation |Business )\bExpectations\b/,
    /How high is inflation\?/, /What is behind it\?/, /What could come next\?/];
  const found = [];
  const look = (where, text) => OLD.forEach((re) => re.test(text) && found.push(`${where}: ${text.match(re)[0]} … ${text.slice(Math.max(0, text.search(re) - 40), text.search(re) + 50)}`));
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : [new URL(e.name, dir)]));
  if (process.env.BUILT) for (const f of walk(dist)) {
    if (/\.html$/.test(f.pathname)) {
      const html = readFileSync(f, "utf8");
      look(f.pathname, plain(html));
      look(f.pathname, [...html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(" "));
    } else if (/\.(js|csv|json)$/.test(f.pathname)) look(f.pathname, readFileSync(f, "utf8"));
  }
  for (const f of ["README.md", "AGENTS.md", "docs/PLAN.md", "docs/DESIGN.md", "docs/METHODS.md", "site/content/methods.md"]) look(f, readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").replace(/Survey of Consumer\s+Expectations/g, ""));
  assert.deepEqual(found, []);
});
