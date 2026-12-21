import pytest

from pipeline.measures import path
from pipeline.validate.published_changes import shift

LAST = "2026-11"
MONTHS = [shift(LAST, -k) for k in range(36, -1, -1)]
# a steady 0.3% a month, with a seasonal pattern in the unadjusted index
ADJ = {m: 100 * 1.003 ** i for i, m in enumerate(MONTHS)}
SEASON = {m: 1 + 0.004 * ((int(m[5:]) % 4) - 1.5) for m in MONTHS}
PLAIN = {m: ADJ[m] * SEASON[m] for m in MONTHS}


def published(month):
    return (PLAIN[month] / PLAIN[shift(month, -12)] - 1) * 100


def test_scenario_continues_from_the_published_rate():
    rates = dict(path.scenario(ADJ, PLAIN, LAST, 0.003, 14))
    # same pace as history and the same seasonal factors: the rate does not move
    assert rates[shift(LAST, 1)] == pytest.approx(published(LAST))
    assert rates[shift(LAST, 14)] == pytest.approx((1.003**12 - 1) * 100)


def test_required_pace_reaches_the_goal_and_can_be_negative():
    for h in (1, 3, 6, 9, 11, 12, 19):
        target = shift(LAST, h)
        pace = path.required(ADJ, PLAIN, LAST, target, 2)
        assert dict(path.scenario(ADJ, PLAIN, LAST, pace, h))[target] == pytest.approx(2)
    assert path.required(ADJ, PLAIN, LAST, shift(LAST, 13), 2) == pytest.approx(1.02 ** (1 / 12) - 1)
    assert path.required(ADJ, PLAIN, LAST, LAST, 2) is None
    assert path.required(ADJ, PLAIN, LAST, shift(LAST, 1), 0) < 0  # prices would have to fall


def test_a_missing_month_is_not_filled():
    holes = {k: v for k, v in PLAIN.items() if k not in (shift(LAST, -9), shift(LAST, -21))}
    assert dict(path.scenario(ADJ, holes, LAST, 0.002, 12))[shift(LAST, 3)] is None
    assert path.required(ADJ, holes, LAST, shift(LAST, 3), 2) is None


def test_factor_falls_back_a_year():
    holes = {k: v for k, v in PLAIN.items() if k != shift(LAST, -9)}
    assert path.factor(ADJ, holes, shift(LAST, 3)) == pytest.approx(SEASON[shift(LAST, -21)])


def test_yearly():
    assert path.yearly(1.02 ** (1 / 12) - 1) == pytest.approx(2)
