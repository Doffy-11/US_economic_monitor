"""`python -m pipeline.due`: is there anything to update now, and is anything late?

Decides from the release calendar (config/release_calendar.yaml) and the data already committed.
BEA also publishes its dates as a file, read on every check, so a date BEA moves is noticed. BLS
does not allow programs on its website: its dates are the ones in our file, and a date it moves
is caught by the weekday run, which downloads everything.

Prints lines for GitHub Actions (`run=true|false`, `why=...`, `at=` the time); `--after` prints instead what
the owner should know once a run is over, one line each, or nothing."""

import argparse
import json
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

from pipeline import config
from pipeline.fetch.common import EASTERN, http, parse_json

NAMES = {
    "cpi": "CPI",
    "ppi": "PPI",
    "imports": "Import prices",
    "gdp": "GDP",
    "pce": "PCE",
    "jobs": "Jobs report",
    "jolts": "Job openings",
    "productivity": "Productivity",
    "eci": "Employment cost index",
    "weekly": "Usual weekly earnings",
    "real_earnings": "Real earnings",
    "retail": "Retail sales",
    "construction": "Housing starts and permits",
    "home_sales": "New home sales",
    "durable": "Durable goods orders",
    "factory": "Factory orders",
    "ip": "Industrial production",
    "hpi": "House prices",
}
ROWS = {"ppi": "ppi_fd", "imports": "import_all", "gdp": "gdp_price"}  # rows of the comparison table
BEA_NAMES = {"gdp": "Gross Domestic Product", "pce": "Personal Income and Outlays"}
RELEASED = time(8, 30)
LATER = {
    "jolts": time(10),
    "weekly": time(10),
    "home_sales": time(10),
    "factory": time(10),
    "ip": time(9, 15),
    "hpi": time(9),
}  # released at another hour
WEEK = timedelta(days=7)


def published(folder: Path) -> dict[str, str]:
    """{release: last month in the committed data}; a quarter is its last month."""
    out = dict(json.loads((folder / "release.json").read_text())["as_of"])
    rows = {
        r["id"]: r["as_of"]
        for g in json.loads((folder / "pce_alternatives.json").read_text())["groups"]
        for r in g["rows"]
    }
    out |= {name: rows[row] for name, row in ROWS.items()}
    for part in ("labor", "activity"):
        path = folder / part / "release.json"
        for name, month in (json.loads(path.read_text())["as_of"] if path.exists() else {}).items():
            out[name] = min(
                out.get(name, month), month
            )  # a release two monitors read is in when both have it
    return out


def on_day(calendar: dict, day: date) -> list[dict]:
    """The releases of one day."""
    return [{"name": name, **r} for name in NAMES for r in calendar[name] if r["date"] == day]


def pending(calendar: dict, have: dict, now: datetime) -> list[str]:
    """Today's releases that are out by the clock and not in our data. A later estimate of the
    same quarter has no new month to look for, so it stays pending all morning."""
    return [
        f"{NAMES[r['name']]} for {r['reference']}"
        for r in on_day(calendar, now.date())
        if now.time() >= LATER.get(r["name"], RELEASED)
        and (have[r["name"]] < r["reference"] or r.get("revision"))
    ]


def missing(calendar: dict, have: dict, at: datetime) -> list[str]:
    """Releases of the last week that are out by the clock at `at` and whose month is not in our data. A start
    that GitHub skipped is made up for by the next one, whatever the day. A later estimate has no new month to
    look for."""
    return [
        f"{NAMES[name]} for {r['reference']}"
        for name in NAMES
        for r in calendar[name]
        if have[name] < r["reference"]
        and at - WEEK <= datetime.combine(r["date"], LATER.get(name, RELEASED), EASTERN) <= at
    ]


def late(calendar: dict, have: dict, today: date) -> list[str]:
    """Releases (up to `today`) whose day has come and whose month is still not in our data."""
    return [
        f"{NAMES[name]} for {r['reference']}, due {r['date']}, is not in the data yet."
        for name in NAMES
        for r in calendar[name]
        if r["date"] <= today and have[name] < r["reference"]
    ]


def moved(calendar: dict, bea: dict, today: date) -> list[str]:
    """Dates of the next 60 days on which BEA's own calendar and ours differ."""
    out = []
    for name, title in BEA_NAMES.items():

        def near(days):
            return {d for d in days if today <= d <= today + timedelta(days=60)}

        theirs = near(
            datetime.fromisoformat(t).astimezone(EASTERN).date() for t in bea[title]["release_dates"]
        )
        for d in sorted(theirs ^ near(r["date"] for r in calendar[name])):
            out.append(
                f"{NAMES[name]}: BEA's calendar {'lists' if d in theirs else 'no longer lists'} {d}; "
                "correct config/release_calendar.yaml."
            )
    return out


def ending(calendar: dict, today: date) -> list[str]:
    """The calendar is typed in once a year: say so when a release has no date left after 30 days."""
    return [
        (
            f"{NAMES[name]}: config/release_calendar.yaml has no date after "
            f"{max(r['date'] for r in calendar[name])}; add next year's."
        )
        for name in NAMES
        if max(r["date"] for r in calendar[name]) < today + timedelta(days=30)
    ]


def failing(folder: Path, today: date) -> list[str]:
    """Outside sources that could not be read for a week or more."""
    out = []
    for path in (
        folder / "external.json",
        folder / "display_only.json",
        folder / "labor" / "external.json",
        folder / "activity" / "external.json",
        folder / "activity" / "display_only.json",
    ):
        if not path.exists():
            continue
        for name, s in json.loads(path.read_text())["sources"].items():
            since = s.get("failing_since")
            if since and today - date.fromisoformat(since) >= WEEK:
                out.append(
                    f"{s['publisher']} ({name}) could not be read since {since}. The site shows its last "
                    f"good data, retrieved {s['retrieved']}."
                )
    return out


def main() -> int:
    """Prints whether to update now, or with --after what the owner should know."""
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--everything",
        action="store_true",
        help="the weekday run: download every source, whatever the calendar says",
    )
    parser.add_argument(
        "--after",
        action="store_true",
        help="print what the owner should know, once the last run of the day is over",
    )
    args = parser.parse_args()
    calendar, now = config.load("release_calendar"), datetime.now(EASTERN)
    have, today = published(config.PROCESSED_DIR), now.date()
    try:
        bea = parse_json(http("GET", calendar["sources"]["bea_file"], retries=2), "BEA calendar")
        differences = moved(calendar, bea, today)
    except Exception as exc:  # noqa: BLE001 - down, or in another format: our own dates stand
        print(f"BEA's calendar could not be read: {exc}", file=sys.stderr)
        bea, differences = None, []
    if args.after:
        print(
            "\n".join(
                late(calendar, have, today if now.hour >= 12 else today - timedelta(days=1))
                + differences
                + ending(calendar, today)
                + failing(config.PROCESSED_DIR, today)
            )
        )
        return 0
    todo = list(dict.fromkeys(pending(calendar, have, now) + missing(calendar, have, now)))
    if bea and now.time() >= RELEASED:  # a date BEA added and our file lacks: download, to be safe
        todo += [d for d in differences if f" lists {today};" in d]
    print(f"run={str(args.everything or bool(todo)).lower()}")
    print(f"at={now.isoformat(timespec='seconds')}")
    why = "weekday check of every source" if args.everything else "; ".join(todo) or "nothing new due now"
    print(f"why={why}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
