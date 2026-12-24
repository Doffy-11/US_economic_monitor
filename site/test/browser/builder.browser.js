// Build a chart and the clickable names, in Chrome, Firefox and WebKit (Safari's engine): keyboard,
// links that restore the chart, limits, downloads, phone width. Needs a running preview
// (npx astro preview), Chrome, and Playwright's Firefox and WebKit (npx playwright-core install
// firefox webkit). BROWSERS=chrome,firefox runs some of them; BASE is the preview address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright-core";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
const ENGINES = {
  chrome: () => chromium.launch({ executablePath: CHROME }),
  firefox: () => firefox.launch(),
  webkit: () => webkit.launch(),
};
const wanted = (process.env.BROWSERS ?? "chrome,firefox,webkit").split(",");

const tags = (page) =>
  page.$$eval("#builder-tags .series-tag", (x) =>
    x.map((e) => [e.dataset.id, e.querySelector("select").value]),
  );
const drawn = (page, n = 1) =>
  page.waitForFunction(
    (k) =>
      document.querySelectorAll(
        "#builder-charts .builder-chart svg[role], #builder-charts .builder-chart .plot svg",
      ).length >= k,
    n,
  );
const param = (page, k) => page.evaluate((x) => new URL(location.href).searchParams.get(x), k);

for (const name of wanted) {
  test(name, async (t) => {
    const browser = await ENGINES[name]();
    // ONLY=words runs the checks whose name has those words
    const step = (title, run) =>
      !process.env.ONLY || title.includes(process.env.ONLY) ? t.test(title, run) : null;
    const errors = [];
    const open = async (path, o = {}) => {
      const context = await browser.newContext({
        viewport: { width: o.width ?? 1440, height: 900 },
        acceptDownloads: true,
        colorScheme: o.theme ?? "light",
      });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`${path}: ${m.text()}`));
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      return page;
    };
    const done = (page) => page.context().close();
    try {
      await step("opens on headline PCE alone, y/y, five years, 2% line", async () => {
        const page = await open("chart-builder/");
        await drawn(page);
        assert.deepEqual(await tags(page), [["pce", "yy"]]);
        assert.equal(await page.inputValue("#builder-ready"), "");
        assert.ok(await page.$eval("#builder-reset", (b) => b.hidden), "nothing to reset");
        assert.equal(await page.$eval('#builder-dates [aria-pressed="true"]', (b) => b.value), "5y");
        assert.match(await page.textContent("#builder-charts svg"), /2%/);
        assert.equal(new URL(page.url()).search, "", "a plain address");
        // the readout is the pipeline's latest value, rounded
        const file = JSON.parse(readFileSync(new URL("../../../data/processed/rates.json", import.meta.url)));
        const pce = file.series.find((s) => s.id === "pce_headline");
        const yy = pce.months.find(([m]) => m === pce.as_of)[4];
        assert.match(
          await page.textContent(".chart-readout"),
          new RegExp(`Headline PCE y/y ${yy.toFixed(1)}%`),
        );
        // an older link that left out its series, core and headline PCE, still opens both
        await page.goto(`${BASE}chart-builder/?chart-range=1y`, { waitUntil: "networkidle" });
        await drawn(page);
        assert.deepEqual(await tags(page), [
          ["core", "yy"],
          ["pce", "yy"],
        ]);
        await done(page);
      });

      await step(
        "keyboard: search, arrows, Enter adds, Escape closes; a tag's rate, hide and remove",
        async () => {
          const page = await open("chart-builder/?chart-series=core*yy.pce*yy");
          await drawn(page);
          await page.focus("#builder-search");
          await page.keyboard.type("gasoline");
          assert.equal(await page.getAttribute("#builder-search", "aria-expanded"), "true");
          const active = () =>
            page.evaluate(
              () =>
                document.getElementById(
                  document.getElementById("builder-search").getAttribute("aria-activedescendant"),
                )?.textContent,
            );
          const one = await active();
          await page.keyboard.press("ArrowDown");
          assert.notEqual(await active(), one);
          await page.keyboard.press("ArrowUp");
          assert.equal(await active(), one);
          await page.keyboard.press("Enter");
          await page.waitForFunction(() => document.querySelectorAll(".series-tag").length === 3);
          assert.equal(await page.getAttribute("#builder-search", "aria-expanded"), "false");
          assert.equal(await page.evaluate(() => document.activeElement.id), "builder-search");
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Escape");
          assert.ok(await page.$eval("#builder-list", (e) => e.hidden));
          const last = ".series-tag:nth-child(3)";
          await page.focus(`${last} .link`);
          await page.keyboard.press("Enter");
          assert.equal(await page.textContent(`${last} .link`), "Show");
          assert.match(await param(page, "chart-series"), /\*h$/);
          await page.focus(`${last} .remove`);
          await page.keyboard.press("Enter");
          assert.equal((await tags(page)).length, 2);
          assert.ok(
            await page.evaluate(() => document.activeElement.classList.contains("remove")),
            "focus stays in the list",
          );
          await done(page);
        },
      );

      await step("a link restores everything; Reset goes back", async () => {
        const query =
          "?chart-series=core*idx.cpi*3m.be5*val.atl_bie*val*h&chart-range=2020-01_2024-06&chart-base=2021-01";
        const page = await open(`chart-builder/${query}`);
        await drawn(page, 2);
        assert.deepEqual(await tags(page), [
          ["core", "idx"],
          ["cpi", "3m"],
          ["be5", "val"],
          ["atl_bie", "val"],
        ]);
        assert.equal(
          await page.$$eval(".builder-chart", (x) => x.length),
          2,
          "index and rates in separate charts",
        );
        assert.equal(await page.inputValue('#builder-dates [data-end="from"]'), "2020-01");
        assert.equal(await page.inputValue('#builder-dates [data-end="to"]'), "2024-06");
        assert.match(await page.textContent("#builder-plot-idx >> xpath=.."), /Jan 2021 = 100/);
        for (const [k, v] of new URLSearchParams(query)) assert.equal(await param(page, k), v, k);
        const again = await open(`chart-builder/${new URL(page.url()).search}`);
        await drawn(again, 2);
        assert.deepEqual(await tags(again), await tags(page));
        assert.equal(await again.textContent("#builder-charts"), await page.textContent("#builder-charts"));
        await page.click("#builder-reset");
        await drawn(page);
        assert.equal(new URL(page.url()).search, "");
        await done(page);
        await done(again);
      });

      await step(
        "the limit of eight, one rate for all, reasons for rates not offered, quarterly",
        async () => {
          const page = await open(
            "chart-builder/?chart-series=core*yy.pce*yy.cpi*yy.cpi_core*yy.median*yy.trimmed*yy.goods*yy.services*yy",
          );
          await drawn(page);
          await page.click("#builder-search");
          assert.match(await page.textContent("#builder-list"), /up to 8 series/);
          await page.fill("#builder-search", "energy");
          await page.keyboard.press("Enter");
          assert.match(await page.textContent("#builder-message"), /up to 8 series/);
          assert.equal((await tags(page)).length, 8);
          const strokes = await page.$$eval(".series-tag .line-sample", (x) =>
            x.map((s) => {
              const l = s.querySelector("line");
              return [
                l.getAttribute("stroke-dasharray"),
                l.getAttribute("stroke-width"),
                Boolean(s.querySelector("circle")),
              ].join("|");
            }),
          );
          assert.equal(new Set(strokes).size, 8, "eight styles that differ without color");
          assert.match(
            await page.$eval(
              '[data-id="median"] option[value="idx"]',
              (o) => `${o.disabled} ${o.textContent}`,
            ),
            /true Index \(no published price index\)/,
          );
          await page.selectOption('#builder-settings select[name="rate"]', "idx");
          await drawn(page, 2);
          const got = Object.fromEntries(await tags(page));
          assert.equal(got.core, "idx");
          assert.equal(got.median, "yy");
          await page.click('#builder-settings button[value="q"]');
          assert.equal(await param(page, "chart-freq"), "q");
          assert.match(await page.textContent('[data-id="median"] .tag-note'), /not drawn/);
          await done(page);
        },
      );

      await step("CSV, image and numbers table", async () => {
        const page = await open("chart-builder/?chart-series=core*yy.ny_mct*val.be5*val");
        await drawn(page);
        const save = async (selector) => {
          const [file] = await Promise.all([page.waitForEvent("download"), page.click(selector)]);
          return readFileSync(await file.path());
        };
        const csv = String(await save('[data-csv-view="builder-view"]'));
        assert.match(csv, /^\uFEFF?month,"Core PCE, y\/y, %"/);
        assert.match(csv, /Federal Reserve Bank of New York/);
        const png = await save("#builder-png");
        assert.equal(png.subarray(1, 4).toString(), "PNG");
        assert.ok(png.length > 20000, `${png.length} bytes`);
        await page.click(".chart-numbers summary");
        assert.ok((await page.$$(".chart-numbers tbody tr")).length >= 60);
        assert.equal((await page.$$("#builder-sources li")).length, 3);
        await done(page);
      });

      await step("Add to chart: the panel's series joins the reader's chart", async () => {
        const page = await open("chart-builder/?chart-series=cpi_core*yy");
        await drawn(page);
        await page.goto(`${BASE}inflation/pce/?pce-show=categories&breakdown-row=371`, {
          waitUntil: "networkidle",
        });
        await page.click("#detail-add");
        await drawn(page);
        assert.deepEqual(
          (await tags(page)).map(([id]) => id),
          ["cpi_core", "energy"],
        );
        assert.match(await page.textContent("#builder-message"), /Added Energy/);
        await page.goto(`${BASE}inflation/all-measures/?alt-row=median`, { waitUntil: "networkidle" });
        await page.click("#alt-detail-add");
        await drawn(page);
        assert.deepEqual(
          (await tags(page)).map(([id]) => id),
          ["cpi_core", "energy", "median"],
        );
        await done(page);
      });

      await step("old addresses: Inflation rates and PCE breakdown", async () => {
        const page = await open("inflation-rates/?pulse-index=cpi&pulse-rate=6m&pulse-range=1y");
        await page.waitForURL(/chart-builder/);
        await drawn(page);
        assert.deepEqual(await tags(page), [
          ["cpi_core", "yy"],
          ["cpi_core", "6m"],
        ]);
        assert.equal(await param(page, "chart-range"), "1y");
        await page.goto(`${BASE}pce-breakdown/?breakdown-row=374`);
        await page.waitForURL(/\/breakdown\//);
        await page.waitForFunction(() =>
          /Core PCE/.test(document.getElementById("breakdown-detail").textContent),
        );
        await done(page);
      });

      await step(
        "names look like links with a chart icon on every row; the panel is open on wide screens only, and closed on Compare inflation measures",
        async () => {
          for (const [path, table, panel] of [
            ["inflation/pce/?pce-show=categories", "#breakdown-table", "#breakdown-detail"],
            ["inflation/all-measures/", "#alt-table", "#alt-detail"],
          ]) {
            const wide = await open(path);
            if (path === "inflation/pce/?pce-show=categories")
              assert.ok(await wide.isVisible(panel), `${path} open`);
            else {
              assert.ok(!(await wide.isVisible(panel)), `${path} closed at first`);
              await wide.click(`${table} tr[data-id="pce"] .pick`);
            }
            assert.match(await wide.textContent(panel), /PCE/);
            const rows = await wide.$$eval(`${table} tbody tr[data-id]`, (x) =>
              x.map((r) => [
                Boolean(r.querySelector(".pick .chart-icon")?.getBoundingClientRect().width),
                getComputedStyle(r.querySelector(".pick-name")).textDecorationLine,
              ]),
            );
            assert.ok(rows.length > 5 && rows.every(([icon, line]) => icon && line === "underline"), path);
            await wide.keyboard.press("Escape");
            assert.ok(!(await wide.isVisible(panel)), `${path} closed`);
            await wide.reload({ waitUntil: "networkidle" });
            assert.ok(!(await wide.isVisible(panel)), `${path} stays closed in its link`);
            await done(wide);
            const phone = await open(path, { width: 390 });
            assert.ok(!(await phone.isVisible(panel)), `${path} closed on a phone`);
            await phone.click(`${table} tbody tr[data-id] .pick`);
            assert.ok(await phone.isVisible(panel), `${path} opens on tap`);
            await done(phone);
          }
        },
      );

      await step(
        "phone at 390 px, light and dark: no sideways scroll, letters at the line ends, 44 px targets",
        async () => {
          for (const theme of ["light", "dark"]) {
            const page = await open(
              "chart-builder/?chart-series=core*yy.pce*yy.cpi*yy.cpi_core*yy.median*yy.trimmed*yy.goods*yy.services*yy",
              { width: 390, theme },
            );
            await drawn(page);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
            assert.equal(
              (await page.$$eval(".line-ends text", (x) => x.map((e) => e.firstChild.textContent)))
                .sort()
                .join(""),
              "ABCDEFGH",
            );
            const small = await page.$$eval(".builder button, .builder select, .builder input", (x) =>
              x
                .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44)
                .map((e) => e.id || e.className || e.textContent),
            );
            assert.deepEqual(small, []);
            await page.click("#builder-search");
            assert.ok(await page.isVisible("#builder-list"));
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
            await done(page);
          }
        },
      );
      await step(
        "breakdown: PCE to the same view of CPI by keyboard, the link restores it, dashes give their reason, CPI items go to the chart",
        async () => {
          const page = await open("inflation/pce/?pce-show=categories");
          await page.focus("#breakdown-other");
          await page.keyboard.press("Enter");
          await page.waitForSelector('#breakdown-table tr[data-id="SA0L1E"]');
          assert.equal(await param(page, "cpi-show"), "categories");
          assert.match(await page.textContent("#breakdown-gap"), /for CPI: a gap of/);
          const file = JSON.parse(
            readFileSync(new URL("../../../data/processed/cpi_breakdown.json", import.meta.url)),
          );
          const energy = file.rows.find((r) => r.id === "SA0E");
          assert.match(
            await page.textContent('#breakdown-table tr[data-id="SA0E"]'),
            new RegExp(energy.contribution.yy.toFixed(2).replace(".", "\\.")),
          );
          await page.click("#breakdown-settings .more-options");
          await page.selectOption('#breakdown-settings select[name="from"]', "SASLE");
          await page.selectOption('#breakdown-settings select[name="month"]', "2026-01");
          await page.waitForFunction(() =>
            /Jan 2026/.test(document.querySelector("#breakdown .subtitle").textContent),
          );
          const before = await page.textContent("#breakdown-table");
          const again = await open(page.url().slice(BASE.length));
          await again.waitForFunction(
            (x) => document.querySelector("#breakdown-table").textContent === x,
            before,
          );
          await done(again);
          await page.goto(
            `${BASE}inflation/cpi/?cpi-show=categories&breakdown-view=months&breakdown-to=2025-12`,
            { waitUntil: "networkidle" },
          );
          await page.waitForFunction(() =>
            /no all-items index for Oct 2025/.test(document.getElementById("breakdown-dashes").textContent),
          );
          await page.goto(`${BASE}inflation/cpi/?cpi-show=categories&breakdown-row=SETE`, {
            waitUntil: "networkidle",
          });
          await page.waitForFunction(() =>
            /BLS did not publish this item for Nov 2025/.test(
              document.getElementById("breakdown-detail").textContent,
            ),
          );
          await page.click("#detail-add");
          await drawn(page);
          assert.ok((await tags(page)).some(([id]) => id === "cpi-SETE"));
          await page.goto(`${BASE}inflation/cpi/?cpi-show=categories`, { waitUntil: "networkidle" });
          await page.click("#breakdown-other");
          await page.waitForSelector('#breakdown-table tr[data-id="374"]');
          assert.equal(await param(page, "pce-show"), "categories");
          await done(page);
        },
      );

      await step(
        "new pages: settings by keyboard, links, arrow keys on the chart, CSV, Build a chart link, 390 px in both themes",
        async () => {
          const page = await open("inflation/pce/?parts-split=goods");
          await page.waitForSelector("#parts-chart svg");
          const file = JSON.parse(
            readFileSync(new URL("../../../data/processed/core_parts.json", import.meta.url)),
          );
          const last = file.series.cpi["3m"].at(-1);
          for (const v of ["cpi", "3m"]) {
            await page.focus(`#parts-settings button[value="${v}"]`);
            await page.keyboard.press("Enter");
          }
          assert.match(
            await page.textContent("#parts-chart .chart-readout"),
            new RegExp(
              `Core CPI ${last[1].toFixed(2)}%; core goods \\+?−?${Math.abs(last[2]).toFixed(2)} pp`,
            ),
          );
          assert.match(await page.textContent("#parts-gap"), /a gap of/);
          const shown = await page.textContent("#parts-chart .chart-readout");
          await page.focus("#parts-chart .plot svg");
          await page.keyboard.press("ArrowLeft");
          assert.notEqual(await page.textContent("#parts-chart .chart-readout"), shown);
          const again = await open(page.url().slice(BASE.length));
          assert.equal(await again.textContent("#parts-chart .chart-readout"), shown);
          await done(again);
          const [file2] = await Promise.all([
            page.waitForEvent("download"),
            page.click('[data-csv-view="parts-chart"]'),
          ]);
          assert.match(readFileSync(await file2.path(), "utf8"), /Core CPI, %.*Sum of the parts minus core/);
          await page.click("#parts-builder");
          await drawn(page);
          assert.deepEqual(await tags(page), [
            ["cpi_core", "3m"],
            ["cpi_core_goods", "3m"],
            ["cpi_shelter", "3m"],
            ["cpi_services_ex_shelter", "3m"],
          ]);
          await done(page);
          const supply = await open("supply-and-demand/?supply-scope=core&supply-range=1y");
          await supply.waitForSelector("#parts-chart .plot svg");
          assert.match(
            await supply.textContent("#parts-chart .figure-title"),
            /^Core PCE, y\/y: supply-driven/,
          );
          assert.deepEqual(
            [
              await param(supply, "parts-split"),
              await param(supply, "parts-range"),
              await param(supply, "supply-scope"),
            ],
            ["supply", "1y", null],
          );
          await done(supply);
          for (const theme of ["light", "dark"]) {
            for (const path of [
              "inflation/cpi/?cpi-show=categories",
              "inflation/pce/?parts-split=goods",
              "inflation/pce/?parts-split=cyclical",
              "inflation/expectations/",
              "inflation/expectations/?expect-who=households",
            ]) {
              const phone = await open(path, { width: 390, theme });
              assert.equal(
                await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth),
                0,
                path,
              );
              if (path === "inflation/expectations/")
                assert.ok((await phone.$$("#expect-overview tr[data-id]")).length > 20);
              if (path.includes("expect-who")) assert.equal((await phone.$$("#expect .plot svg")).length, 1);
              await done(phone);
            }
          }
        },
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
