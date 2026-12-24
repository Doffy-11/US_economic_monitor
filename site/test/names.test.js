// The menu, in the order and words chosen (docs/DECISIONS.md), and the same names on every page.
// The built pages are read with BUILT=1: `make site` does so after its build.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { MONITORS, TOPICS, groups, nameOf, shared } from "../src/lib/topics.js";

const MENU = [
  [null, ["Overview"]],
  ["Data", ["Compare inflation measures", "PCE", "CPI", "Inflation expectations"]],
  ["Breakdown", ["What moved this month", "Inflation breadth"]],
  ["Tools", ["Path to 2%", "Make your own measure"]],
];
const LABOR = [
  [null, ["Overview"]],
  [
    "Data",
    [
      "Compare labor market measures",
      "Jobs",
      "Unemployment and participation",
      "Openings, hiring and quits",
      "Wages and labor costs",
    ],
  ],
  ["Breakdown", ["What moved this month", "Breadth of hiring"]],
];
const ACTIVITY = [
  [null, ["Overview"]],
  [
    "Data",
    [
      "Compare real activity measures",
      "GDP",
      "GDP nowcasts",
      "Consumers",
      "Housing",
      "Business and industry",
    ],
  ],
  ["Breakdown", ["What moved this month", "Breadth of production"]],
];
const TOP = [
  ["Inflation", "Labor market", "Real activity"],
  ["Build a chart", "Calendar", "Methods"],
]; // the monitors with live pages, and the pages they share
const FULL = {
  PCE: "PCE inflation",
  CPI: "CPI inflation",
  "Make your own measure": "Make your own inflation measure",
  Calendar: "Release calendar",
  Methods: "Methods and glossary",
};
const LONG = {
  overview: "Inflation overview",
  moved: "What moved in prices this month",
  labor: "Labor market overview",
  jobs_moved: "What moved in jobs this month",
  activity: "Real activity overview",
  spending_moved: "What moved in consumer spending this month",
};
const dist = new URL("../dist/", import.meta.url);
const plain = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

test("the top bar and the menu have these groups and pages, in this order; some have a longer name outside them", () => {
  assert.deepEqual([MONITORS.map((m) => m.label), shared().map((t) => t.label)], TOP);
  assert.deepEqual(
    groups("inflation").map((g) => [g.group, g.items.map((t) => t.label)]),
    MENU,
  );
  assert.deepEqual(
    groups("labor").map((g) => [g.group, g.items.map((t) => t.label)]),
    LABOR,
  );
  assert.deepEqual(
    groups("activity").map((g) => [g.group, g.items.map((t) => t.label)]),
    ACTIVITY,
  );
  for (const t of TOPICS) assert.equal(nameOf(t.id), LONG[t.id] ?? FULL[t.label] ?? t.label);
});

test(
  "built pages: menu, page title and tab title agree; the Overviews do not repeat the menu",
  { skip: !process.env.BUILT && "after a build: make site" },
  () => {
    for (const t of TOPICS) {
      const html = readFileSync(new URL(`${t.path}index.html`, dist), "utf8");
      const part = (id) => html.match(new RegExp(`<nav id="${id}"[\\s\\S]*?</nav>`))?.[0] ?? "";
      const links = (nav) => [...nav.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);
      const menu = { labor: LABOR, activity: ACTIVITY }[t.monitor] ?? MENU;
      const mine = t.monitor ? menu.flatMap(([, x]) => x) : []; // the shared pages have no left menu
      assert.deepEqual(links(part("site-top")), TOP.flat(), t.path);
      assert.deepEqual(links(part("site-nav")), mine, t.path);
      assert.deepEqual(
        links(part("menu")),
        [...TOP[0], ...mine, ...TOP[1]],
        `${t.path}: phones, the monitors first`,
      );
      if (t.monitor)
        assert.deepEqual(
          [...part("site-nav").matchAll(/<p class="nav-heading"[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]),
          menu.slice(1).map(([g]) => g),
          t.path,
        );
      assert.equal(
        part(t.monitor ? "site-nav" : "site-top").match(/<a [^>]*aria-current="page"[^>]*>([^<]*)</)[1],
        t.label,
      );
      assert.equal(
        part("site-top").match(/<a [^>]*aria-current="true"[^>]*>([^<]*)</)?.[1],
        MONITORS.find((m) => m.id === t.monitor)?.label,
      );
      assert.equal(html.match(/<title>([^<]*)</)[1], `${nameOf(t.id)} · US Economic Monitor`);
      assert.equal(html.match(/<h1[^>]*>([^<]*)</)[1], nameOf(t.id));
    }
    for (const m of MONITORS) {
      const html = readFileSync(new URL(`${m.path}index.html`, dist), "utf8");
      const heads = [...html.matchAll(/<h[23][^>]*>([^<{]*)</g)].map((x) => x[1].trim());
      for (const gone of ["Pages", "More pages", "Tools", "What we track"])
        assert.ok(!heads.includes(gone), `${m.id}: ${gone}`);
      // the same order on the three
      const order = [/^Latest (rates|figures)$/, /^What moved/, /^Next releases$/].map((re) =>
        heads.findIndex((h) => re.test(h)),
      );
      assert.ok(
        order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])),
        `${m.id}: ${heads}`,
      );
    }
  },
);

test("no old page name is left: in the built pages, the data they load, the scripts and the docs", () => {
  const OLD = [
    /\bAll measures\b(?! of)/,
    /\bChart builder\b/,
    /\bHow widespread\b/i,
    /\bInflation by goods, housing\b/,
    /\bInflation by supply\b/,
    /\bBy goods, housing\b/,
    /\bBy supply and demand\b/,
    /\bInflation by category\b/,
    /\bContributions to job growth\b/,
    /\brelease notes?\b/i,
    /(?<!Consumer |Inflation |Business )\bExpectations\b/,
    /How high is inflation\?/,
    /What is behind it\?/,
    /What could come next\?/,
  ];
  const found = [];
  const look = (where, text) =>
    OLD.forEach(
      (re) =>
        re.test(text) &&
        found.push(
          `${where}: ${text.match(re)[0]} … ${text.slice(Math.max(0, text.search(re) - 40), text.search(re) + 50)}`,
        ),
    );
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : [new URL(e.name, dir)],
    );
  if (process.env.BUILT)
    for (const f of walk(dist)) {
      if (/\.html$/.test(f.pathname)) {
        const html = readFileSync(f, "utf8");
        look(f.pathname, plain(html));
        look(
          f.pathname,
          [...html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)]
            .map((m) => m[1])
            .join(" "),
        );
      } else if (/\.(js|csv|json)$/.test(f.pathname)) look(f.pathname, readFileSync(f, "utf8"));
    }
  for (const f of [
    "README.md",
    "AGENTS.md",
    "docs/PLAN.md",
    "docs/DESIGN.md",
    "docs/METHODS.md",
    "site/content/methods.md",
  ])
    look(
      f,
      readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").replace(
        /Survey of Consumer\s+Expectations/g,
        "",
      ),
    );
  assert.deepEqual(found, []);
});
