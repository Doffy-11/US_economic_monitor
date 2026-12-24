// What comes next, worked out in the reader's browser from the release dates of the page (data/processed/calendar.json,
// written into it by layouts/Page.astro): the Release calendar, Next releases and the Next column of Source dates.
// "Today" is the day in Washington, where the releases come out. A release counts as next through its own day.
import { day, month, quarter } from "./format.js";

/** The releases of each monitor. A release of two monitors is listed once where both are shown. */
export const RELEASES = {
  inflation: ["cpi", "pce", "ppi", "imports"],
  labor: ["jobs", "jolts", "productivity", "eci", "weekly", "real_earnings"],
  activity: [
    "gdp",
    "pce",
    "retail",
    "construction",
    "home_sales",
    "durable",
    "factory",
    "ip",
    "hpi",
    "productivity",
  ],
};
export const QUARTERLY = new Set(["gdp", "productivity", "eci", "weekly"]);
export const WEEKS = 8;

/** The day it is in Washington: "2026-12-30". */
export const easternDay = (now = new Date()) => {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return `${part.year}-${part.month}-${part.day}`;
};
export const plusDays = (date, n) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export const periodOf = (id, reference) => (QUARTERLY.has(id) ? quarter(reference) : month(reference));
/** Both days of a meeting: "26–27 Jan 2027". */
export const meetingDays = ({ start, date }) =>
  start.slice(0, 7) === date.slice(0, 7)
    ? `${Number(start.slice(8))}–${day(date)}`
    : `${day(start)} – ${day(date)}`;

/** The next date of a release from `today` on: [period, day, 1 for a later estimate], or null. */
export const nextOf = (calendar, id, today) =>
  calendar.releases[id].dates.find(([, date]) => date >= today) ?? null;
/** The next release date in words, "" when none is known. */
export const nextDay = (calendar, id, today) => {
  const next = nextOf(calendar, id, today);
  return next ? day(next[1]) : "";
};

/** The next date of each release, and of the FOMC ("fomc"), in order: [{ id, text, when }]. */
export function nextList(calendar, ids, today) {
  return ids
    .map((id) => {
      if (id === "fomc") {
        const m = calendar.fomc.dates.find((x) => x.date >= today);
        return {
          id,
          text: "FOMC meeting",
          when: m ? meetingDays(m) : "not yet scheduled",
          at: m?.start ?? "9",
        };
      }
      const next = nextOf(calendar, id, today);
      const { name } = calendar.releases[id];
      return {
        id,
        text: next ? `${name}, ${periodOf(id, next[0])}` : name,
        when: next ? day(next[1]) : "not yet scheduled",
        at: next?.[1] ?? "9",
      };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Whether a row of the Release calendar is in view. `row`: { start, date, groups }; `until`: null for all. */
export const inView = (row, { today, group, until }) =>
  row.date >= today && (group === "all" || row.groups.includes(group)) && (!until || row.start <= until);
