// Release dates: what is next on a given day, the sources of each page, and the built Release calendar.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { measures as activity } from "../src/lib/activity-data.js";
import { RELEASES, easternDay, inView, meetingDays, nextList, nextOf } from "../src/lib/calendar.js";
import { measures as labor } from "../src/lib/labor-data.js";
import * as view from "../src/lib/labor-view.js";
import { measures as inflation } from "../src/lib/measures-data.js";
import { FAMILY, OUTSIDE, SOURCES, calendar, sourceDates } from "../src/lib/source-dates.js";
import { MONITORS, TOPICS } from "../src/lib/topics.js";

const file = calendar();
const HOME = [...new Set(MONITORS.flatMap((m) => RELEASES[m.id])), "fomc"];

test("the day is that of Washington, in winter and in summer", () => {
  assert.equal(easternDay(new Date("2027-01-06T04:59:00Z")), "2027-01-05");
  assert.equal(easternDay(new Date("2027-01-06T05:00:00Z")), "2027-01-06");
  assert.equal(easternDay(new Date("2027-07-01T03:59:00Z")), "2027-06-30");
  assert.equal(easternDay(new Date("2027-07-01T04:00:00Z")), "2027-07-01");
});

test("a release is next through its own day, and the following one the day after", () => {
  for (const [id, { dates }] of Object.entries(file.releases))
    dates.forEach(([period, date], i) => {
      assert.deepEqual(nextOf(file, id, date).slice(0, 2), [period, date], id);
      const after = new Date(Date.parse(date) + 864e5).toISOString().slice(0, 10);
      assert.equal(nextOf(file, id, after)?.[1], dates[i + 1]?.[1], id);
    });
  const fomc = (day) => nextList(file, ["fomc"], day)[0].when;
  assert.deepEqual(["2027-01-26", "2027-01-27", "2027-01-28", "2027-12-01"].map(fomc), [
    "26–27 Jan 2027",
    "26–27 Jan 2027",
    "16–17 Mar 2027",
    "25–26 Jan 2028",
  ]);
  assert.equal(meetingDays({ start: "2027-08-31", date: "2027-09-01" }), "31 Aug 2027 – 1 Sep 2027");
});

test("the home page's list: all 18 releases and the FOMC, in order, nothing past", () => {
  assert.equal(HOME.length, 19);
  for (const [today, first] of [
    ["2026-12-30", "Job openings (JOLTS), Nov 2026"],
    ["2027-01-06", "Factory orders, full report, Nov 2026"],
    ["2027-01-30", null],
  ]) {
    const rows = nextList(file, HOME, today);
    assert.equal(rows.length, 19);
    assert.ok(
      rows.every((r, i) => r.at >= today && (!i || r.at >= rows[i - 1].at)),
      today,
    );
    if (first) assert.equal(rows[0].text, first);
  }
});

test("the calendar's filter and its eight weeks", () => {
  const row = { start: "2027-01-26", date: "2027-01-27", groups: ["fomc"] };
  assert.ok(inView(row, { today: "2027-01-27", group: "fomc", until: "2027-03-24" }));
  assert.ok(!inView(row, { today: "2027-01-28", group: "all", until: null }));
  assert.ok(!inView(row, { today: "2026-12-01", group: "all", until: "2027-01-25" }));
  assert.ok(!inView(row, { today: "2026-12-30", group: "labor", until: null }));
});

test("every page lists the sources of its figures, each with a link and its dates", () => {
  for (const t of [...TOPICS.filter((x) => x.monitor || x.id === "builder"), { id: "home" }]) {
    const { rows, latest, retrieved } = sourceDates(t.id, t.monitor);
    assert.ok(latest || retrieved, t.id);
    for (const r of rows)
      assert.ok(
        r.name &&
          r.page?.startsWith("https://") &&
          !/undefined|NaN/.test(r.latest) &&
          (r.released || r.retrieved),
        `${t.id}: ${r.id}`,
      );
  }
  const of = (r) =>
    r.publisher === "census_qpc" ? "plant_capacity" : (r.publisher ?? FAMILY[r.family] ?? r.family);
  const has = (page, ids) => {
    for (const id of new Set(ids)) assert.ok(SOURCES[page].includes(id), `${page}: ${id}`);
  };
  const rows = [...labor().file.groups, ...activity().file.groups].flatMap((g) => g.rows);
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const page of Object.keys(view.PAGES)) {
    if (!SOURCES[page]) continue;
    has(
      page,
      view.everyView(page).flatMap((s) =>
        view
          .seriesOf(view.chart(page, s))
          .map(([id]) => byId.get(id))
          .filter(Boolean)
          .map(of),
      ),
    );
  }
  has(
    "labor",
    view.MAIN.map(([id]) => of(byId.get(id))),
  );
  has(
    "labor_compare",
    labor()
      .file.groups.flatMap((g) => g.rows)
      .map(of),
  );
  has(
    "activity_compare",
    activity()
      .file.groups.flatMap((g) => g.rows)
      .map(of),
  );
  const outside = inflation().file.groups.flatMap((g) =>
    g.rows.filter((r) => r.publisher).map((r) => [g.id, r.publisher]),
  );
  has(
    "alternatives",
    outside.map(([, p]) => p),
  );
  has(
    "expect",
    outside.filter(([g]) => g.startsWith("expect")).map(([, p]) => p),
  );
  has("builder", [...Object.keys(file.releases), ...Object.keys(OUTSIDE)]);
});

test(
  "built calendar: every date to the end of the year, the eight meetings, four with projections",
  { skip: !process.env.BUILT && "after a build: make site" },
  () => {
    const html = readFileSync(new URL("../dist/release-calendar/index.html", import.meta.url), "utf8");
    const rows = [
      ...html.matchAll(/<tr role="row" data-start="([^"]+)" data-date="([^"]+)" data-groups="([^"]+)"/g),
    ].map((m) => m.slice(1));
    const today = easternDay();
    const wanted = Object.values(file.releases)
      .flatMap((r) => r.dates)
      .filter(([, d]) => d >= today).length;
    assert.ok(
      Math.abs(rows.filter(([, , g]) => g !== "fomc").length - wanted) <= 6,
      "the site may have been built the day before",
    );
    if (today < "2027-01-27") {
      assert.equal(rows.filter(([, , g]) => g === "fomc").length, 8);
      assert.equal(html.match(/With economic projections/g).length, 4);
    }
    const shown = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
    assert.match(shown, /Latest release: [^<]+ · <button/);
    assert.doesNotMatch(shown, /Data retrieved|Glossary of rate labels|Full list of sources/);
  },
);
