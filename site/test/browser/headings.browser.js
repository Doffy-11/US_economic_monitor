// Compare inflation measures, in a real browser: the two heading levels open and close by mouse and keyboard,
// keep focus, keep a closed main group's subheadings, and travel in the address ("Copy link").
// Needs a running preview (npx astro preview) and Chrome; run with `npm run test:browser`.
// CHROME sets Chrome's path; BASE the preview address.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { closeBrowser } from "./close.js";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
let browser;
before(async () => {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
});
after(() => closeBrowser(browser));

async function open(query = "", width = 1440) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  await page.goto(`${BASE}inflation/all-measures/${query}`, { waitUntil: "networkidle0" });
  return page;
}
const heading = (kind, id) => `#alt-table .head-toggle[data-kind="${kind}"][data-id="${id}"]`;
const expanded = (page, kind, id) => page.$eval(heading(kind, id), (b) => b.getAttribute("aria-expanded"));
const rowShown = (page, id) => page.$(`#alt-table tr[data-id="${id}"]`).then(Boolean);
const param = (page, key) => page.evaluate((k) => new URL(location.href).searchParams.get(k), key);

const bottom = (page, id) =>
  page.$eval(`#alt-table tr[data-id="${id}"]`, (r) => r.getBoundingClientRect().bottom);
const KEY_ROWS = [
  "pce",
  "core",
  "cpi",
  "cpi_core",
  "ppi_fd",
  "ppi_fd_core",
  "import_all",
  "import_ex_fuels",
  "gdp_price",
  "ny_sce_1y",
  "be5",
];
const shownRows = (page) => page.$$eval("#alt-table tbody tr[data-id]", (x) => x.map((r) => r.dataset.id));

test("first view, Rates and By month, laptop and phone: every group closed with its key rows, no panel; PCE, CPI and PPI in view at 1440 x 900", async () => {
  for (const width of [1440, 390])
    for (const view of ["rates", "months"]) {
      const page = await open("", width);
      if (view === "months") {
        if (width < 1000) await page.click("#alt-settings .change-settings");
        await page.click('#alt-settings button[value="months"]');
        await page.waitForSelector("#alt-table.months tr[data-id]");
      }
      assert.deepEqual(await shownRows(page), KEY_ROWS, `${width} ${view}`);
      assert.equal(await expanded(page, "section", "pce"), "false");
      assert.equal(await page.$eval("#alt-detail", (e) => e.hidden), true);
      assert.match(
        await page.$eval(heading("section", "ppi"), (b) => b.querySelector(".count").textContent),
        /^\d+ measures$/,
      );
      if (width === 1440)
        assert.ok(
          (await bottom(page, "ppi_fd_core")) <= 900,
          `${view}: ${await bottom(page, "ppi_fd_core")}`,
        );
      // the count is in view on a phone too
      const right = await page.$eval(
        `${heading("section", "ppi")} .count`,
        (e) => e.getBoundingClientRect().right,
      );
      assert.ok(right <= width, `count ends at ${right}`);
      await page.close();
    }
});

test("keyboard: Tab reaches a heading, Enter and Space open and close it, focus stays", async () => {
  const page = await open();
  await page.focus(heading("section", "expectations"));
  await page.keyboard.press("Enter");
  assert.equal(await expanded(page, "section", "expectations"), "true");
  assert.equal(await expanded(page, "group", "expect_households"), "false");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "expectations");
  await page.keyboard.press("Space");
  assert.equal(await expanded(page, "section", "expectations"), "false");
  assert.ok(await rowShown(page, "ny_sce_1y")); // a key row stays
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "expectations");
  await page.focus(heading("section", "pce"));
  const ring = await page.$eval(heading("section", "pce"), (b) => getComputedStyle(b).outlineStyle);
  assert.notEqual(ring, "none");
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => document.activeElement.closest("#alt-table") !== null));
  // a key row is an ordinary row: it opens its history
  await page.click('#alt-table tr[data-id="gdp_price"] .pick');
  assert.equal(await page.$eval("#alt-detail-title", (e) => e.textContent), "GDP price index");
  await page.close();
});

test("closing a main group remembers its subheadings; the address keeps the state", async () => {
  const page = await open();
  await page.click(heading("section", "pce"));
  await page.click(heading("group", "pce_breadth"));
  assert.ok(await rowShown(page, "pce_ge3"));
  await page.click(heading("section", "pce")); // close PCE
  assert.ok(!(await rowShown(page, "pce_ge3")));
  await page.click(heading("section", "pce")); // reopen: the subheading is still open
  assert.ok(await rowShown(page, "pce_ge3"));
  const again = await open(new URL(await page.evaluate(() => location.href)).search);
  assert.deepEqual(await shownRows(again), await shownRows(page));
  await again.close();
  await page.bringToFront();
  await page.click("#alt-open-all");
  assert.equal(await param(page, "alt-open"), "all");
  assert.equal((await shownRows(page)).length, 168);
  await page.click("#alt-close-all");
  assert.equal(await page.evaluate(() => location.search), "");
  assert.deepEqual(await shownRows(page), KEY_ROWS);
  await page.close();
});

test("an older address opens the view it had; a new one with other settings does not open groups", async () => {
  const old = await open("?alt-sort=groups&alt-shut=cpi.expectations.gdp.imports.ppi&alt-closed=parts");
  assert.ok((await rowShown(old, "median")) && (await rowShown(old, "pce_ge3")));
  assert.ok(!(await rowShown(old, "housing")) && !(await rowShown(old, "cpi_median")));
  assert.equal(await old.$eval("#alt-detail-title", (e) => e.textContent), "PCE");
  await old.close();
  const months = await open("?alt-view=months");
  assert.ok(await rowShown(months, "median"));
  await months.close();
  const page = await open();
  await page.click('#alt-settings button[value="months"]');
  await page.waitForSelector("#alt-table.months tr[data-id]");
  const again = await open(new URL(await page.evaluate(() => location.href)).search);
  assert.deepEqual(await shownRows(again), KEY_ROWS);
  await again.close();
  await page.close();
});

test("search opens the groups with a match; sorting covers every measure", async () => {
  const page = await open();
  await page.type("#alt-find", "median");
  assert.ok((await rowShown(page, "median")) && (await rowShown(page, "cpi_median")));
  assert.ok(!(await rowShown(page, "core")));
  assert.equal(await page.$("#alt-table button.head-toggle"), null);
  const again = await open(new URL(await page.evaluate(() => location.href)).search);
  assert.deepEqual(await shownRows(again), await shownRows(page));
  await again.close();
  await page.bringToFront();
  await page.type("#alt-find", "zzz");
  assert.match(await page.$eval("#alt-table tbody", (e) => e.textContent), /No measure matches/);
  await page.$eval("#alt-find", (e) => {
    e.value = "";
    e.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.deepEqual(await shownRows(page), KEY_ROWS);
  await page.click('#alt-table .sort[value="yy"]');
  assert.equal((await shownRows(page)).length, 63); // the inflation rates only
  await page.close();
});

test("on phones 'Back to grouped order' shows only once the table is sorted", async () => {
  const page = await open();
  await page.setViewport({ width: 390, height: 800 });
  const seen = () => page.$eval("#alt-grouped", (e) => e.getClientRects().length > 0);
  assert.equal(await seen(), false);
  await page.$eval('#alt-table .sort[value="yy"]', (b) => b.click());
  assert.equal(await seen(), true);
  await page.click("#alt-grouped");
  assert.equal(await seen(), false);
  await page.close();
});

test("at 1440 x 900 the menu fits on every page, and the theme button is in the top bar", async () => {
  const page = await open();
  const links = await page.$$eval("#site-nav a", (x) => x.map((a) => a.href));
  assert.equal(links.length, 8);
  for (const link of links) {
    await page.goto(link);
    const [over, button] = await page.$eval("#site-nav", (e) => [
      e.scrollHeight - e.clientHeight,
      document.querySelector(".top-nav .theme").getBoundingClientRect().bottom,
    ]);
    assert.ok(over <= 0 && button <= 60, `${link}: ${over} ${button}`);
  }
  await page.close();
});

test("phone: heading lines at least 44 px high, arrows at least 14 px", async () => {
  const page = await open("", 390);
  const sizes = await page.$$eval("#alt-table button.head-toggle", (bs) =>
    bs.map((b) => [
      b.getBoundingClientRect().height,
      b.querySelector(".arrow").getBoundingClientRect().width,
    ]),
  );
  assert.ok(sizes.length > 0);
  for (const [h, a] of sizes) {
    assert.ok(h >= 44, `line ${h}px`);
    assert.ok(a >= 14, `arrow ${a}px`);
  }
  await page.close();
});
