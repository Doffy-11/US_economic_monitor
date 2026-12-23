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
const BASE = process.env.BASE ?? "http://localhost:4321/US_inflation_monitor/";
const PAGES = ["", "chart-builder/", "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val.cpi_median*mm.pce*idx.atl_bie*val.pce_ge3*val*h", "breakdown/", "all-measures/", "all-measures/?alt-open=none&alt-view=months", "all-measures/?alt-view=months", "what-moved-this-month/", "how-widespread/",
  "path-to-2-percent/", "methods/", "breakdown/?breakdown-view=change", "breakdown/?breakdown-view=change&breakdown-index=cpi&breakdown-row=SA0E", "breakdown/?breakdown-row=374", "all-measures/?alt-row=core",
  "breakdown/?breakdown-index=cpi", "breakdown/?breakdown-index=cpi&breakdown-view=months&breakdown-to=2025-12", "contributions-over-time/", "contributions-over-time/?parts-index=cpi&parts-what=rate", "contributions-over-time/?parts-split=supply", "contributions-over-time/?parts-split=cyclical", "expectations/", "expectations/?expect-who=households&expect-house=people", "expectations/?expect-who=businesses", "404.html", "breakdown/?breakdown-view=months&breakdown-row=371", "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val.be5*val.ny_sce_1y*val", "what-moved-this-month/?moved-item=New%20motor%20vehicles"];
let browser;
before(async () => { browser = await puppeteer.launch({ executablePath: CHROME, headless: true }); });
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
        const res = await page.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } }));
        for (const v of res.violations) found.push(`${path || "/"} ${v.id} (${v.nodes.length})`);
        if (width < 600) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${path}: sideways scroll`);
        await page.close();
      }
      assert.deepEqual(found, []);
    });
  }
}

for (const [path, row, panel] of [["breakdown/", 'tr[data-id="374"] .pick', "#breakdown-detail"], ["all-measures/", 'tr[data-id="core"] .pick', "#alt-detail"]]) {
  test(`${path}: Escape closes the panel and returns to the row that opened it`, async () => {
    for (const width of [1440, 390]) {
      const page = await open(path, width);
      await page.focus(row);
      await page.keyboard.press("Enter");
      await page.waitForFunction((p) => !document.querySelector(p).hidden, {}, panel);
      await page.keyboard.press("Escape");
      assert.ok(await page.$eval(panel, (e) => e.hidden), `${width}: closed`);
      assert.ok(await page.evaluate((r) => document.activeElement === document.querySelector(r), row), `${width}: focus back on the row`);
      await page.close();
    }
  });
}
