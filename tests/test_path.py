import pytest

from pipeline.measures import path
from pipeline.validate.published_changes import shift

LAST = "2026-11"
# a year of 0.3% a month, then the latest month
LEVELS = {shift(LAST, -k): 100 * 1.003 ** (24 - k) for k in range(25)}


def test_scenario_is_arithmetic():
    rates = dict(path.scenario(LEVELS, LAST, 0.003, 14))
    assert rates[shift(LAST, 1)] == pytest.approx((1.003**12 - 1) * 100)
    assert rates[shift(LAST, 14)] == pytest.approx((1.003**12 - 1) * 100)


def test_required_pace_reaches_the_goal_by_the_target():
    for h in (1, 7, 11, 12, 19):
        target = shift(LAST, h)
        pace = path.required(LEVELS, LAST, target, 2)
        assert dict(path.scenario(LEVELS, LAST, pace, h))[target] == pytest.approx(2)
    assert path.required(LEVELS, LAST, shift(LAST, 13), 2) == pytest.approx(1.02 ** (1 / 12) - 1)
    assert path.required(LEVELS, LAST, LAST, 2) is None


def test_a_missing_base_month_is_not_filled():
    holes = {k: v for k, v in LEVELS.items() if k != shift(LAST, -9)}
    assert dict(path.scenario(holes, LAST, 0.002, 12))[shift(LAST, 3)] is None
    assert path.required(holes, LAST, shift(LAST, 3), 2) is None


def test_yearly():
    assert path.yearly(1.02 ** (1 / 12) - 1) == pytest.approx(2)
