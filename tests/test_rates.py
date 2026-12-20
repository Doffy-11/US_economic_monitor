import pytest

from pipeline.measures import rates


def test_annualized_compounds():
    assert rates.annualized({"2026-01": 100.0, "2026-02": 101.0}, "2026-02", 1) == pytest.approx((1.01**12 - 1) * 100)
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
