"""When the update runs, on fixed days: the calendar, not today's date, decides."""

import json
from datetime import date, datetime

import pytest

from pipeline import changed, config, due
from pipeline.export import calendar
from pipeline.fetch.common import EASTERN

CALENDAR = config.load("release_calendar")
HAVE = {
    "cpi": "2026-11",
    "ppi": "2026-11",
    "imports": "2026-11",
    "gdp": "2026-09",
    "pce": "2026-11",
    "retail": "2099-12",
}  # retail sales have their own test
LABOR = {
    "jobs": "2026-11",
    "jolts": "2026-10",
    "productivity": "2026-09",
    "eci": "2026-09",
    "weekly": "2026-09",
    "real_earnings": "2026-11",
}
HAVE |= dict.fromkeys(
    ("construction", "home_sales", "durable", "factory", "ip", "hpi"), "2099-12"
)  # so do these
HAVE |= dict.fromkeys(LABOR, "2099-12")  # the labor market has its own test


def at(text):
    return datetime.fromisoformat(text).replace(tzinfo=EASTERN)


@pytest.mark.parametrize(
    "day, name, month",
    [
        ("2027-01-13", "CPI", "2026-12"),
        ("2027-01-14", "PPI", "2026-12"),
        ("2027-01-15", "Import prices", "2026-12"),
        ("2027-07-14", "CPI", "2027-06"),
    ],
)
def test_a_release_day_runs_from_830_until_the_month_is_in(day, name, month):
    assert due.pending(CALENDAR, HAVE, at(f"{day}T08:29")) == []
    assert due.pending(CALENDAR, HAVE, at(f"{day}T08:47")) == [f"{name} for {month}"]  # winter and summer
    key = next(k for k, v in due.NAMES.items() if v == name)
    assert due.pending(CALENDAR, HAVE | {key: month}, at(f"{day}T10:07")) == []


def test_gdp_estimates_and_quiet_days():
    assert due.pending(CALENDAR, HAVE, at("2027-01-28T09:00")) == ["GDP for 2026-12", "PCE for 2026-12"]
    done = HAVE | {"gdp": "2026-12", "pce": "2027-01"}
    assert due.pending(CALENDAR, done, at("2027-02-25T09:00")) == ["GDP for 2026-12"]  # the second estimate
    assert due.pending(CALENDAR, HAVE, at("2027-01-12T09:00")) == []


def test_retail_sales():
    have = HAVE | {"retail": "2026-11"}
    assert due.pending(CALENDAR, have, at("2027-01-15T08:29")) == []
    assert "Retail sales for 2026-12" in due.pending(CALENDAR, have, at("2027-01-15T08:47"))


def test_housing_and_industry_come_out_at_their_own_hours():
    have = (
        HAVE
        | dict.fromkeys(("construction", "home_sales", "durable", "ip"), "2026-11")
        | {"factory": "2026-10", "hpi": "2026-09"}
    )
    assert due.pending(CALENDAR, have, at("2026-12-29T08:59")) == []
    assert due.pending(CALENDAR, have, at("2026-12-29T09:07")) == ["House prices for 2026-10"]
    have["hpi"] = "2026-11"
    assert due.pending(CALENDAR, have, at("2027-01-07T09:59")) == []
    assert due.pending(CALENDAR, have, at("2027-01-07T10:07")) == ["Factory orders for 2026-11"]
    have["factory"] = "2026-12"
    assert "Industrial production for 2026-12" not in due.pending(CALENDAR, have, at("2027-01-15T09:14"))
    assert "Industrial production for 2026-12" in due.pending(CALENDAR, have, at("2027-01-15T09:20"))
    assert "Housing starts and permits for 2026-12" in due.pending(CALENDAR, have, at("2027-01-20T08:47"))
    have |= {"construction": "2026-12", "ip": "2026-12"}
    assert "Durable goods orders for 2026-12" in due.pending(CALENDAR, have, at("2027-01-27T08:47"))
    assert "New home sales for 2026-12" not in due.pending(CALENDAR, have, at("2027-01-27T09:59"))
    assert "New home sales for 2026-12" in due.pending(CALENDAR, have, at("2027-01-27T10:07"))


def test_labor_market_releases():
    have = HAVE | LABOR
    assert due.pending(CALENDAR, have, at("2027-01-05T09:00")) == []  # job openings come out at 10:00
    assert due.pending(CALENDAR, have, at("2027-01-05T10:07")) == ["Job openings for 2026-11"]
    assert due.pending(CALENDAR, have, at("2027-01-08T08:29")) == []
    assert due.pending(CALENDAR, have, at("2027-01-08T08:47")) == ["Jobs report for 2026-12"]
    assert due.pending(CALENDAR, have | {"jobs": "2026-12"}, at("2027-01-08T10:07")) == []
    assert due.pending(CALENDAR, have, at("2027-01-13T08:47")) == [
        "CPI for 2026-12",
        "Real earnings for 2026-12",
    ]  # the same day
    assert due.pending(CALENDAR, have, at("2027-01-20T09:00")) == []  # weekly earnings come out at 10:00
    assert due.pending(CALENDAR, have, at("2027-01-20T10:07")) == ["Usual weekly earnings for 2026-12"]
    assert due.pending(CALENDAR, have, at("2027-01-29T08:47")) == ["Employment cost index for 2026-12"]
    assert [r["date"] for r in CALENDAR["real_earnings"]] == [r["date"] for r in CALENDAR["cpi"]]
    assert set(due.published(config.PROCESSED_DIR)) >= set(LABOR)


def test_a_late_release_is_named():
    assert due.late(CALENDAR, HAVE, date(2027, 1, 12)) == []
    assert due.late(CALENDAR, HAVE, date(2027, 1, 13)) == [
        "CPI for 2026-12, due 2027-01-13, is not in the data yet."
    ]


def test_a_date_bea_moves_is_named():
    dates = {
        t: {"release_dates": [f"{r['date']}T13:30:00+00:00" for r in CALENDAR[n]]}
        for n, t in due.BEA_NAMES.items()
    }
    assert due.moved(CALENDAR, dates, date(2027, 1, 5)) == []
    pce = dates["Personal Income and Outlays"]["release_dates"]
    pce[pce.index("2027-01-28T13:30:00+00:00")] = "2027-01-29T13:30:00+00:00"
    found = due.moved(CALENDAR, dates, date(2027, 1, 5))
    assert len(found) == 2 and "no longer lists 2027-01-28" in found[0] and "lists 2027-01-29" in found[1]


def test_the_calendar_says_when_it_ends():
    assert due.ending(CALENDAR, date(2027, 6, 1)) == []
    assert any(line.startswith("CPI") for line in due.ending(CALENDAR, date(2027, 12, 1)))


def test_a_source_is_named_after_a_week(tmp_path):
    entry = {"publisher": "Bank", "failing_since": "2027-01-04", "retrieved": "2027-01-03"}
    (tmp_path / "external.json").write_text(json.dumps({"sources": {"x": entry, "ok": {"publisher": "B"}}}))
    (tmp_path / "display_only.json").write_text(json.dumps({"sources": {}}))
    assert due.failing(tmp_path, date(2027, 1, 10)) == []
    assert "Bank (x) could not be read since 2027-01-04" in due.failing(tmp_path, date(2027, 1, 11))[0]


def test_a_source_going_down_is_saved_but_does_not_publish():
    f = "data/processed/external.json"

    def text(status, since, value):
        return json.dumps(
            {
                "sources": {
                    "x": {"status": status, "failing_since": since, "retrieved": "a", "problem": since}
                },
                "series": {"x": value},
            }
        )

    ok, down, new = text("ok", None, 1), text("stale", "2027-01-04", 1), text("ok", None, 2)
    assert changed.comparable(f, ok) != changed.comparable(f, down)
    assert (
        changed.comparable(f, ok, True)
        == changed.comparable(f, down, True)
        != changed.comparable(f, new, True)
    )


def test_fomc_meetings_never_start_an_update_or_a_warning():
    everything_in = dict.fromkeys(due.NAMES, "2099-12")
    quiet = {k: ([] if k in due.NAMES else v) for k, v in CALENDAR.items()}  # the meetings alone
    for m in CALENDAR["fomc"]:
        for day in (m["start"], m["date"]):
            assert (
                due.pending(quiet, everything_in, at(f"{day}T15:00")) == [] and due.on_day(quiet, day) == []
            )
            assert due.late(quiet, everything_in, day) == []
    assert "fomc" not in due.NAMES


def test_the_site_gets_every_date_and_the_meetings_of_the_year():
    out = calendar.build(CALENDAR)
    assert list(out["releases"]) == list(due.NAMES)
    for name, r in out["releases"].items():
        assert len(r["dates"]) == len(CALENDAR[name]) and r["page"].startswith("https://") and r["name"]
    assert (
        out["releases"]["cpi"]["time"],
        out["releases"]["ip"]["time"],
        out["releases"]["jolts"]["time"],
    ) == ("08:30", "09:15", "10:00")
    meetings = [m for m in CALENDAR["fomc"] if m["date"].year == CALENDAR["year"]]
    assert len(meetings) == 8 and all(
        (m["date"] - m["start"]).days == 1 and m["date"].weekday() == 2 for m in meetings
    )
    assert [m["date"].month for m in meetings if m.get("projections")] == [3, 6, 9, 11]


def test_the_committed_calendar_is_that_of_the_configuration():
    file = json.loads((config.PROCESSED_DIR / "calendar.json").read_text())
    assert {k: v for k, v in file.items() if k != "retrieved"} == calendar.build(CALENDAR), (
        "run python -m pipeline.export.calendar"
    )
