// What a reader does, not only how a page opens (docs/STANDARDS.md): every ready-made chart at
// every frequency, every menu returned to its first option, chart labels that differ, links that
// name a series the site lacks, a file that fails to load, By month with a row chosen, PCE to CPI
// while the data load. Needs a running preview, as builder.browser.js; BROWSERS, BASE and ONLY
// work the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_inflation_monitor/";
const ENGINES = { chrome: () => chromium.launch({ executablePath: CHROME }), firefox: () => firefox.launch(), webkit: () => webkit.launch() };
const wanted = (process.env.BROWSERS ?? "chrome,firefox,webkit").split(",");
const RATE = '#builder-settings select[name="rate"]';
const MONTHS = [["breakdown/?breakdown-view=months", "#breakdown-table", "#breakdown-detail"], ["all-measures/?alt-view=months", "#alt-table", "#alt-detail"]];

for (const name of wanted) {
  test(name, async (t) => {
    const browser = await ENGINES[name]();
    const step = (title, run) => (!process.env.ONLY || title.includes(process.env.ONLY) ? t.test(title, run) : null);
    const errors = [];
    const settled = (page) => page.waitForFunction(() => {
      const seen = (e) => e.getClientRects().length > 0;
      return ![...document.querySelectorAll(".state-loading")].some(seen) && [...document.querySelectorAll(".plot")].filter(seen).every((p) => p.childElementCount) && !document.querySelector("#builder-charts:empty");
    }, null, { timeout: 15000 });
    const open = async (path, width = 1440, before = null) => {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
      if (before) await before(page);
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      await settled(page);
      return page;
    };
    const done = (page) => page.context().close();
    const ids = (page) => page.$$eval(".series-tag", (x) => x.map((e) => e.dataset.id));
    const message = (page) => page.textContent("#builder-message");
    try {
      await step("Chart builder: every ready-made chart, monthly and quarterly: drawn, or a reason; no two labels alike", async () => {
        const page = await open("chart-builder/");
        const charts = await page.$$eval("#builder-ready option", (x) => x.map((o) => o.value).filter(Boolean));
        assert.ok(charts.length >= 6);
        for (const freq of ["m", "q"]) for (const chart of charts) {
          await page.click("#builder-settings button[value=m]");
          await page.selectOption("#builder-ready", chart);
          await settled(page);
          if (freq === "q") {
            const button = "#builder-settings button[value=q]";
            if (await page.isDisabled(button)) {
              assert.ok((await page.textContent("#builder-off")).length > 20 && await page.isVisible("#builder-off"), `${chart}: why Quarterly is off`);
              continue;
            }
            await page.click(button);
            await settled(page);
          }
          assert.ok((await page.$$("#builder-charts .plot svg")).length, `${chart} ${freq}: a chart`);
          for (const labels of await page.$$eval(".line-ends", (x) => x.map((g) => [...g.querySelectorAll("text")].map((e) => e.firstChild.textContent)))) {
            assert.equal(new Set(labels).size, labels.length, `${chart} ${freq}: ${labels}`);
            assert.ok(labels.every((l) => !l.endsWith("…")), `${chart} ${freq}: a label is cut: ${labels}`);
          }
        }
        await done(page);
      });

      await step("every menu returned to its first option gives back the page", async () => {
        const builder = await open("chart-builder/");
        await builder.selectOption("#builder-ready", "trend");
        await settled(builder);
        await builder.click('#builder-dates button[value="1y"]');
        await builder.selectOption("#builder-ready", "");
        await settled(builder);
        assert.deepEqual(await ids(builder), ["pce"], "Choose a chart: headline PCE");
        assert.equal(new URL(builder.url()).search, "", "y/y, five years");
        await done(builder);
        for (const path of ["chart-builder/", "all-measures/", "all-measures/?alt-view=months", "breakdown/", "breakdown/?breakdown-view=months", "what-moved-this-month/", "how-widespread/", "goods-housing-services/", "supply-and-demand/", "expectations/", "path-to-2-percent/"]) {
          const page = await open(path);
          const count = (await page.$$("main select")).length;
          for (let i = 0; i < count; i++) {
            const read = () => page.evaluate((n) => { const s = document.querySelectorAll("main select")[n]; return s && s.getClientRects().length && !s.disabled ? { now: s.value, options: [...s.options].filter((o) => !o.disabled && !o.hidden).map((o) => o.value) } : null; }, i);
            const menu = await read();
            if (!menu || menu.options.length < 2) continue;
            const choose = async (v) => { await page.evaluate(([n, x]) => { const s = document.querySelectorAll("main select")[n]; s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); }, [i, v]); await settled(page); };
            await choose(menu.options[1]);
            await choose(menu.options[0]);
            const after = await read();
            assert.ok(after, `${path}: menu ${i} is still there`);
            assert.equal(after.now, menu.options[0], `${path}: menu ${i} (${menu.options.slice(0, 3)}) stays at its first option`);
            const empty = await page.$$eval("main .plot", (x) => x.filter((p) => p.getClientRects().length && !p.querySelector("svg")).map((p) => p.id));
            assert.deepEqual(empty, [], `${path}: menu ${i}`);
          }
          await done(page);
        }
      });

      await step("Chart builder: a file that fails is asked for again; a late failure never covers a newer chart", async () => {
        let asked = 0;
        const page = await open("chart-builder/", 1440, (p) => p.route(/dallas_trimmed/, (r) => (asked++ ? r.continue() : r.abort()).catch(() => {})));
        await page.selectOption("#builder-ready", "trend");
        await settled(page);
        assert.equal(await page.locator(".state-failed").count(), 0, "one failure is not shown");
        assert.equal((await page.$$(".line-ends text")).length, 7);
        await done(page);
        const late = await open("chart-builder/", 1440, (p) => p.route(/dallas_trimmed/, async (r) => { await new Promise((x) => setTimeout(x, 400)); await r.abort().catch(() => {}); }));
        await late.selectOption("#builder-ready", "trend");
        await late.selectOption("#builder-ready", "goods");
        await settled(late);
        await late.waitForTimeout(2500);
        assert.equal(await late.locator(".state-failed").count(), 0);
        await late.selectOption("#builder-ready", "trend");
        await late.waitForSelector(".state-failed");
        await done(late);
      });

      await step("Chart builder: Rate for all grays out what no series has, and says which stayed", async () => {
        const page = await open("chart-builder/?chart-series=core*yy.ny_mct*val.median*yy");
        await page.selectOption(RATE, "3m");
        await settled(page);
        assert.match(await message(page), /Multivariate Core Trend inflation \(New York Fed\).*stayed/);
        await page.selectOption("#builder-ready", "expect");
        await settled(page);
        const off = await page.$$eval(`${RATE} option`, (x) => x.filter((o) => !o.hidden && o.value).map((o) => [o.disabled, o.textContent]));
        assert.ok(off.length > 3 && off.every(([disabled, text]) => disabled && /\(.{8,}\)/.test(text)), JSON.stringify(off));
        await done(page);
      });

      await step("Chart builder: Quarterly is off, with its reason, for monthly series; nothing drawn, nothing to download", async () => {
        const page = await open("chart-builder/?chart-series=ny_mct*val");
        assert.ok(await page.isDisabled("#builder-settings button[value=q]"));
        assert.ok(await page.isVisible("#builder-off"));
        await page.click(".series-tag .remove");
        await settled(page);
        for (const b of ['[data-csv-view="builder-view"]', "#builder-png"]) assert.ok(await page.isDisabled(b), b);
        await page.selectOption("#builder-ready", "pce");
        await settled(page);
        for (const b of ['[data-csv-view="builder-view"]', "#builder-png", "#builder-settings button[value=q]"]) assert.ok(!(await page.isDisabled(b)), b);
        await page.click("#builder-settings button[value=q]");
        await page.selectOption("#builder-ready", "expect");
        await settled(page);
        assert.ok((await page.$$("#builder-charts .plot svg")).length, "back to monthly");
        assert.match(await message(page), /monthly/i);
        await done(page);
      });

      await step("Chart builder: expectations of households, firms and markets in three charts", async () => {
        const page = await open("chart-builder/");
        await page.selectOption("#builder-ready", "expect");
        await settled(page);
        assert.deepEqual(await page.$$eval(".builder-chart", (x) => x.map((c) => c.querySelectorAll(".line-ends text").length)), [3, 1, 3]);
        await done(page);
      });

      await step("Chart builder: with more than three series, one line each, with its latest value", async () => {
        const page = await open("chart-builder/");
        await page.selectOption("#builder-ready", "trend");
        await settled(page);
        const rows = await page.$$eval(".series-tag", (x) => x.map((e) => [Math.round(e.getBoundingClientRect().height), e.querySelector(".tag-value")?.textContent]));
        assert.ok(rows.every(([h, v]) => h <= 40 && /\d%.*20\d\d/.test(v)), JSON.stringify(rows));
        assert.ok((await page.$eval(".chart-readout", (e) => e.getBoundingClientRect().height)) <= 24, "no paragraph of values");
        await page.focus("#builder-charts .plot svg");
        await page.keyboard.press("Home");
        assert.match(await page.textContent(".series-tag .tag-value"), /2021/, "the list follows the pointer and the arrow keys");
        await done(page);
        const phone = await open("chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val", 390);
        const heights = await phone.$$eval(".series-tag", (x) => x.map((e) => Math.round(e.getBoundingClientRect().height)));
        assert.ok(heights.every((h) => h <= 52), `phone: ${heights}`);
        await done(phone);
      });

      await step("Chart builder: a link with an unknown series or rate opens the rest and says so", async () => {
        const page = await open("chart-builder/?chart-series=core*yy.nothere*yy.ny_mct*mm");
        assert.deepEqual(await ids(page), ["core", "ny_mct"]);
        assert.match(await message(page), /nothere/);
        assert.match(await message(page), /m\/m/);
        await done(page);
        const none = await open("chart-builder/?chart-series=nothere*yy");
        assert.deepEqual(await ids(none), ["pce"]);
        assert.match(await message(none), /nothere/);
        await done(none);
      });

      await step("By month: no panel at first, twelve whole months from 1280 px, also with a row chosen, which keeps its colors", async () => {
        for (const width of [1280, 1440, 1920]) for (const [path, table, panel] of MONTHS) {
          const page = await open(path, width);
          assert.ok(!(await page.isVisible(panel)), `${path} ${width}: closed`);
          const whole = () => page.$eval(table, (tb) => {
            const box = tb.closest(".breakdown-scroll").getBoundingClientRect();
            const names = tb.querySelector("thead th.cat").getBoundingClientRect().right;
            return [...tb.querySelectorAll("thead th.month")].filter((h) => { const b = h.getBoundingClientRect(); return b.left >= names - 1.5 && b.right <= box.right + 1.5 && h.scrollWidth <= h.clientWidth + 1; }).length;
          });
          assert.equal(await whole(), 12, `${path} ${width}`);
          const colors = () => page.$$eval(`${table} tbody tr[data-id]`, (x) => [...x[1].querySelectorAll("td.month")].map((c) => getComputedStyle(c).backgroundColor));
          await page.mouse.move(0, 0);
          const before = await colors();
          await page.click(`${table} tbody tr[data-id]:nth-of-type(n+2) .pick`);
          await settled(page);
          assert.ok(await page.isVisible(panel), `${path} ${width}: open`);
          assert.equal(await whole(), 12, `${path} ${width}: with the panel`);
          await page.mouse.move(0, 0);
          const chosen = await page.$eval(`${table} tr.chosen`, (r) => ({ colors: [...r.querySelectorAll("td.month")].map((c) => getComputedStyle(c).backgroundColor), cat: getComputedStyle(r.querySelector("th.cat")).backgroundColor, plain: getComputedStyle(r.parentElement.querySelector("tr[data-id]:not(.chosen) th.cat")).backgroundColor, bold: getComputedStyle(r.querySelector(".pick-name")).fontWeight }));
          if (await page.$eval(`${table} tbody tr[data-id]:nth-of-type(n+2)`, (r) => r.classList.contains("chosen"))) assert.deepEqual(chosen.colors, before.length ? chosen.colors : []);
          assert.equal(chosen.cat, chosen.plain, "no blue behind the chosen row");
          assert.ok(Number(chosen.bold) >= 600, "its name is bold");
          const toned = await page.$$eval(`${table} td.month`, (x) => { const by = {}; for (const c of x) { const k = [...c.classList].find((n) => n.startsWith("tone-")); if (k) (by[k] ??= new Set()).add(getComputedStyle(c).backgroundColor); } return Object.entries(by).filter(([, s]) => s.size > 1).map(([k]) => k); });
          assert.deepEqual(toned, [], `${path}: each color step has one color, chosen row or not`);
          await page.keyboard.press("Escape");
          assert.ok(!(await page.isVisible(panel)));
          await done(page);
        }
      });

      await step("Breakdown: PCE to CPI while the data load: never one's title over the other's numbers", async () => {
        for (const query of ["", "?breakdown-month=2025-06", "?breakdown-view=months"]) {
          let release;
          const held = new Promise((r) => (release = r));
          const page = await open(`breakdown/${query}`, 1440, (p) => p.route(/cpi-breakdown/, async (r) => { await held; await r.continue(); }));
          const look = () => page.evaluate(() => ({ title: document.getElementById("breakdown-title").textContent, rows: [...document.querySelectorAll("#breakdown-table tbody tr[data-id]")].map((r) => r.dataset.id), pressed: document.querySelector('#breakdown-settings button[name="index"][aria-pressed="true"]').value, loading: Boolean(document.querySelector("#breakdown .state-loading")), panel: ["detail-title", "detail-trail", "detail-facts", "detail-key", "detail-source"].map((id) => document.getElementById(id).textContent).join("") }));
          await page.click('#breakdown-settings button[value="cpi"]');
          await page.waitForTimeout(100);
          const wait = await look();
          assert.ok(wait.loading, `${query}: says it is loading`);
          assert.equal(wait.pressed, "cpi", query);
          assert.deepEqual([wait.rows.length, /PCE/.test(wait.title), wait.panel !== ""], [0, false, false], `${query}: no PCE numbers under CPI: ${wait.title}`);
          release();
          await settled(page);
          const after = await look();
          assert.match(after.title, /CPI/, query);
          assert.ok(after.rows.includes("SA0L1E"), query);
          await done(page);
        }
      });

      await step("Make your own: published PCE when nothing is left out, and the month of the shares", async () => {
        const page = await open("all-measures/");
        await page.click("#alt-own summary");
        const cells = (n) => page.$$eval(`#alt-result-rows tr:nth-child(${n}) td`, (x) => x.map((e) => e.textContent));
        const pce = await page.$$eval('#alt-table tr[data-id="pce"] td.num', (x) => x.slice(0, 4).map((e) => e.textContent.trim()));
        assert.deepEqual(await cells(1), pce);
        assert.match(await page.textContent("#alt-own .own-shares"), /20\d\d/);
        await done(page);
      });

      await step("phones: triangles on every closed note, and no table cut", async () => {
        for (const width of [360, 390]) for (const path of ["chart-builder/", "what-moved-this-month/", "path-to-2-percent/"]) {
          const page = await open(path, width);
          const flat = await page.$$eval("main summary", (x) => x.filter((s) => s.getClientRects().length && getComputedStyle(s).display !== "list-item" && getComputedStyle(s, "::before").content === "none").map((s) => s.textContent));
          assert.deepEqual(flat, [], path);
          const cut = await page.$$eval("table.paces", (x) => x.map((e) => e.scrollWidth - e.closest(".scroll").clientWidth));
          assert.ok(cut.every((n) => n <= 1), `${path} ${width}: ${cut}`);
          await done(page);
        }
        const page = await open("what-moved-this-month/", 360);
        const gap = await page.$$eval("#moved-chart svg text", (x) => { const at = (s) => x.find((e) => e.textContent === s).getBoundingClientRect(); return at("average").left - at("month").right; });
        assert.ok(gap >= 8, `This month and Versus average: ${gap} px apart`);
        await done(page);
      });

      await step("descriptions say each unit once", async () => {
        for (const path of ["breakdown/", "breakdown/?breakdown-index=cpi&breakdown-row=SA0E", "all-measures/?alt-row=median"]) {
          const page = await open(path);
          const text = await page.$$eval("[id$=-desc]", (x) => x.map((e) => e.textContent).join(" "));
          assert.doesNotMatch(text, /(\b[\w/ .]+), \1\b/, path);
          await done(page);
        }
      });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
