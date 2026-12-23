"""The Labor market monitor: how its numbers are calculated and checked."""

import copy

import pytest

from pipeline import config
from pipeline.export.labor import following
from pipeline.fetch import bls
from pipeline.measures import labor
from pipeline.validate import labor as checks


def run(first, values):
    return {labor.shift(first, i): v for i, v in enumerate(values)}


def test_jobs_are_average_monthly_changes_and_percentages_are_differences():
    level = run("2025-01", [100 + 2 * i for i in range(12)] + [130])
    jobs = labor.changes(level, "jobs")
    assert jobs["d1"]["2026-01"] == 8 and jobs["d3"]["2026-01"] == 4 and jobs["d12"]["2026-01"] == 2.5
    points = labor.changes(level, "percent")
    assert points["d1"]["2026-01"] == 8 and points["d3"]["2026-01"] == 12 and points["d12"]["2026-01"] == 30


def test_a_missing_month_empties_every_change_that_needs_it():
    level = run("2025-01", range(24))
    del level["2025-10"]
    out = labor.changes(level, "percent")
    assert "2025-10" not in out["lv"]
    assert "2025-11" not in out["d1"] and "2026-01" not in out["d3"] and "2026-10" not in out["d12"]
    assert out["d1"]["2025-12"] == 1


def test_hours_are_percent_changes_and_a_quarter_is_at_a_yearly_rate():
    level = {"2025-12": 100.0, "2026-03": 101.0, "2026-12": 103.0}
    out = labor.changes(level, "index", quarterly=True)
    assert out["d1"] == {}
    assert out["d3"]["2026-03"] == pytest.approx(100 * (1.01**4 - 1)) and out["d12"]["2026-12"] == pytest.approx(3)


def test_pay_has_a_six_month_rate_and_two_kinds_of_series():
    level = run("2025-01", [100 * 1.002**i for i in range(24)])
    out = labor.changes(level, "wage")
    assert out["d1"]["2026-12"] == pytest.approx(0.2)
    assert all(out[k]["2026-12"] == pytest.approx(100 * (1.002**12 - 1)) for k in ("d3", "d6", "d12"))
    assert labor.changes(level, "growth")["d6"] == {} and labor.changes(level, "growth")["d12"]["2026-12"] == pytest.approx(level["2026-12"] - level["2025-12"])
    row = {"id": "x", "name": "x", "status": "live", "unit": "wage", "release": "eci", "series_yy": "CIUx"}
    quarters = {m: {"value": v} for m, v in {"2025-09": 100, "2026-06": 104, "2026-09": 110}.items()}
    cfg = {"first_month": "2000-01", "indicators": [row | {"series": "CISx"}, row | {"id": "y"}]}
    found = labor.compute(cfg, {"CIUx": quarters, "CISx": {m: {"value": 200 + i} for i, m in enumerate(quarters)}}, {"series": {}})
    # the change over a year is that of the unadjusted series; without an adjusted one there is no other rate
    assert found["x"]["d12"]["2026-09"] == found["y"]["d12"]["2026-09"] == pytest.approx(10)
    assert found["x"]["d3"]["2026-09"] == pytest.approx(100 * ((202 / 201) ** 4 - 1), abs=1e-4) and found["y"]["d3"] == {}


def test_sahm_rule_with_and_without_a_missing_month():
    rate = run("2024-01", [4.0] * 20 + [4.3] * 10)
    whole = labor.sahm(rate)
    assert whole["2025-08"] == 0 and whole["2025-11"] == pytest.approx(0.3)
    del rate["2025-10"]
    gap = labor.sahm(rate)
    assert not {"2025-10", "2025-11", "2025-12"} & set(gap)
    assert gap["2026-01"] == pytest.approx(0.3)


def test_quarters_and_net_changes_are_read_from_bls():
    data = [{"year": "2026", "period": "Q03", "value": "105.9", "footnotes": [{}], "calculations": {"net_changes": {}, "pct_changes": {}}},
            {"year": "2026", "period": "M11", "value": "10", "footnotes": [{}], "calculations": {"net_changes": {"1": "-6", "12": "760"}, "pct_changes": {}}}]
    out = bls.parse({"status": "REQUEST_SUCCEEDED", "Results": {"series": [{"seriesID": "X", "data": data}]}})["X"]
    assert out["2026-09"]["value"] == 105.9 and out["2026-11"]["net_changes"] == {1: -6.0, 12: 760.0}


def test_industries_that_do_not_add_up_stop_the_export():
    limits = config.load("sources")["checks"]["labor"]
    cfg = config.load("labor")
    data, _ = __import__("pipeline.monitors.labor", fromlist=["load"]).load()
    if not data:
        pytest.skip("no raw files here")
    outside = {"series": {}}
    found = labor.compute(cfg, data, outside)
    assert checks.sums(cfg, data, found, limits)["status"] == "pass"
    broken = copy.deepcopy(data)
    broken["CES3000000001"]["2026-10"]["value"] += 50
    assert checks.sums(cfg, broken, found, limits)["status"] == "fail"
    del broken["LNS14000000"]["2026-05"]
    assert any("2026-05 is missing" in p for p in checks.coverage(cfg, broken)["problems"])


def test_next_release_only_when_the_calendar_has_it():
    from datetime import date
    dates = [{"reference": "2026-11", "date": date(2027, 1, 5)}, {"reference": "2027-10", "date": date(2027, 12, 1)}]
    assert following(dates, "2026-10", date(2026, 12, 23), 1)["date"] == "2027-01-05"
    assert following(dates, "2026-11", date(2027, 1, 6), 1) is None
