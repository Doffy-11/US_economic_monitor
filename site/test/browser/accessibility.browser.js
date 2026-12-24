// Every page, light and dark, laptop and phone: no WCAG 2.2 AA violations found by axe; the
// panels close with Escape and give focus back to the row that opened them; phones have no
// sideways scroll. Needs a running preview (npx astro preview) and Chrome: `npm run test:browser`.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import puppeteer from "puppeteer-core";
import { closeBrowser } from "./close.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
const PAGES = [
  "inflation/",
  "chart-builder/",
  "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val.cpi_median*mm.pce*idx.atl_bie*val.pce_ge3*val*h",
  "inflation/pce/?pce-show=categories",
  "inflation/all-measures/",
  "inflation/all-measures/?alt-open=none&alt-view=months",
  "inflation/all-measures/?alt-view=months",
  "inflation/what-moved-this-month/",
  "inflation/how-widespread/",
  "inflation/path-to-2-percent/",
  "methods/",
  "inflation/pce/?pce-show=categories&breakdown-view=change",
  "inflation/cpi/?cpi-show=categories&breakdown-view=change&breakdown-row=SA0E",
  "inflation/pce/?pce-show=categories&breakdown-row=374",
  "inflation/all-measures/?alt-row=core",
  "inflation/cpi/?cpi-show=categories",
  "inflation/cpi/?cpi-show=categories&breakdown-view=months&breakdown-to=2025-12",
  "inflation/pce/?parts-split=goods",
  "inflation/cpi/?parts-split=goods&parts-what=rate",
  "inflation/pce/?parts-split=supply",
  "inflation/pce/?parts-split=cyclical",
  "inflation/expectations/",
  "inflation/expectations/?expect-who=households&expect-house=people",
  "inflation/expectations/?expect-who=businesses",
  "404.html",
  "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=371",
  "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val.be5*val.ny_sce_1y*val",
  "inflation/what-moved-this-month/?moved-item=New%20motor%20vehicles",
];
let browser;
before(async () => {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(() => closeBrowser(browser));

async function open(path, width, theme = "light") {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((t) => localStorage.setItem("theme", t), theme);
  await page.setViewport({ width, height: 900 });
  await page.goto(BASE + path, { waitUntil: "networkidle0" });
  return page;
}

for (const theme of ["light", "dark"]) {
  for (const width of [1440, 390]) {
    test(`WCAG 2.2 AA, ${theme}, ${width} px: no violations on any page`, async () => {
      const found = [];
      for (const path of PAGES) {
        const page = await open(path, width, theme);
        await page.evaluate(AXE);
        const res = await page.evaluate(() =>
          axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
          }),
        );
        for (const v of res.violations) found.push(`${path || "/"} ${v.id} (${v.nodes.length})`);
        if (width < 600)
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
            0,
            `${path}: sideways scroll`,
          );
        await page.close();
      }
      assert.deepEqual(found, []);
    });
  }
}

for (const [path, row, panel] of [
  ["inflation/pce/?pce-show=categories", 'tr[data-id="374"] .pick', "#breakdown-detail"],
  ["inflation/all-measures/", 'tr[data-id="core"] .pick', "#alt-detail"],
]) {
  test(`${path}: Escape closes the panel and returns to the row that opened it`, async () => {
    for (const width of [1440, 390]) {
      const page = await open(path, width);
      await page.focus(row);
      await page.keyboard.press("Enter");
      await page.waitForFunction((p) => !document.querySelector(p).hidden, {}, panel);
      await page.keyboard.press("Escape");
      assert.ok(await page.$eval(panel, (e) => e.hidden), `${width}: closed`);
      assert.ok(
        await page.evaluate((r) => document.activeElement === document.querySelector(r), row),
        `${width}: focus back on the row`,
      );
      await page.close();
    }
  });
}
