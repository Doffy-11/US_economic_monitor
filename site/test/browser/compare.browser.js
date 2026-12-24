// Compare inflation measures: the Month column, "to date" and "preliminary", what a sort ranks, and
// a file that holds what the table shows; then the same questions on the other pages with a month,
// a sort or a download. Needs a running preview, as builder.browser.js; BROWSERS, BASE and ONLY
// work the same way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright-core";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE ?? "http://localhost:4321/US_economic_monitor/";
const ENGINES = {
  chrome: () => chromium.launch({ executablePath: CHROME }),
  firefox: () => firefox.launch(),
  webkit: () => webkit.launch(),
};
const wanted = (process.env.BROWSERS ?? "chrome,firefox,webkit").split(",");
const PERIODS = ["latest", "2026-12", "2026-11", "2026-09", "2025-10", "1960-01"];
const SORTS = ["groups", "release", "mm", "3m", "6m", "yy"];
const PHILLY = /Philadelphia Fed/;

/** A CSV as rows of text. */
function parse(text) {
  const rows = [[]];
  let [cell, quoted] = ["", false];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1).push(cell);
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  return rows.slice(0, -1);
}

for (const name of wanted) {
  test(name, async (t) => {
    const browser = await ENGINES[name]();
    const step = (title, run) =>
      !process.env.ONLY || title.includes(process.env.ONLY) ? t.test(title, run) : null;
    const errors = [];
    const open = async (path, width = 1440, theme = null) => {
      const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
      if (theme) await context.addInitScript((v) => localStorage.setItem("theme", v), theme);
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
      await page.goto(BASE + path, { waitUntil: "load" });
      return page;
    };
    // drawn, and not waiting for the history of the months
    const ready = (page) =>
      page.waitForFunction(() => {
        const c = document.querySelector("#alt-count")?.textContent;
        return c && !c.startsWith("Loading");
      });
    const table = async (query, width, theme) => {
      const page = await open(`inflation/all-measures/?${query}`, width, theme);
      await ready(page);
      return page;
    };
    const done = (page) => page.context().close();
    /** What the table shows: headings, and each row's name, cells and the lines under them. */
    const seen = (page) =>
      page.evaluate(() => {
        const text = (e) => {
          const c = e.cloneNode(true);
          c.querySelectorAll(".qtag, .mark, .visually-hidden").forEach((x) => x.remove());
          return c.textContent.trim();
        };
        return {
          head: [...document.querySelectorAll("#alt-table thead th")].map((e) => ({
            text: e.textContent,
            width: e.getBoundingClientRect().width,
            seen: e.getClientRects().length > 0,
          })),
          rows: [...document.querySelectorAll("#alt-table tbody tr[data-id]")].map((tr) => ({
            id: tr.dataset.id,
            name: tr.querySelector(".pick").textContent.trim(),
            credit: tr.querySelector(".credit")?.textContent ?? "",
            cells: [...tr.querySelectorAll("td")].map((td) => ({
              text: text(td),
              under: (td.querySelector(".qtag")?.textContent ?? "").replaceAll("\u00a0", " "),
              mark: td.querySelector(".mark")?.title ?? "",
            })),
          })),
          count: document.querySelector("#alt-count").textContent,
          marks: document.querySelector("#alt-marks").hidden
            ? ""
            : document.querySelector("#alt-marks").textContent,
          nofile: !document.querySelector("#alt-nofile").hidden,
        };
      });
    const file = async (page, view) => {
      const [got] = await Promise.all([
        page.waitForEvent("download"),
        page.click(`[data-csv-view="${view}"]`),
      ]);
      return parse(await readFile(await got.path(), "utf8"));
    };
    const digits = (s) => Number(s.replace("−", "-").replace(/[^0-9.-]/g, ""));
    /** A number of the file equals the one on the page, at the page's precision. */
    const agrees = (shown, value, what) => {
      if (shown === "–") return assert.equal(value, "", what);
      assert.ok(
        value !== "" &&
          Math.abs(digits(shown) - Number(value)) <=
            0.5 * 10 ** -(shown.split(".")[1]?.replace(/\D/g, "").length ?? 0) + 1e-6,
        `${what}: ${shown} and ${value}`,
      );
    };
    try {
      await step("Month is the last column for every month, sort and search, at one width", async () => {
        for (const width of [1440, 390, 360]) {
          const widths = new Set();
          for (const month of PERIODS)
            for (const sort of SORTS) {
              // a sorted table needs only two of the months; By group, all of them
              if (sort !== "groups" && !["latest", "2026-11"].includes(month)) continue;
              const page = await table(`alt-open=none&alt-month=${month}&alt-sort=${sort}`, width);
              const s = await seen(page);
              assert.equal(s.head.at(-1).text, "Month", `${month} ${sort}`);
              assert.ok(
                s.rows.length && s.rows.every((r) => r.cells.at(-1).text !== ""),
                `${month} ${sort}: a month or a dash in each row`,
              );
              widths.add(
                s.head
                  .filter((h) => h.seen)
                  .map((h) => Math.round(h.width))
                  .join(" "),
              );
              const [right, box] = await page.$eval("#alt-table thead th:last-child", (e) => [
                e.getBoundingClientRect().right,
                e.closest(".breakdown-scroll").getBoundingClientRect().right,
              ]);
              assert.ok(
                right <= box + 1,
                `${width} ${month} ${sort}: Month ends at ${right}, the box at ${box}`,
              );
              await done(page);
            }
          assert.equal(widths.size, 1, `${width}: ${[...widths].join(" | ")}`);
        }
        const page = await table("alt-open=none&alt-month=2026-11&alt-q=median&alt-avg=on");
        const s = await seen(page);
        assert.equal(s.head.at(-1).text, "Month");
        assert.ok(s.rows.length > 1);
        await done(page);
      });
      await step("each row names the month of its value; one with none, its latest", async () => {
        const row = async (month, id) => {
          const page = await table(`alt-open=all&alt-month=${month}`);
          const s = await seen(page);
          await done(page);
          return (x) => {
            const c = s.rows.find((r) => r.id === x).cells.at(-1);
            return [c.text, c.under];
          };
        };
        const nov = await row("2026-11");
        assert.deepEqual(nov("cpi"), ["Nov 26", ""]);
        assert.deepEqual(nov("core"), ["Nov 26", ""]);
        assert.deepEqual(nov("sf_cyclical"), ["–", "latest Oct 26"]); // until the San Francisco Fed publishes November
        assert.deepEqual(nov("gdp_price"), ["–", "latest Q3 2026"]);
        const sep = await row("2026-09");
        assert.deepEqual(sep("gdp_price"), ["Q3 2026", ""]);
        assert.deepEqual(sep("be5"), ["Sep 26", ""]);
        const dec = await row("2026-12");
        assert.deepEqual(dec("be5"), ["Dec 26", "to date"]);
        for (const id of ["cpi", "core"]) assert.deepEqual(dec(id), ["–", "latest Nov 26"]);
        const gap = await row("2025-10");
        assert.deepEqual(gap("cpi"), ["–", ""]);
        assert.deepEqual(gap("core"), ["Oct 25", ""]);
        assert.deepEqual((await row("latest"))("be5"), ["Dec 26", "to date"]);
        assert.deepEqual((await row("1960-01"))("be5"), ["–", ""]);
      });
      await step("a sort by a rate ranks inflation rates only, and says what it leaves out", async () => {
        for (const sort of ["mm", "3m", "6m", "yy"]) {
          const page = await table(`alt-open=none&alt-sort=${sort}`);
          const s = await seen(page);
          const at = ["mm", "3m", "6m", "yy"].indexOf(sort);
          const values = s.rows.map((r) => (r.cells[at].text === "–" ? -Infinity : digits(r.cells[at].text)));
          assert.deepEqual(
            values,
            [...values].sort((a, b) => (a === b ? 0 : b - a)),
            sort,
          );
          assert.ok(
            !s.rows.some((r) => /spending at or above|expected|breakeven|contribution/i.test(r.name)),
            sort,
          );
          assert.ok(s.rows.some((r) => r.id === "ny_mct") && s.rows.some((r) => r.id === "dallas_trimmed"));
          assert.match(
            s.count,
            /103 left out, as they are not inflation rates: 24 shares, 1 index, 6 contributions in percentage points and 72 expectations\./,
          );
          await done(page);
        }
        const page = await table("alt-open=none&alt-sort=yy&alt-q=breakeven");
        assert.match(await page.textContent("#alt-table tbody"), /not inflation rates/);
        assert.ok(await page.isDisabled('[data-csv-view="alt-view"]'));
        await done(page);
      });
      await step("By month marks a value to date, and explains the mark", async () => {
        for (const [width, theme] of [
          [1440, "light"],
          [390, "dark"],
        ]) {
          const page = await table("alt-view=months&alt-open=none&alt-to=2026-12", width, theme);
          const s = await seen(page);
          assert.equal(s.rows.find((r) => r.id === "be5").cells.at(-1).mark, "to date");
          assert.equal(s.rows.flatMap((r) => r.cells).filter((c) => c.mark).length, 1);
          assert.match(s.marks, /^t = to date: the average of the days through \d+ Dec 2026/);
          await done(page);
        }
        const page = await table("alt-view=months&alt-open=none&alt-to=2026-11");
        assert.equal((await seen(page)).marks, "");
        await done(page);
      });
      await step("the file holds what the table shows, in both views", async () => {
        const cases = PERIODS.flatMap((m) => ["none", "all"].map((o) => `alt-month=${m}&alt-open=${o}`));
        cases.push(
          ...SORTS.slice(1).map((s) => `alt-open=none&alt-month=2026-11&alt-sort=${s}`),
          "alt-open=none&alt-q=median",
          "alt-open=all&alt-avg=on",
        );
        for (const q of cases) {
          const page = await table(q);
          const s = await seen(page);
          const [columns, ...rows] = await file(page, "alt-view");
          const kept = s.rows.filter((r) => !PHILLY.test(r.name));
          assert.deepEqual(
            rows.map((r) => r[1]),
            kept.map((r) => r.name),
            q,
          );
          assert.equal(s.nofile, kept.length < s.rows.length, `${q}: the note on what is not in the file`);
          const [m, st, late] = ["month", "status", "latest month"].map((c) =>
            columns.findIndex((x) => x.startsWith(c)),
          );
          kept.forEach((r, i) => {
            for (let k = 0; k < 4 + (q.includes("avg") ? 1 : 0); k++)
              agrees(r.cells[k].text, rows[i][3 + k], `${q} ${r.name}`);
            const when = r.cells.at(-1);
            assert.equal(
              rows[i][m] === "",
              when.text === "–",
              `${q} ${r.name}: ${rows[i][m]} and ${when.text}`,
            );
            if (/^Q/.test(when.text)) assert.equal(rows[i][m], when.text);
            assert.equal(rows[i][st], when.under.startsWith("latest") ? "" : when.under, `${q} ${r.name}`);
            if (late >= 0)
              assert.equal(rows[i][late] !== "", when.under.startsWith("latest"), `${q} ${r.name}`);
          });
          await done(page);
        }
        for (const q of [
          "alt-open=none&alt-to=2026-12",
          "alt-open=all&alt-to=2026-12",
          "alt-open=none&alt-to=2026-11&alt-sort=yy",
          "alt-open=none&alt-q=breakeven&alt-to=2026-12",
          "alt-open=all&alt-to=2025-12&alt-mrate=mm&alt-avg=on",
        ]) {
          const page = await table(`alt-view=months&${q}`);
          const s = await seen(page);
          const [columns, ...rows] = await file(page, "alt-view");
          const kept = s.rows.filter((r) => !PHILLY.test(r.name));
          assert.equal(rows.length, kept.length, q);
          assert.equal(s.nofile, kept.length < s.rows.length, q);
          const st = columns.indexOf("status");
          assert.equal(st, 2 + s.head.length - 1, `${q}: a column for each on show`);
          kept.forEach((r, i) => {
            assert.ok(r.name.startsWith(rows[i][1]), `${q}: ${r.name} and ${rows[i][1]}`);
            r.cells.forEach((c, k) => agrees(c.text, rows[i][2 + k], `${q} ${r.name}`));
            assert.equal(rows[i][st], r.cells.find((c) => c.mark)?.mark ?? "", `${q} ${r.name}`);
          });
          await done(page);
        }
      });
      await step("a shared link gives the same table; Reset goes back to the latest", async () => {
        const page = await table("alt-open=none");
        await page.selectOption('#alt-settings select[name="month"]', "2026-09");
        await page.selectOption('#alt-settings select[name="sort"]', "yy");
        await ready(page);
        const [mine, link] = [await seen(page), await page.evaluate(() => location.search.slice(1))];
        const other = await table(link);
        assert.deepEqual(await seen(other), mine);
        await done(other);
        await page.click(".toolbar:has(#alt-settings) .reset-settings, #alt-settings .reset-settings");
        const s = await seen(page);
        assert.equal(await page.inputValue('#alt-settings select[name="month"]'), "latest");
        assert.equal(s.head.at(-1).text, "Month");
        assert.equal(s.rows[0].id, "pce");
        assert.equal(s.rows.length, 11);
        await done(page);
      });
      await step(
        "other pages: Inflation by category and What moved inflation: the file holds the rows on show",
        async () => {
          for (const q of [
            "",
            "breakdown-month=2026-09",
            "breakdown-layout=ranked&breakdown-order=rate",
            "breakdown-view=months",
            "breakdown-view=change&breakdown-change-order=size",
            "breakdown-index=cpi&breakdown-month=2025-10",
            "breakdown-q=rent",
          ]) {
            const page = await open(`inflation/breakdown/?${q}`);
            await page.waitForSelector("#breakdown-table tbody tr[data-id]");
            const names = await page.$$eval("#breakdown-table tbody tr[data-id] .pick", (x) =>
              x.map((e) => e.textContent.trim()),
            );
            const [columns, ...rows] = await file(page, "breakdown-view");
            assert.deepEqual(
              rows.map((r) => r[columns.indexOf("category")]),
              names,
              q,
            );
            const m = columns.indexOf("month");
            if (m >= 0)
              assert.equal(rows[0][m], await page.inputValue('#breakdown-settings select[name="month"]'), q);
            await done(page);
          }
          for (const q of [
            "",
            "moved-month=2026-09&moved-sort=name",
            "moved-group=services",
            "moved-components=all&moved-index=cpi&moved-sort=now",
          ]) {
            const page = await open(`what-moved/?${q}`);
            await page.waitForSelector("#moved-chart svg");
            const [, ...rows] = await file(page, "moved-components");
            const month = await page.inputValue("#moved-month");
            assert.ok(rows.length > 3, q);
            if (q.includes("moved-month")) assert.equal(month, "2026-09");
            if (q.includes("sort=now")) {
              const v = rows.filter((r) => r[1] && r[0].toLowerCase() !== r[1]).map((r) => Number(r[2]));
              assert.ok(v.length > 20, q);
            }
            await done(page);
          }
        },
      );
      await step(
        "other pages: a month still running says so in Build a chart, Inflation expectations and a measure's panel",
        async () => {
          const chart = await open("chart-builder/?chart-series=be5*val.be10*val&chart-range=5");
          await chart.waitForSelector("#builder-charts svg");
          assert.match(await chart.textContent("#builder-charts .chart-readout"), /to date/);
          const made = await file(chart, "builder-view");
          const i = made[0].indexOf("status");
          assert.match(made.find((r) => r[0] === "2026-12")[i], /: to date/);
          assert.equal(made.find((r) => r[0] === "2026-11")[i], "");
          await done(chart);
          const expect = await open("inflation/expectations/?expect-who=markets");
          await expect.waitForSelector("#expect-chart-plot svg");
          assert.match(await expect.textContent("#expect-chart .chart-readout"), /Dec 2026, to date/);
          const got = await file(expect, "expect-chart");
          assert.match(got.find((r) => r[0] === "2026-12")[got[0].indexOf("status")], /to date/);
          await done(expect);
          const panel = await table("alt-open=none&alt-row=be5");
          await panel.waitForSelector("#alt-detail-chart svg");
          assert.match(await panel.textContent("#alt-detail .chart-readout"), /to date/);
          // read in the evening of 22 December in the East: the 23rd in UTC
          const michigan = await table("alt-open=none&alt-row=mich_1y");
          assert.match(await michigan.textContent("#alt-detail-source"), /Retrieved 22 Dec 2026\./);
          await done(michigan);
          await done(panel);
        },
      );
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
