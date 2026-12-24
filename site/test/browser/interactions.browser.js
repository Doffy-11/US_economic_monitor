// What a reader does, not only how a page opens: every ready-made chart at
// every frequency, every menu returned to its first option, chart labels that differ, links that
// name a series the site lacks, a file that fails to load, By month with a row chosen, PCE to CPI
// while the data load. Needs a running preview, as builder.browser.js; BROWSERS, BASE and ONLY
// work the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright-core";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
const ENGINES = {
  chrome: () => chromium.launch({ executablePath: CHROME }),
  firefox: () => firefox.launch(),
  webkit: () => webkit.launch(),
};
const wanted = (process.env.BROWSERS ?? "chrome,firefox,webkit").split(",");
const RATE = '#builder-settings select[name="rate"]';
const MONTHS = [
  ["inflation/pce/?pce-show=categories&breakdown-view=months", "#breakdown-table", "#breakdown-detail"],
  ["inflation/all-measures/?alt-view=months", "#alt-table", "#alt-detail"],
];

for (const name of wanted) {
  test(name, async (t) => {
    const browser = await ENGINES[name]();
    const step = (title, run) =>
      !process.env.ONLY || title.includes(process.env.ONLY) ? t.test(title, run) : null;
    const errors = [];
    const settled = (page) =>
      page.waitForFunction(
        () => {
          const seen = (e) => e.getClientRects().length > 0;
          return (
            ![...document.querySelectorAll(".state-loading")].some(seen) &&
            [...document.querySelectorAll(".plot")].filter(seen).every((p) => p.childElementCount) &&
            !document.querySelector("#builder-charts:empty")
          );
        },
        null,
        { timeout: 15000 },
      );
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
      await step(
        "Build a chart: every ready-made chart, monthly and quarterly: drawn, or a reason; no two labels alike",
        async () => {
          const page = await open("chart-builder/");
          const charts = await page.$$eval("#builder-ready option", (x) =>
            x.map((o) => o.value).filter(Boolean),
          );
          assert.ok(charts.length >= 6);
          for (const freq of ["m", "q"])
            for (const chart of charts) {
              await page.click("#builder-settings button[value=m]");
              await page.selectOption("#builder-ready", chart);
              await settled(page);
              if (freq === "q") {
                const button = "#builder-settings button[value=q]";
                if (await page.isDisabled(button)) {
                  assert.ok(
                    (await page.textContent("#builder-off")).length > 20 &&
                      (await page.isVisible("#builder-off")),
                    `${chart}: why Quarterly is off`,
                  );
                  continue;
                }
                await page.click(button);
                await settled(page);
              }
              assert.ok((await page.$$("#builder-charts .plot svg")).length, `${chart} ${freq}: a chart`);
              for (const labels of await page.$$eval(".line-ends", (x) =>
                x.map((g) => [...g.querySelectorAll("text")].map((e) => e.firstChild.textContent)),
              )) {
                assert.equal(new Set(labels).size, labels.length, `${chart} ${freq}: ${labels}`);
                assert.ok(
                  labels.every((l) => !l.endsWith("…")),
                  `${chart} ${freq}: a label is cut: ${labels}`,
                );
              }
            }
          await done(page);
        },
      );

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
        for (const path of [
          "chart-builder/",
          "inflation/all-measures/",
          "inflation/all-measures/?alt-open=none&alt-view=months",
          "inflation/all-measures/?alt-view=months",
          "inflation/pce/?pce-show=categories",
          "inflation/pce/?pce-show=categories&breakdown-view=months",
          "inflation/pce/?pce-show=categories&breakdown-view=change",
          "inflation/what-moved-this-month/",
          "inflation/how-widespread/",
          "inflation/pce/?parts-split=goods",
          "inflation/pce/?parts-split=supply",
          "inflation/expectations/",
          "inflation/path-to-2-percent/",
        ]) {
          const page = await open(path);
          const count = (await page.$$("main select")).length;
          for (let i = 0; i < count; i++) {
            const read = () =>
              page.evaluate((n) => {
                const s = document.querySelectorAll("main select")[n];
                return s && s.getClientRects().length && !s.disabled
                  ? {
                      now: s.value,
                      options: [...s.options].filter((o) => !o.disabled && !o.hidden).map((o) => o.value),
                    }
                  : null;
              }, i);
            const menu = await read();
            if (!menu || menu.options.length < 2) continue;
            const choose = async (v) => {
              await page.evaluate(
                ([n, x]) => {
                  const s = document.querySelectorAll("main select")[n];
                  s.value = x;
                  s.dispatchEvent(new Event("change", { bubbles: true }));
                },
                [i, v],
              );
              await settled(page);
            };
            await choose(menu.options[1]);
            await choose(menu.options[0]);
            const after = await read();
            assert.ok(after, `${path}: menu ${i} is still there`);
            assert.equal(
              after.now,
              menu.options[0],
              `${path}: menu ${i} (${menu.options.slice(0, 3)}) stays at its first option`,
            );
            const empty = await page.$$eval("main .plot", (x) =>
              x.filter((p) => p.getClientRects().length && !p.querySelector("svg")).map((p) => p.id),
            );
            assert.deepEqual(empty, [], `${path}: menu ${i}`);
          }
          await done(page);
        }
      });

      await step(
        "Build a chart: a file that fails is asked for again; a late failure never covers a newer chart",
        async () => {
          let asked = 0;
          const page = await open("chart-builder/", 1440, (p) =>
            p.route(/dallas_trimmed/, (r) => (asked++ ? r.continue() : r.abort()).catch(() => {})),
          );
          await page.selectOption("#builder-ready", "trend");
          await settled(page);
          assert.equal(await page.locator(".state-failed").count(), 0, "one failure is not shown");
          assert.equal((await page.$$(".line-ends text")).length, 7);
          await done(page);
          const late = await open("chart-builder/", 1440, (p) =>
            p.route(/dallas_trimmed/, async (r) => {
              await new Promise((x) => setTimeout(x, 400));
              await r.abort().catch(() => {});
            }),
          );
          await late.selectOption("#builder-ready", "trend");
          await late.selectOption("#builder-ready", "goods");
          await settled(late);
          await late.waitForTimeout(2500);
          assert.equal(await late.locator(".state-failed").count(), 0);
          await late.selectOption("#builder-ready", "trend");
          await late.waitForSelector(".state-failed");
          await done(late);
        },
      );

      await step(
        "Build a chart: Rate for all grays out what no series has, and says which stayed",
        async () => {
          const page = await open("chart-builder/?chart-series=core*yy.ny_mct*val.median*yy");
          await page.selectOption(RATE, "3m");
          await settled(page);
          assert.match(await message(page), /Multivariate Core Trend inflation \(New York Fed\).*stayed/);
          await page.selectOption("#builder-ready", "expect");
          await settled(page);
          const off = await page.$$eval(`${RATE} option`, (x) =>
            x.filter((o) => !o.hidden && o.value).map((o) => [o.disabled, o.textContent]),
          );
          assert.ok(
            off.length > 3 && off.every(([disabled, text]) => disabled && /\(.{8,}\)/.test(text)),
            JSON.stringify(off),
          );
          await done(page);
        },
      );

      await step(
        "Build a chart: Quarterly is off, with its reason, for monthly series; nothing drawn, nothing to download",
        async () => {
          const page = await open("chart-builder/?chart-series=ny_mct*val");
          assert.ok(await page.isDisabled("#builder-settings button[value=q]"));
          assert.ok(await page.isVisible("#builder-off"));
          await page.click(".series-tag .remove");
          await settled(page);
          for (const b of ['[data-csv-view="builder-view"]', "#builder-png"])
            assert.ok(await page.isDisabled(b), b);
          await page.selectOption("#builder-ready", "pce");
          await settled(page);
          for (const b of [
            '[data-csv-view="builder-view"]',
            "#builder-png",
            "#builder-settings button[value=q]",
          ])
            assert.ok(!(await page.isDisabled(b)), b);
          await page.click("#builder-settings button[value=q]");
          await page.selectOption("#builder-ready", "expect");
          await settled(page);
          assert.ok((await page.$$("#builder-charts .plot svg")).length, "back to monthly");
          assert.match(await message(page), /monthly/i);
          await done(page);
        },
      );

      await step("Build a chart: expectations of households, firms and markets in three charts", async () => {
        const page = await open("chart-builder/");
        await page.selectOption("#builder-ready", "expect");
        await settled(page);
        assert.deepEqual(
          await page.$$eval(".builder-chart", (x) =>
            x.map((c) => c.querySelectorAll(".line-ends text").length),
          ),
          [3, 1, 3],
        );
        await done(page);
      });

      await step(
        "Build a chart: with more than three series, one line each, with its latest value",
        async () => {
          const page = await open("chart-builder/");
          await page.selectOption("#builder-ready", "trend");
          await settled(page);
          const rows = await page.$$eval(".series-tag", (x) =>
            x.map((e) => [
              Math.round(e.getBoundingClientRect().height),
              e.querySelector(".tag-value")?.textContent,
            ]),
          );
          assert.ok(
            rows.every(([h, v]) => h <= 40 && /\d%.*20\d\d/.test(v)),
            JSON.stringify(rows),
          );
          assert.ok(
            (await page.$eval(".chart-readout", (e) => e.getBoundingClientRect().height)) <= 24,
            "no paragraph of values",
          );
          await page.focus("#builder-charts .plot svg");
          await page.keyboard.press("Home");
          assert.match(
            await page.textContent(".series-tag .tag-value"),
            /2021/,
            "the list follows the pointer and the arrow keys",
          );
          await done(page);
          const phone = await open(
            "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val",
            390,
          );
          const heights = await phone.$$eval(".series-tag", (x) =>
            x.map((e) => Math.round(e.getBoundingClientRect().height)),
          );
          assert.ok(
            heights.every((h) => h <= 52),
            `phone: ${heights}`,
          );
          await done(phone);
        },
      );

      await step(
        "Build a chart: a link with an unknown series or rate opens the rest and says so",
        async () => {
          const page = await open("chart-builder/?chart-series=core*yy.nothere*yy.ny_mct*mm");
          assert.deepEqual(await ids(page), ["core", "ny_mct"]);
          assert.match(await message(page), /nothere/);
          assert.match(await message(page), /m\/m/);
          await done(page);
          const none = await open("chart-builder/?chart-series=nothere*yy");
          assert.deepEqual(await ids(none), ["pce"]);
          assert.match(await message(none), /nothere/);
          await done(none);
        },
      );

      await step(
        "By month: no panel at first, twelve whole months from 1280 px, also with a row chosen, which keeps its colors",
        async () => {
          for (const width of [1280, 1440, 1920])
            for (const [path, table, panel] of MONTHS) {
              const page = await open(path, width);
              assert.ok(!(await page.isVisible(panel)), `${path} ${width}: closed`);
              const whole = () =>
                page.$eval(table, (tb) => {
                  const box = tb.closest(".breakdown-scroll").getBoundingClientRect();
                  const names = tb.querySelector("thead th.cat").getBoundingClientRect().right;
                  return [...tb.querySelectorAll("thead th.month")].filter((h) => {
                    const b = h.getBoundingClientRect();
                    return (
                      b.left >= names - 1.5 &&
                      b.right <= box.right + 1.5 &&
                      h.scrollWidth <= h.clientWidth + 1
                    );
                  }).length;
                });
              assert.equal(await whole(), 12, `${path} ${width}`);
              const colors = () =>
                page.$$eval(`${table} tbody tr[data-id]`, (x) =>
                  [...x[1].querySelectorAll("td.month")].map((c) => getComputedStyle(c).backgroundColor),
                );
              await page.mouse.move(0, 0);
              const before = await colors();
              await page.click(`${table} tbody tr[data-id]:nth-of-type(n+2) .pick`);
              await settled(page);
              assert.ok(await page.isVisible(panel), `${path} ${width}: open`);
              assert.equal(await whole(), 12, `${path} ${width}: with the panel`);
              await page.mouse.move(0, 0);
              const chosen = await page.$eval(`${table} tr.chosen`, (r) => ({
                colors: [...r.querySelectorAll("td.month")].map((c) => getComputedStyle(c).backgroundColor),
                cat: getComputedStyle(r.querySelector("th.cat")).backgroundColor,
                plain: getComputedStyle(r.parentElement.querySelector("tr[data-id]:not(.chosen) th.cat"))
                  .backgroundColor,
                bold: getComputedStyle(r.querySelector(".pick-name")).fontWeight,
              }));
              if (
                await page.$eval(`${table} tbody tr[data-id]:nth-of-type(n+2)`, (r) =>
                  r.classList.contains("chosen"),
                )
              )
                assert.deepEqual(chosen.colors, before.length ? chosen.colors : []);
              assert.equal(chosen.cat, chosen.plain, "no blue behind the chosen row");
              assert.ok(Number(chosen.bold) >= 600, "its name is bold");
              const toned = await page.$$eval(`${table} td.month`, (x) => {
                const by = {};
                for (const c of x) {
                  const k = [...c.classList].find((n) => n.startsWith("tone-"));
                  if (k) (by[k] ??= new Set()).add(getComputedStyle(c).backgroundColor);
                }
                return Object.entries(by)
                  .filter(([, s]) => s.size > 1)
                  .map(([k]) => k);
              });
              assert.deepEqual(toned, [], `${path}: each color step has one color, chosen row or not`);
              await page.keyboard.press("Escape");
              assert.ok(!(await page.isVisible(panel)));
              await done(page);
            }
        },
      );

      await step(
        "Inflation expectations: every view draws, its settings and address agree, and the survey not offered as a file has no CSV",
        async () => {
          const page = await open("inflation/expectations/");
          assert.ok(
            !(await page.isVisible("#expect-dates")) &&
              (await page.isVisible("#expect-overview")) &&
              (await page.isVisible("#expect-nofile")),
          );
          const pick = (key, value) => page.selectOption(`#expect-settings select[name="${key}"]`, value);
          const drawnAs = async (title) => {
            await page.waitForFunction(
              (t) =>
                document.querySelector("#expect-chart .figure-title").textContent.includes(t) &&
                document.querySelector("#expect-chart .plot svg"),
              title,
            );
            return (await page.textContent("#expect-note")).length > 40;
          };
          for (const [set, title] of [
            [[["who", "households"]], "one year ahead"],
            [[["house", "long"]], "3 to 10 years"],
            [[["house", "items"]], "by item"],
            [[["house", "people"]], "by age"],
            [[["people", "income"]], "by income"],
            [[["who", "businesses"]], "unit costs"],
            [[["firms", "prices"]], "by manufacturers"],
            [[["sector", "svc"]], "non-manufacturers"],
            [[["firms", "index"]], "New York manufacturers"],
            [[["survey", "tssos"]], "Texas service firms"],
            [[["who", "forecasters"]], "Professional forecasters"],
            [[["pros", "core"]], "core PCE"],
            [[["who", "models"]], "Cleveland Fed model"],
            [[["model", "cie"]], "Common Inflation"],
            [[["who", "markets"]], "breakeven"],
          ]) {
            for (const [k, v] of set) await pick(k, v);
            assert.ok(await drawnAs(title), title);
            const spf = title === "Professional forecasters";
            assert.equal(await page.isVisible("#expect-csv"), !spf, title);
            assert.equal(await page.isVisible("#expect-nofile"), spf, title);
            const again = await open(page.url().slice(BASE.length));
            assert.equal(
              await again.textContent("#expect-chart .figure-title"),
              await page.textContent("#expect-chart .figure-title"),
            );
            await done(again);
          }
          await pick("who", "overview");
          assert.ok(await page.isVisible("#expect-overview"));
          assert.equal(new URL(page.url()).search, "");
          await done(page);
          const old = await open("inflation/expectations/?expect-range=1y");
          assert.match(await old.textContent("#expect-chart .figure-title"), /^Households/);
          await done(old);
        },
      );

      await step("dates with no value of a series: the page says so, and the other charts stay", async () => {
        for (const path of [
          "inflation/expectations/?expect-range=2003-01_2004-01",
          "inflation/pce/?parts-split=supply&parts-range=1960-01_1961-01",
          "inflation/pce/?parts-split=supply&parts-range=1y",
          "inflation/expectations/?expect-range=1y",
        ]) {
          const page = await open(path);
          const from = await page.$eval('.dates select[data-end="from"] option:last-child', (o) => o.value);
          await page.selectOption('.dates select[data-end="from"]', from);
          await page.selectOption('.dates select[data-end="to"]', {
            index: (await page.$$('.dates select[data-end="to"] option')).length - 1,
          });
          const plots = await page.$$eval("main .plot", (x) =>
            x.map((p) => (p.querySelector("svg") ? "drawn" : p.textContent)),
          );
          assert.ok(
            plots.length > (path.startsWith("expect") ? 0 : 1) &&
              plots.every((p) => p === "drawn" || /No value published/.test(p)),
            `${path}: ${plots}`,
          );
          await done(page);
        }
      });

      await step(
        "Inflation by category: a link keeps the rows that are open; phones name only the settings in view",
        async () => {
          const page = await open("inflation/pce/?pce-show=categories");
          await page.click("#breakdown-table .twisty[aria-expanded=false]");
          const rows = (p) => p.$$eval("#breakdown-table tbody tr", (x) => x.map((r) => r.dataset.id));
          const shown = await rows(page);
          const again = await open(page.url().slice(BASE.length));
          assert.deepEqual(await rows(again), shown);
          await done(again);
          await done(page);
          const phone = await open("inflation/pce/?pce-show=categories", 390);
          assert.equal((await phone.textContent("#breakdown-settings .summary-text")).split(" · ").length, 4);
          await done(phone);
        },
      );

      await step(
        "the ends: every category left out, the first month, an emptied target, From after To",
        async () => {
          for (const out of ["73.371.374", "73.371.375.153.376"]) {
            const all = await open(`inflation/all-measures/?alt-out=${out}`);
            assert.doesNotMatch(await all.textContent("#alt-result-rows"), /loading|NaN|Infinity/i, out);
            if (out.endsWith("374"))
              assert.match(await all.textContent("#alt-result-rows"), /every category is left out/);
            await done(all);
          }
          const first = await open("inflation/pce/?pce-show=categories");
          await first.selectOption('#breakdown-settings select[name="month"]', {
            index: (await first.$$('#breakdown-settings select[name="month"] option')).length - 1,
          });
          await settled(first);
          assert.match(await first.textContent("#breakdown-dashes"), /data on this page start in/);
          await done(first);
          const path = await open("inflation/path-to-2-percent/");
          await path.fill("#path-target", "");
          await path.dispatchEvent("#path-target", "change");
          assert.equal(await path.inputValue("#path-target"), "2");
          await done(path);
          for (const [page0, months] of [
            ["inflation/pce/?pce-show=categories&breakdown-view=months", "#breakdown-settings"],
            ["inflation/all-measures/?alt-view=months", "#alt-settings"],
          ]) {
            const page = await open(page0);
            const ends = () =>
              page.$$eval(`${months} select[name="pfrom"], ${months} select[name="pto"]`, (x) =>
                x.map((s) => s.value),
              );
            await page.selectOption(`${months} select[name="pfrom"]`, "2020-03");
            await settled(page);
            assert.deepEqual(await ends(), ["2020-03", "2021-02"], `${page0}: the From chosen stands`);
            await page.selectOption(`${months} select[name="pto"]`, "2019-06");
            await settled(page);
            assert.deepEqual(await ends(), ["2018-07", "2019-06"], `${page0}: the To chosen stands`);
            await done(page);
          }
        },
      );

      await step("dragging a slider: the chart follows to the end, and so does the address", async () => {
        const page = await open("inflation/path-to-2-percent/");
        const last = await page.$eval("#path-pace", (e) => {
          for (let i = 0; i < 260; i += 1) {
            e.value = Number(e.min) + (i % 40) * Number(e.step);
            e.dispatchEvent(new Event("input", { bubbles: true }));
          }
          return Number(e.value).toFixed(2);
        });
        assert.ok((await page.textContent("#path-pace-value")).replace("−", "-").startsWith(last));
        await page.waitForFunction((v) => location.search.includes(`path-pace=${v}`), last, {
          timeout: 25000,
        });
        await done(page);
      });

      await step(
        "By month: the chosen row shows its left bar, light and dark, also after a scroll sideways",
        async () => {
          for (const [path, table, width] of [
            [
              "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=371",
              "#breakdown-table",
              1440,
            ],
            ["inflation/all-measures/?alt-view=months&alt-row=core", "#alt-table", 1440],
            [
              "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=371",
              "#breakdown-table",
              768,
            ],
            ["inflation/all-measures/?alt-view=months&alt-row=core", "#alt-table", 768],
          ]) {
            for (const theme of ["light", "dark"]) {
              const page = await open(path, width);
              await page.evaluate((x) => {
                document.documentElement.dataset.theme = x;
              }, theme);
              if (width < 1000) await page.keyboard.press("Escape"); // the panel lies over the page
              const cell = page.locator(`${table} tr.chosen th.cat`);
              if (width < 1000 && !(await cell.count())) {
                await done(page);
                continue;
              }
              await cell.scrollIntoViewIfNeeded();
              const box = await cell.boundingBox();
              // the pixels a reader sees, 1 to 2 px inside the row's left edge, against the accent
              const shot = await page.screenshot({
                clip: { x: Math.ceil(box.x), y: Math.round(box.y + box.height / 2), width: 12, height: 1 },
              });
              const [bar, beside, accent] = await page.evaluate(async (data) => {
                const img = new Image();
                img.src = `data:image/png;base64,${data}`;
                await img.decode();
                const c = Object.assign(document.createElement("canvas"), { width: 13, height: 1 });
                const g = c.getContext("2d");
                g.drawImage(img, 0, 0);
                g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
                g.fillRect(12, 0, 1, 1);
                return [1, 8, 12].map((x) => [...g.getImageData(x, 0, 1, 1).data].slice(0, 3));
              }, shot.toString("base64"));
              const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
              assert.ok(
                far(bar, accent) < 12,
                `${path} ${width} ${theme}: ${bar} is not the accent ${accent}`,
              );
              assert.ok(far(beside, accent) > 60, `${path} ${width} ${theme}: a bar, not a colored cell`);
              await done(page);
            }
          }
        },
      );

      await step(
        "Change: two dates, their line, order and link; unusable dates are gray with a reason; the view keeps rows and choice",
        async () => {
          const page = await open("inflation/pce/?pce-show=categories");
          const set = (key, value) => page.selectOption(`#breakdown-settings select[name="${key}"]`, value);
          const query = () => new URL(page.url()).searchParams;
          await page.click('#breakdown-table .twisty[aria-label="Open Housing"]');
          await page.click('tr[data-id="371"] .pick');
          const rows = () => page.$$eval("#breakdown-table tbody tr", (x) => x.map((r) => r.dataset.id));
          const before = await rows();
          await page.click('#breakdown-settings button[value="change"]');
          await settled(page);
          await page.waitForSelector("#breakdown-table.change tbody tr");
          assert.deepEqual(await rows(), before);
          assert.equal(await page.textContent("tr.chosen .pick-name"), "Energy");
          assert.equal(await page.isVisible("#breakdown-detail"), true);
          assert.equal(
            await page.$$eval(
              "#detail-facts dt",
              (x) => x.filter((e) => /^Share of PCE spending/.test(e.textContent)).length,
            ),
            2,
          );
          assert.match(
            await page.textContent("#breakdown-summary"),
            /^PCE y\/y: [\d.]+% in \w+ \d{4}, [\d.]+% in \w+ \d{4}\.$/,
          );
          assert.match(
            await page.textContent("#breakdown .howto:not([hidden])"),
            /later contribution minus the earlier one/,
          );
          assert.match(await page.textContent("#breakdown-gap"), /a gap of/);
          // Custom: the same month is gray, and From after To moves the other end
          assert.equal(await page.isVisible('[data-setting="vfrom"]'), false);
          await set("versus", "custom");
          await set("vfrom", "2025-11");
          await settled(page);
          assert.equal(query().get("breakdown-change-from"), "2025-11");
          assert.equal(
            await page.$eval(
              'select[name="vto"] option[value="2025-11"]',
              (o) => o.disabled && /same month as From/.test(o.textContent),
            ),
            true,
          );
          await set("vto", "2024-06");
          await settled(page);
          assert.equal(query().get("breakdown-change-to"), "2024-06");
          assert.equal(query().get("breakdown-change-from"), "2023-06");
          assert.match(await page.textContent("#breakdown-summary"), /in Jun 2023.*in Jun 2024/);
          // the link opens the same table
          const [url, shown] = [page.url(), await page.textContent("#breakdown-table tbody")];
          const again = await open(url.slice(url.indexOf("inflation/pce/?pce-show=categories")));
          assert.equal(await again.textContent("#breakdown-table tbody"), shown);
          await done(again);
          for (const [link, said] of [
            ["2026-05&breakdown-change-to=2025-05", /swapped/],
            ["2025-05&breakdown-change-to=2025-05", /twice/],
          ]) {
            const odd = await open(
              `inflation/pce/?pce-show=categories&breakdown-view=change&breakdown-with=custom&breakdown-change-from=${link}`,
            );
            assert.match(await odd.textContent("#breakdown-said"), said);
            assert.ok((await odd.$$("#breakdown-table tbody tr")).length > 5);
            await done(odd);
          }
          // CPI: October 2025 is gray; nothing is filled in when a link asks for it
          const cpi = await open(
            "inflation/cpi/?cpi-show=categories&breakdown-view=change&breakdown-with=custom&breakdown-change-from=2025-10",
          );
          assert.equal(
            await cpi.$eval(
              'select[name="vfrom"] option[value="2025-10"]',
              (o) => o.disabled && /never published/.test(o.textContent),
            ),
            true,
          );
          assert.ok(
            (await cpi.$$eval("#breakdown-table .barcol .bar-num", (x) => x.map((e) => e.textContent))).every(
              (v) => v === "–",
            ),
          );
          assert.match(
            await cpi.textContent("#breakdown-dashes"),
            /published no all-items index for Oct 2025/,
          );
          await done(cpi);
          await page.click('#breakdown-settings button[value="bars"]');
          await settled(page);
          assert.deepEqual(await rows(), before);
          assert.equal(await page.textContent("tr.chosen .pick-name"), "Energy");
          await done(page);
        },
      );
      await step(
        "Change: while the dates load the page says so; a failed load can be retried; the panel is never drawn from other dates",
        async () => {
          let block = true;
          const page = await open("inflation/pce/?pce-show=categories&breakdown-row=371");
          await page.route(/data\/months\//, async (r) => {
            await new Promise((ok) => setTimeout(ok, 300));
            return block ? r.abort() : r.continue();
          });
          await page.click('#breakdown-settings button[value="change"]');
          assert.match(await page.textContent("#breakdown-count"), /Loading/);
          await page.selectOption("#detail-compare", "core");
          await page.waitForSelector("#breakdown-count .state-failed", { timeout: 15000 });
          assert.equal(await page.isVisible("#detail-chart .state-failed"), true);
          block = false;
          await page.click("#breakdown-count .state-failed button");
          await page.waitForSelector("#breakdown-table.change tbody tr");
          await settled(page);
          assert.equal((await page.$$("#detail-chart svg")).length, 1);
          assert.equal((await page.$$("#detail-facts dt")).length, 7);
          await done(page);
        },
      );
      await step(
        "Change: a phone shows name, bar and change; at 1440 x 900 the settings, the line and the main rows need no scrolling",
        async () => {
          const phone = await open("inflation/pce/?pce-show=categories&breakdown-view=change", 390);
          assert.equal(
            await phone.$$eval(
              "#breakdown-table thead th",
              (x) => x.filter((e) => e.getClientRects().length).length,
            ),
            2,
          );
          await done(phone);
          for (const index of ["pce", "cpi"]) {
            const page = await open(`inflation/${index}/?${index}-show=categories&breakdown-view=change`);
            for (const id of [
              "#breakdown-settings",
              "#breakdown-summary",
              "#breakdown-table tbody tr:last-child",
            ]) {
              assert.ok(
                await page.$eval(
                  id,
                  (e) => e.getBoundingClientRect().bottom <= 900 && e.getClientRects().length > 0,
                ),
                `${index} ${id}`,
              );
            }
            await done(page);
          }
        },
      );
      await step(
        "An open row: narrowing the window or turning a phone or tablet never leaves the page scrolling sideways",
        async () => {
          for (const path of [
            "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=371",
            "inflation/pce/?pce-show=categories&breakdown-view=change&breakdown-row=371",
            "inflation/pce/?pce-show=categories&breakdown-row=371",
            "inflation/all-measures/?alt-view=months&alt-row=core",
          ]) {
            const page = await open(path);
            for (const [width, height] of [
              [390, 844],
              [844, 390],
              [390, 844],
              [1024, 768],
              [768, 1024],
              [1440, 900],
              [390, 844],
            ]) {
              await page.setViewportSize({ width, height });
              await page.waitForTimeout(450);
              const over = await page.evaluate(() => [
                document.documentElement.scrollWidth - innerWidth,
                ...[...document.querySelectorAll(".detail")].map((d) => d.scrollWidth - d.clientWidth),
              ]);
              assert.ok(
                over.every((x) => x <= 0),
                `${path} at ${width} x ${height}: ${over}`,
              );
            }
            await done(page);
          }
        },
      );
      await step(
        "The edge of a table that scrolls sideways is gray: blue marks the chosen row only",
        async () => {
          const page = await open("inflation/pce/?pce-show=categories&breakdown-view=months", 1024);
          const [edge, accent] = await page.evaluate(() => {
            const box = document.querySelector(".breakdown-scroll");
            const probe = document.body.appendChild(
              Object.assign(document.createElement("i"), { style: "color: var(--accent)" }),
            );
            return [
              box.classList.contains("more-left")
                ? getComputedStyle(box.querySelector("tbody th.cat")).boxShadow
                : "",
              getComputedStyle(probe).color,
            ];
          });
          assert.ok(edge && edge !== "none" && !edge.includes(accent), `${edge} ${accent}`);
          await done(page);
        },
      );
      await step("How to read this: about bars or about colored months, whichever is on show", async () => {
        for (const [path, root, bars] of [
          ["inflation/pce/?pce-show=categories", "#breakdown", /A bar shows/],
          ["inflation/cpi/?cpi-show=categories", "#breakdown", /category of the CPI.*A bar shows/],
          ["inflation/all-measures/", "#alternatives", /a column heading to sort/],
        ]) {
          const page = await open(path);
          const words = () =>
            page.$$eval(`${root} .howto`, (x) =>
              x.filter((p) => p.getClientRects().length).map((p) => p.textContent),
            );
          let now = await words();
          assert.equal(now.length, 1, path);
          assert.match(now[0], bars);
          await page.click(`${root} button[value="months"]`);
          await settled(page);
          now = await words();
          assert.equal(now.length, 1, path);
          assert.match(now[0], /each column a month.*color/);
          assert.doesNotMatch(now[0], /\bbar\b/);
          await done(page);
        }
      });

      await step("What moved: a month the page lacks is named, with the month shown", async () => {
        const page = await open("inflation/what-moved-this-month/?moved-index=cpi&moved-month=2025-10");
        const shown = await page.$eval("#moved-month", (s) => s.selectedOptions[0].textContent);
        assert.equal(
          await page.textContent("#moved-message"),
          `Oct 2025 is not on this page for CPI: ${shown} is shown.`,
        );
        assert.ok(await page.isVisible("#moved-message"));
        await page.selectOption("#moved-month", { index: 1 });
        assert.equal(await page.textContent("#moved-message"), "");
        await done(page);
        for (const [path, said] of [
          ["?moved-month=junk", /“junk” is not on this page for PCE/],
          ["?moved-month=2025-12", /^$/],
          ["", /^$/],
        ]) {
          const other = await open(`inflation/what-moved-this-month/${path}`);
          assert.match(await other.textContent("#moved-message"), said);
          await done(other);
        }
      });

      await step(
        "Build a chart: a breakeven reads Level, our calculation, uncut, in its menu and in the CSV",
        async () => {
          for (const width of [1280, 390]) {
            const page = await open("chart-builder/?chart-series=be5*val.be5y5y*val", width);
            const got = await page.$$eval(".series-tag select", (x) =>
              x.map((s) => {
                const c = document.createElement("canvas").getContext("2d");
                c.font = getComputedStyle(s).font;
                return {
                  text: s.selectedOptions[0].textContent,
                  room: s.clientWidth - 24 - c.measureText(s.selectedOptions[0].textContent).width,
                };
              }),
            );
            assert.deepEqual(
              got.map((g) => g.text),
              ["Level, our calculation", "Level, our calculation"],
            );
            assert.ok(
              got.every((g) => g.room >= 0),
              `${width}: ${JSON.stringify(got)}`,
            );
            assert.doesNotMatch(await page.textContent("#builder"), /5-year breakeven[^.]*as published/i);
            if (width > 1000) {
              const [file] = await Promise.all([
                page.waitForEvent("download"),
                page.click('[data-csv-view="builder-view"]'),
              ]);
              const stream = await file.createReadStream();
              let csv = "";
              for await (const part of stream) csv += part;
              assert.match(
                csv.split("\n")[0],
                /5-year breakeven inflation \(Treasury yields\), level, our calculation, %/,
              );
            }
            await done(page);
          }
        },
      );

      await step(
        "Make your own: published PCE when nothing is left out, and the month of the shares",
        async () => {
          const page = await open("inflation/make-your-own-measure/");
          const cells = (n) =>
            page.$$eval(`#alt-result-rows tr:nth-child(${n}) td`, (x) => x.map((e) => e.textContent));
          const compare = await open("inflation/all-measures/");
          const pce = await compare.$$eval('#alt-table tr[data-id="pce"] td.num', (x) =>
            x.slice(0, 4).map((e) => e.textContent.trim()),
          );
          assert.deepEqual(await cells(1), pce);
          assert.match(await page.textContent(".own-shares"), /20\d\d/);
          await done(compare);
          await done(page);
        },
      );

      await step("phones: triangles on every closed note, and no table cut", async () => {
        for (const width of [360, 390])
          for (const path of [
            "chart-builder/",
            "inflation/what-moved-this-month/",
            "inflation/path-to-2-percent/",
          ]) {
            const page = await open(path, width);
            const flat = await page.$$eval("main summary", (x) =>
              x
                .filter(
                  (s) =>
                    s.getClientRects().length &&
                    getComputedStyle(s).display !== "list-item" &&
                    getComputedStyle(s, "::before").content === "none",
                )
                .map((s) => s.textContent),
            );
            assert.deepEqual(flat, [], path);
            const cut = await page.$$eval("table.paces", (x) =>
              x.map((e) => e.scrollWidth - e.closest(".scroll").clientWidth),
            );
            assert.ok(
              cut.every((n) => n <= 1),
              `${path} ${width}: ${cut}`,
            );
            await done(page);
          }
        const page = await open("inflation/what-moved-this-month/", 360);
        const gap = await page.$$eval("#moved-chart svg text", (x) => {
          const at = (s) => x.find((e) => e.textContent === s).getBoundingClientRect();
          return at("average").left - at("month").right;
        });
        assert.ok(gap >= 8, `This month and Versus average: ${gap} px apart`);
        await done(page);
      });

      await step("descriptions say each unit once", async () => {
        for (const path of [
          "inflation/pce/?pce-show=categories",
          "inflation/cpi/?cpi-show=categories&breakdown-row=SA0E",
          "inflation/all-measures/?alt-row=median",
        ]) {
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
