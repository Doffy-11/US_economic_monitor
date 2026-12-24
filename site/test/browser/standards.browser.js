// Checked on every page: dates above every time-series chart, settings in two
// rows, layout at seven widths in three engines, 44 px controls, visible focus, no empty panel or
// inactive control, no signed zeros or file names in the text, old links, the page-not-found page.
// Needs a running preview, as builder.browser.js. BROWSERS and BASE work the same way.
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
const WIDTHS = [360, 390, 768, 1024, 1280, 1440, 1920];
const PAGES = [
  "inflation/",
  "chart-builder/",
  "inflation/all-measures/",
  "inflation/all-measures/?alt-open=none&alt-view=months",
  "inflation/all-measures/?alt-view=months",
  "inflation/pce/?pce-show=categories",
  "inflation/pce/?pce-show=categories&breakdown-view=months",
  "inflation/pce/?pce-show=categories&breakdown-view=change",
  "inflation/pce/?pce-show=categories&breakdown-view=change&breakdown-with=custom&breakdown-change-from=2025-11&breakdown-row=371",
  "inflation/pce/?parts-split=goods",
  "inflation/pce/?parts-split=cyclical",
  "inflation/what-moved-this-month/",
  "inflation/what-moved-this-month/?moved-item=New%20motor%20vehicles",
  "inflation/how-widespread/",
  "inflation/pce/?parts-split=supply",
  "inflation/expectations/",
  "inflation/expectations/?expect-who=businesses&expect-firms=index",
  "inflation/expectations/?expect-who=forecasters&expect-pros=pce",
  "inflation/path-to-2-percent/",
  "methods/",
  "404.html",
  // as a reader leaves them: a row chosen in By month, a panel open, ready-made charts
  "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=371",
  "inflation/all-measures/?alt-view=months&alt-row=ny_mct",
  "inflation/cpi/?cpi-show=categories&breakdown-row=SA0E",
  "chart-builder/?chart-series=ny_sce_1y*val.ny_sce_3y*val.ny_sce_5y*val.atl_bie*val.be5*val.be10*val.be5y5y*val",
  "chart-builder/?chart-series=median*yy.trimmed*yy.dallas_trimmed*yy.ny_mct*val.cpi_median*yy",
];
// each date control, with the chart title that must follow it
const DATED = [
  ["inflation/", "#overview-dates"],
  ["chart-builder/", "#builder-dates"],
  ["inflation/pce/?parts-split=goods", "#parts-dates"],
  ["inflation/how-widespread/", "#breadth-dates"],
  ["inflation/expectations/?expect-who=households", "#expect-dates"],
  ["inflation/path-to-2-percent/", "#path-dates"],
  ["inflation/pce/?pce-show=categories&breakdown-row=374", "#detail-dates"],
  ["inflation/all-measures/?alt-row=core", "#alt-dates"],
  ["inflation/what-moved-this-month/?moved-item=New%20motor%20vehicles", "#moved-dates"],
];

for (const name of wanted) {
  test(name, async (t) => {
    const browser = await ENGINES[name]();
    // ONLY=words runs the checks whose name has those words
    const step = (title, run) =>
      !process.env.ONLY || title.includes(process.env.ONLY) ? t.test(title, run) : null;
    const errors = [];
    const open = async (path, width = 1440, height = 900) => {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
      await page.goto(BASE + path, { waitUntil: "networkidle" });
      // on a busy machine the scripts can run after the network goes quiet: wait until the page has
      // drawn. A page that stays empty is not an error here; the tests below report it
      await page
        .waitForFunction(
          () => {
            const seen = (e) => e.getClientRects().length > 0;
            // toolbar() adds a Reset button to every settings bar once the page's script has run
            return (
              [...document.querySelectorAll(".toolbar-body")].every((b) =>
                b.querySelector(".reset-settings"),
              ) &&
              [...document.querySelectorAll(".plot")].filter(seen).every((p) => p.querySelector("svg")) &&
              [...document.querySelectorAll(".dates select")].filter(seen).every((s) => s.value)
            );
          },
          null,
          { timeout: 15000 },
        )
        .catch(() => {});
      return page;
    };
    const done = (page) => page.context().close();
    try {
      await step(
        "dates: one control, above the chart, the same buttons, five years, From and To",
        async () => {
          await Promise.all(
            DATED.map(async ([path, id]) => {
              const page = await open(path);
              await page.waitForFunction(
                (x) =>
                  [...document.querySelectorAll(".plot svg")].some(
                    (p) =>
                      document.querySelector(x).compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING,
                  ),
                id,
              );
              const got = await page.$eval(id, (d) => {
                const panel = d.closest(".chart-panel, .detail");
                const plot = [...document.querySelectorAll(".plot")].find(
                  (p) =>
                    p.querySelector("svg") && d.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING,
                );
                const box = d.getBoundingClientRect();
                const toolbar = d.closest(".toolbar");
                const last =
                  !toolbar ||
                  [...toolbar.querySelectorAll(".tool, .setting-help")]
                    .filter((e) => !d.contains(e) && e.getClientRects().length)
                    .every((e) => e.getBoundingClientRect().bottom <= box.top + 1);
                return {
                  labels: [...d.querySelectorAll(".toggle button")].map((b) => b.textContent),
                  pressed: d.querySelector('[aria-pressed="true"]')?.value,
                  ends: d.querySelectorAll("select").length,
                  custom: Boolean(d.querySelector(".dates-custom")),
                  above: box.bottom <= plot.getBoundingClientRect().top,
                  last,
                  many: panel.closest("section").querySelectorAll(".dates").length,
                };
              });
              assert.deepEqual(got.labels, ["1 year", "5 years", "Since 2019", "All"], path);
              assert.equal(got.pressed, "5y", path);
              assert.equal(got.ends, 2, path);
              assert.ok(got.above, `${path}: above the chart`);
              assert.ok(got.last, `${path}: the last line of the settings`);
              // a chosen period is kept in the link, and From and To follow it
              await page.click(`${id} button[value="1y"]`);
              assert.match(page.url(), /=1y/, path);
              if (got.custom) await page.click(`${id} .dates-custom`);
              const [from, to] = await page.$$eval(`${id} select`, (x) => x.map((s) => s.value));
              assert.equal(Number(to.slice(0, 4)) - Number(from.slice(0, 4)), 1, path);
              const first = await page.$eval(
                `${id} select[data-end="from"] option:last-child`,
                (o) => o.value,
              );
              await page.selectOption(`${id} select[data-end="from"]`, first);
              const again = await open(page.url().slice(BASE.length));
              assert.deepEqual(
                await again.$$eval(`${id} select`, (x) => x.map((s) => s.value)),
                [first, to],
                `${path}: the link restores the dates`,
              );
              await done(again);
              await done(page);
            }),
          );
        },
      );

      await step("the panels' old links open the same months", async () => {
        for (const [path, id] of [
          ["inflation/pce/?pce-show=categories&breakdown-row=374&breakdown-range=2016", "#detail-dates"],
          ["inflation/all-measures/?alt-row=core&alt-range=2016", "#alt-dates"],
        ]) {
          const page = await open(path);
          assert.equal(await page.inputValue(`${id} select[data-end="from"]`), "2016-01", path);
          assert.ok(await page.isVisible(`${id} select[data-end="from"]`), `${path}: From and To in view`);
          await done(page);
        }
      });

      await step("settings take two rows at most, plus the dates, at 1440 px", async () => {
        await Promise.all(
          PAGES.map(async (path) => {
            const page = await open(path);
            const rows = await page.$$eval(".toolbar-body", (x) =>
              x
                .filter((b) => b.getClientRects().length)
                .map((b) => {
                  // a new row starts where the middles of two controls are more than 10 px apart
                  const middles = [...b.children]
                    .filter((e) => e.getClientRects().length && e.offsetHeight)
                    .map((e) => (e.getBoundingClientRect().top + e.getBoundingClientRect().bottom) / 2)
                    .sort((m, n) => m - n);
                  return middles.filter((m, i) => i === 0 || m - middles[i - 1] > 10).length;
                }),
            );
            assert.ok(
              rows.every((n) => n <= 2),
              `${path}: ${rows}`,
            );
            await done(page);
          }),
        );
      });

      await step(
        "every page at seven widths: no sideways scroll, no cut heading, column or control",
        async () => {
          const found = [];
          // opened as a phone and as a laptop (the panel starts open only there), then resized
          for (const widths of [WIDTHS.filter((w) => w < 1280), WIDTHS.filter((w) => w >= 1280)]) {
            await Promise.all(
              PAGES.map(async (path) => {
                const page = await open(path, widths[0]);
                for (const width of widths) {
                  await page.setViewportSize({ width, height: 900 });
                  await page.waitForTimeout(400); // charts and tables redraw after a pause
                  found.push(
                    ...(
                      await page.evaluate(() => {
                        const out = [];
                        if (document.documentElement.scrollWidth > innerWidth) out.push("sideways scroll");
                        for (const e of document.querySelectorAll(
                          "h1, h2, h3, h4, th, td, button, label, .tool-name",
                        )) {
                          const box = e.getBoundingClientRect();
                          if (!box.width || e.closest(".visually-hidden, svg")) continue;
                          // wide tables scroll in their own box; everything else must fit the window
                          const scroller = e.closest(".scroll, .methods-body table, .own-list");
                          if (!scroller && (box.right > innerWidth + 1 || box.left < -1))
                            out.push(`outside: ${e.textContent.trim().slice(0, 40)}`);
                          if (
                            e.scrollWidth > e.clientWidth + 2 &&
                            e.clientWidth &&
                            getComputedStyle(e).display !== "inline"
                          )
                            out.push(`cut: ${e.tagName} ${e.textContent.trim().slice(0, 40)}`);
                        }
                        return [...new Set(out)];
                      })
                    ).map((x) => `${width} ${path || "/"} ${x}`),
                  );
                }
                await done(page);
              }),
            );
          }
          assert.deepEqual(found, []);
        },
      );

      await step("phones: every control is at least 44 px tall", async () => {
        const found = [];
        await Promise.all(
          PAGES.map(async (path) => {
            const page = await open(path, 390);
            for (const b of await page.$$(".change-settings")) if (await b.isVisible()) await b.click();
            found.push(
              ...(
                await page.$$eval("button, select, input, summary, nav a", (x) =>
                  x
                    .filter(
                      (e) =>
                        e.getClientRects().length &&
                        !e.closest("label.own-label") &&
                        e.type !== "checkbox" &&
                        e.getBoundingClientRect().height < 43.5 &&
                        !e.closest(".visually-hidden"),
                    )
                    .map(
                      (e) =>
                        `${e.tagName} ${e.className} ${(e.textContent || e.id).trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`,
                    ),
                )
              ).map((e) => `${path || "/"}: ${e}`),
            );
            await done(page);
          }),
        );
        assert.deepEqual([...new Set(found)], []);
      });

      await step("no empty panel or inactive control; no signed zero; no file name", async () => {
        const found = [];
        await Promise.all(
          PAGES.map(async (path) => {
            const page = await open(path);
            found.push(
              ...(
                await page.evaluate(() => {
                  const out = [];
                  const seen = (e) => e.getClientRects().length > 0;
                  for (const p of document.querySelectorAll(".chart-panel, .table-panel, .detail, .plot"))
                    if (seen(p) && !p.querySelector("svg") && !p.textContent.trim())
                      out.push(`empty ${p.id || p.className}`);
                  for (const c of document.querySelectorAll("button, select, input"))
                    if (
                      seen(c) &&
                      c.disabled &&
                      !(
                        c.getAttribute("aria-describedby") &&
                        seen(document.getElementById(c.getAttribute("aria-describedby")))
                      )
                    )
                      out.push(`inactive ${c.name || c.id || c.textContent}`);
                  const text = document.querySelector("main").innerText;
                  for (const m of text.match(/[−-]0(?:\.0+)?(?![\d.])(?=%| pp|\s|$)/gm) ?? [])
                    out.push(`signed zero ${m}`);
                  for (const m of text.match(/\S*(?:\.ya?ml|\.py|\.json|\.astro|docs\/|config\/)\S*/g) ?? [])
                    out.push(`file name ${m}`);
                  return out;
                })
              ).map((x) => `${path || "/"}: ${x}`),
            );
            await done(page);
          }),
        );
        assert.deepEqual(found, []);
      });

      await step("while data load, every panel says so, and none is empty", async () => {
        const found = [];
        const month = "2025-06";
        const paths = [
          "chart-builder/",
          "inflation/all-measures/?alt-view=months&alt-row=core",
          `inflation/all-measures/?alt-month=${month}&alt-row=core`,
          "inflation/pce/?pce-show=categories&breakdown-row=374",
          "inflation/pce/?pce-show=categories&breakdown-view=months&breakdown-row=374",
          `inflation/pce/?pce-show=categories&breakdown-month=${month}&breakdown-row=374`,
          "inflation/what-moved-this-month/?moved-item=New%20motor%20vehicles",
          `inflation/what-moved-this-month/?moved-month=${month}`,
          "inflation/how-widespread/?breadth-weight=equal",
          "inflation/how-widespread/?breadth-show=contribution",
          "inflation/how-widespread/?breadth-custom=4",
        ];
        await Promise.all(
          paths.map(async (path) => {
            const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
            const page = await context.newPage();
            // the data files are held back until the page has been looked at
            let release;
            const held = new Promise((r) => (release = r));
            let asked = 0;
            await page.route(/\/data\/.*\.json/, async (route) => {
              asked++;
              await held;
              await route.continue();
            });
            await page.goto(BASE + path, { waitUntil: "load" });
            for (let i = 0; !asked && i < 100; i++) await page.waitForTimeout(50);
            const look = () =>
              page.evaluate(() => {
                const seen = (e) => e.getClientRects().length > 0;
                const plots = [...document.querySelectorAll(".plot, .detail")].filter(seen);
                return {
                  empty: plots.filter((p) => !p.querySelector("svg, .state-loading")).map((p) => p.id),
                  loading: [...document.querySelectorAll(".state-loading")].filter(seen).length,
                };
              });
            const before = await look();
            if (!asked) found.push(`${path}: asked for no file`);
            if (before.empty.length || !before.loading)
              found.push(
                `${path}: ${before.empty.length ? `empty ${before.empty}` : "nothing says it is loading"}`,
              );
            release();
            await page
              .waitForFunction(
                () =>
                  ![...document.querySelectorAll(".state-loading")].some((e) => e.getClientRects().length),
                null,
                { timeout: 15000 },
              )
              .catch(() => found.push(`${path}: still loading`));
            found.push(...(await look()).empty.map((e) => `${path}: ${e} empty once loaded`));
            await context.close();
          }),
        );
        assert.deepEqual(found, []);
      });

      // Safari's own setting decides whether Tab reaches links, so this runs in the other two
      if (name !== "webkit")
        await step("keyboard: Tab reaches the page's controls, and focus always shows", async () => {
          const found = [];
          await Promise.all(
            PAGES.map(async (path) => {
              const page = await open(path);
              let reached = 0;
              for (let i = 0; i < 45; i++) {
                await page.keyboard.press("Tab");
                const got = await page.evaluate(() => {
                  const e = document.activeElement;
                  if (!e || e === document.body) return null;
                  const s = getComputedStyle(e);
                  return {
                    main: Boolean(e.closest("main")),
                    shows: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0,
                    what: `${e.tagName} ${e.id || e.className} ${e.textContent.trim().slice(0, 20)}`,
                  };
                });
                if (!got) break;
                reached += got.main;
                if (!got.shows) found.push(`${path || "/"}: ${got.what}`);
              }
              if (!reached) found.push(`${path || "/"}: nothing reached`);
              await done(page);
            }),
          );
          assert.deepEqual([...new Set(found)], []);
        });

      await step(
        "Build a chart: with two series, the chart starts in the first screen at 1280 x 800",
        async () => {
          const page = await open("chart-builder/?chart-series=core*yy.pce*yy", 1280, 800);
          const top = await page.$eval("#builder-charts .plot svg", (s) => s.getBoundingClientRect().top);
          assert.ok(top < 800 - 100, `the plot starts at ${Math.round(top)} px`);
          assert.equal(await page.inputValue("#builder-ready"), "pce");
          await page.click(".series-tag .remove");
          assert.equal(await page.inputValue("#builder-ready"), "", "Choose a chart again");
          await page.selectOption("#builder-ready", "trend");
          assert.ok((await page.$$(".series-tag")).length > 2);
          await page.click("#builder-reset");
          assert.deepEqual(await page.$$eval(".series-tag", (x) => x.map((e) => e.dataset.id)), ["pce"]);
          assert.equal(new URL(page.url()).search, "");
          await done(page);
        },
      );

      await step("Inflation by category: settings set under More options are in view", async () => {
        const page = await open("inflation/pce/?pce-show=categories&breakdown-bar=change");
        assert.ok(await page.isVisible('#breakdown-settings-more button[value="change"]'));
        assert.match(await page.textContent("#breakdown-settings .more-options"), /1 set/);
        const wrapped = await page.$$eval(
          "#breakdown-table .keep",
          (x) => x.filter((e) => e.getClientRects().length > 1).length,
        );
        assert.equal(wrapped, 0, "the chart icon stays with the name's last word");
        await page.goto(`${BASE}inflation/pce/?pce-show=categories&breakdown-view=months`, {
          waitUntil: "networkidle",
        });
        const top = await page.$eval("#breakdown-table thead th.cat", (h) => {
          const b = h.getBoundingClientRect();
          return document.elementFromPoint(b.left + 20, b.top + b.height / 2).textContent;
        });
        assert.equal(top, "Category", "its heading stays in front of the months");
        await done(page);
      });

      await step(
        "menu: headings as large as links and not clickable, no label over two lines, laptop and phone, light and dark",
        async () => {
          for (const [width, theme] of [
            [1280, "light"],
            [1440, "dark"],
            [390, "light"],
            [360, "dark"],
          ]) {
            const page = await open("inflation/pce/?pce-show=categories", width);
            await page.evaluate((x) => {
              document.documentElement.dataset.theme = x;
            }, theme);
            if (width < 640) await page.click("#menu-button");
            const got = await page.$eval(width < 640 ? "#menu" : "#site-nav", (nav) => {
              const size = (e) => parseFloat(getComputedStyle(e).fontSize);
              const links = [...nav.querySelectorAll("li a")];
              const heads = [...nav.querySelectorAll(".nav-heading")];
              const lines = (a) => {
                const r = document.createRange();
                r.selectNodeContents(a);
                return new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size;
              };
              return {
                names: links.map((a) => a.textContent),
                seen: [...links, ...heads].every((e) => e.getClientRects().length > 0),
                smaller: heads.filter((h) => size(h) < Math.max(...links.map(size))).length,
                clickable: heads.filter(
                  (h) =>
                    h.closest("a, button") ||
                    h.querySelector("a, button") ||
                    h.tabIndex >= 0 ||
                    getComputedStyle(h).cursor === "pointer" ||
                    getComputedStyle(h).textDecorationLine !== "none",
                ).length,
                long: links.filter((a) => lines(a) > 2).map((a) => a.textContent),
                current: nav.querySelector('[aria-current="page"]').textContent,
              };
            });
            assert.equal(got.names.length, width < 640 ? 11 : 8);
            assert.deepEqual(
              [got.seen, got.smaller, got.clickable, got.long, got.current],
              [true, 0, 0, [], "By category"],
              `${width} ${theme}`,
            );
            await done(page);
          }
        },
      );

      await step("Page not found: our own page, with the menu and the two links", async () => {
        const page = await open("no-such-page/");
        assert.match(await page.textContent("main h2"), /Page not found/);
        assert.equal((await page.$$("#site-top a")).length, 3);
        await page.click('main a:has-text("Compare inflation measures")');
        await page.waitForURL(/all-measures\/$/);
        await done(page);
      });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
