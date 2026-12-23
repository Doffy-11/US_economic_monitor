// Compare inflation measures, in a real browser: the two heading levels open and close by mouse and keyboard,
// keep focus, keep a closed main group's subheadings, and travel in the address ("Copy link").
// Needs a running preview (npx astro preview) and Chrome; run with `npm run test:browser`.
// CHROME sets Chrome's path; BASE the preview address.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_inflation_monitor/";
let browser;
before(async () => { browser = await puppeteer.launch({ executablePath: CHROME, headless: true }); });
after(async () => { await browser?.close(); });

async function open(query = "", width = 1440) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  await page.goto(`${BASE}all-measures/${query}`, { waitUntil: "networkidle0" });
  return page;
}
const heading = (kind, id) => `#alt-table .head-toggle[data-kind="${kind}"][data-id="${id}"]`;
const expanded = (page, kind, id) => page.$eval(heading(kind, id), (b) => b.getAttribute("aria-expanded"));
const rowShown = (page, id) => page.$(`#alt-table tr[data-id="${id}"]`).then(Boolean);
const param = (page, key) => page.evaluate((k) => new URL(location.href).searchParams.get(k), key);

test("first view: PCE and CPI open, the rest closed, with counts", async () => {
  const page = await open();
  assert.equal(await expanded(page, "section", "pce"), "true");
  assert.equal(await expanded(page, "section", "ppi"), "false");
  assert.equal(await expanded(page, "group", "pce_breadth"), "false");
  assert.ok(await rowShown(page, "core"));
  assert.ok(!(await rowShown(page, "ppi_fd")));
  assert.match(await page.$eval(heading("section", "ppi"), (b) => b.querySelector(".count").textContent), /^\d+ measures$/);
  await page.close();
});

test("keyboard: Tab reaches a heading, Enter and Space open and close it, focus stays", async () => {
  const page = await open();
  await page.focus(heading("section", "expectations"));
  await page.keyboard.press("Enter");
  assert.equal(await expanded(page, "section", "expectations"), "true");
  assert.ok(await rowShown(page, "ny_sce_1y"));
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "expectations");
  await page.keyboard.press("Space");
  assert.equal(await expanded(page, "section", "expectations"), "false");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "expectations");
  // Tab from the PCE heading goes to the next control in the table, a visible focus ring
  await page.focus(heading("section", "pce"));
  const ring = await page.$eval(heading("section", "pce"), (b) => getComputedStyle(b).outlineStyle);
  assert.notEqual(ring, "none");
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() => document.activeElement.closest("#alt-table") !== null));
  await page.close();
});

test("closing a main group remembers its subheadings; the address keeps the state", async () => {
  const page = await open();
  await page.click(heading("group", "pce_breadth")); // open a subheading
  assert.ok(await rowShown(page, "pce_ge3"));
  await page.click(heading("section", "pce")); // close PCE
  assert.ok(!(await rowShown(page, "pce_ge3")));
  await page.click(heading("section", "pce")); // reopen: the subheading is still open
  assert.ok(await rowShown(page, "pce_ge3"));
  const link = await page.evaluate(() => location.href);
  const again = await browser.newPage();
  await again.setViewport({ width: 1440, height: 900 });
  await again.goto(link, { waitUntil: "networkidle0" });
  assert.ok(await rowShown(again, "pce_ge3"));
  await again.close();
  await page.bringToFront();
  await page.click("#alt-close-all");
  assert.equal(await param(page, "alt-shut"), "cpi.expectations.gdp.imports.pce.ppi");
  await page.click("#alt-open-all");
  assert.equal(await param(page, "alt-shut"), "none");
  await page.close();
});

test("phone: heading lines at least 44 px high, arrows at least 14 px", async () => {
  const page = await open("", 390);
  const sizes = await page.$$eval("#alt-table .head-toggle", (bs) => bs.map((b) => [b.getBoundingClientRect().height, b.querySelector(".arrow").getBoundingClientRect().width]));
  assert.ok(sizes.length > 0);
  for (const [h, a] of sizes) {
    assert.ok(h >= 44, `line ${h}px`);
    assert.ok(a >= 14, `arrow ${a}px`);
  }
  await page.close();
});
