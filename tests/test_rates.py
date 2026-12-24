import pytest

from pipeline.measures import rates


def test_annualized_compounds():
    assert rates.annualized({"2026-01": 100.0, "2026-02": 101.0}, "2026-02", 1) == pytest.approx(
        (1.01**12 - 1) * 100
    )
    assert rates.annualized({"2025-02": 100.0, "2026-02": 103.0}, "2026-02", 12) == pytest.approx(3.0)


def test_missing_end_month_gives_no_rate():
    levels = {"2025-09": 100.0, "2025-10": None, "2025-11": 101.0, "2025-12": 102.0}
    assert rates.annualized(levels, "2025-10", 1) is None
    assert rates.annualized(levels, "2025-11", 1) is None
    assert rates.annualized(levels, "2025-12", 3) is not None  # a gap inside the span does not matter


def case(rate, published):
    table = {"cpi_core": {"months": {"2026-01": {12: rate}}}}
    target = {"id": "cpi_core_12m", "months": [{"month": "2026-01", "published": published}]}
    return rates.check(table, {"targets": [target], "tolerance_pp": 0.051})["status"]


def test_check_against_published():
    assert case(2.94, 2.9) == "pass"
    assert case(3.06, 2.9) == "fail"
    assert case(None, 2.9) == "fail"
    assert case(2.94, None) == "fail"
    assert case(None, None) == "fail"  # nothing compared


def test_mm_and_yy_are_plain_changes_3m_and_6m_annualized():
    levels = {"2025-11": 100.0, "2026-08": 102.0, "2026-10": 103.0, "2026-11": 104.03}
    assert rates.change(levels, "2026-11", 1) == pytest.approx(1.0)
    assert rates.change(levels, "2026-11", 12) == pytest.approx(4.03)
    assert rates.change(levels, "2026-11", 3) == pytest.approx(((104.03 / 102.0) ** 4 - 1) * 100)


def test_quarters_need_all_three_months():
    months = [f"{y}-{m:02d}" for y in (2024, 2025, 2026) for m in range(1, 13)]
    levels = {m: 100 * 1.003**i for i, m in enumerate(months)}
    levels["2025-10"] = None  # never published
    q = rates.quarters(levels, levels)
    assert q["2025Q4"] == {"qq": None, "yy": None}  # incomplete: kept as a gap, with no rates
    assert q["2026Q1"]["qq"] is None  # no previous quarter to compare
    assert q["2026Q2"]["qq"] == pytest.approx((1.003**12 - 1) * 100)
    assert q["2025Q3"]["yy"] == pytest.approx((1.003**12 - 1) * 100)
    assert min(q) == "2025Q1"  # the first year has no y/y
    assert rates.previous_quarter("2026Q1") == "2025Q4" and rates.previous_quarter("2026Q3", 4) == "2025Q3"


def test_check_compares_mm_without_converting():
    table = {"cpi_core": {"months": {"2026-01": {1: 0.24}}}}
    target = {"id": "cpi_core_1m", "months": [{"month": "2026-01", "published": 0.2}]}
    assert rates.check(table, {"targets": [target], "tolerance_pp": 0.051})["status"] == "pass"
