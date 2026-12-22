import pytest

from pipeline import config
from pipeline.measures import alternatives as al
from pipeline.measures import pce_breakdown as pb

CATS = config.load("categories")


def test_every_measure_is_defined_once_with_an_explanation():
    groups = CATS["pce_alternatives"]["groups"]
    assert [g["id"] for g in groups] == ["published", "parts", "less", "middle"]
    ids = [r["id"] for g in groups for r in g["rows"]]
    assert len(ids) == len(set(ids)) == 18
    for g in groups:
        for r in g["rows"]:
            assert r["explain"].endswith(".") and len(r["explain"]) < 120
            assert sum(k in r for k in ("line", "base", "trimmed")) == 1


def test_leave_out_takes_lines_out_by_spending_share():
    prices = {1: {"2025-10": 100.0, "2026-10": 104.0}, 2: {"2025-10": 100.0, "2026-10": 110.0}}
    spending = {1: {"2025-10": 1000.0}, 2: {"2025-10": 200.0}}
    # 4% overall; a fifth of spending rose 10%, so the rest rose 2.5%
    assert al.leave_out_change(prices, spending, 1, [2], "2026-10", 12) == pytest.approx((0.04 - 0.2 * 0.10) / 0.8)
    assert al.leave_out_change(prices, spending, 1, [], "2026-10", 12) == pytest.approx(0.04)
    assert al.leave_out_change(prices, {1: {}, 2: {}}, 1, [2], "2026-10", 12) is None


def test_starting_points_for_make_your_own():
    bases = CATS["pce_alternatives"]["custom_bases"]
    assert bases == {"": 1, "73": 372, "371": 373, "73,371": 374}
    names = CATS["pce_breakdown"]["names"]
    assert names[1] == "Personal consumption expenditures" and 73 in names and 371 in names
