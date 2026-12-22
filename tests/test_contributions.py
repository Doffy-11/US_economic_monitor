import pytest

from pipeline import config
from pipeline.measures import contributions as c
from pipeline.measures import rates
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

MONTHS = [shift("2025-06", k) for k in range(14)]


def cpi_rows(pace, weight, seasonal=1.0):
    sa = {m: {"value": 100 * (1 + pace / 100) ** i, "aspects": {}} for i, m in enumerate(MONTHS)}
    nsa = {m: {"value": r["value"] / seasonal, "aspects": {"RI": str(weight)}} for m, r in sa.items()}
    return sa, nsa


def cpi_index(**series):
    rows, ids = {}, {}
    for name, args in series.items():
        rows[f"{name}s"], rows[f"{name}n"] = cpi_rows(*args)
        ids[name] = {"name": name, "sa": f"{name}s", "nsa": f"{name}n"}
    return RawData(bls=rows), ids


def test_cpi_contribution_uses_seasonally_adjusted_weights():
    data, ids = cpi_index(T=(0.3, 100), A=(1.0, 10, 1.2))
    source = c.Cpi(data, {"weights": {"aspect": "RI"}})
    assert c.contribution(source, ids["A"], ids["T"], MONTHS[-1]) == pytest.approx(0.10 * 1.2 * 1.0)
    assert c.contribution(source, {**ids["A"], "sa": None}, ids["T"], MONTHS[-1]) == pytest.approx(0.10)


def test_pce_contributions_of_parts_add_up_to_the_index():
    prices = {"A": {"2026-01": 1.0, "2026-02": 1.01}, "B": {"2026-01": 1.0, "2026-02": 0.998}}
    quantity = {"A": (50, 45), "B": (70, 75)}
    spending = {k: {"2026-01": q[0] * prices[k]["2026-01"], "2026-02": q[1] * prices[k]["2026-02"]} for k, q in quantity.items()}
    laspeyres = (50 * 1.01 + 70 * 0.998) / 120
    paasche = (45 * 1.01 + 75 * 0.998) / 120
    prices["T"] = {"2026-01": 1.0, "2026-02": (laspeyres * paasche) ** 0.5}
    spending["T"] = {m: spending["A"][m] + spending["B"][m] for m in ("2026-01", "2026-02")}
    data = RawData(bea={"U20404": prices, "S": spending})
    source = c.Pce(data, {"weights": {"table": "S"}})
    items = {k: {"price": k, "spending": k} for k in "ABT"}
    total = c.contribution(source, items["T"], items["T"], "2026-02")
    parts = sum(c.contribution(source, items[k], items["T"], "2026-02") for k in "AB")
    assert parts == pytest.approx(total, abs=0.0001)
    minus = c.contribution(source, {**items["A"], "sign": -1}, items["T"], "2026-02")
    assert minus == pytest.approx(-c.contribution(source, items["A"], items["T"], "2026-02"))


def test_describe_leaves_out_unpublished_months():
    history = {m: float(i) for i, m in enumerate(MONTHS)}
    stats = c.describe(history, MONTHS[-1])
    assert stats["now"] == 13 and stats["usual"] == 6.5 and stats["months"] == 12
    assert (stats["low"], stats["high"], stats["gap"]) == (1, 12, 6.5)
    del history[MONTHS[-2]]
    assert c.describe(history, MONTHS[-1])["months"] == 11
    assert c.describe(history, "2030-01") is None
    assert c.describe({"2026-01": 1.0}, "2026-01") is None


def test_gaps_add_up_even_when_one_item_has_a_hole():
    total = {m: 0.3 + i / 100 for i, m in enumerate(MONTHS)}
    a = {m: 0.1 + i / 50 for i, m in enumerate(MONTHS) if i != 5}
    result = {"total": total, "groups": {"g": total}, "components": [({"name": "A", "short": "a"}, "g", a)],
              "other": {m: v - a.get(m, 0) for m, v in total.items()}}
    s = c.summary(result, {"groups": {"g": {"name": "G", "tag": "g"}}}, 0.02)
    for field in ("now", "usual", "gap"):
        assert s["components"][0][field] + s["other"][field] == pytest.approx(s["total"][field])
    assert s["components"][0]["months"] == 11 and s["total"]["months"] == 12


def test_summary_of_an_earlier_month_for_the_month_setting():
    total = {m: 0.3 + i / 100 for i, m in enumerate(MONTHS)}
    result = {"total": total, "groups": {"g": total}, "components": [({"name": "A"}, "g", total)], "other": {m: 0.0 for m in MONTHS}}
    index = {"groups": {"g": {"name": "G", "tag": "g"}}}
    earlier = c.summary(result, index, 0.02, MONTHS[-2])
    assert earlier["as_of"] == MONTHS[-2] and earlier["total"]["now"] == pytest.approx(total[MONTHS[-2]])
    assert c.summary(result, index, 0.02)["as_of"] == MONTHS[-1]
    assert c.summary(result, index, 0.02, "2030-01") is None  # a month with nothing to describe


def test_every_component_has_a_distinct_label():
    categories = config.load("categories")
    for index in (categories["cpi"], categories["pce"]):
        labels = [i.get("short", i["name"]) for g in index["groups"].values() for i in g["components"]]
        assert len(labels) == len(set(labels))
        assert max(map(len, labels)) <= 40


def test_reference_average_is_a_compound_rate():
    assert rates.average({"2014-12": 100.0, "2019-12": 110.0}, [2015, 2019]) == pytest.approx((1.1**0.2 - 1) * 100)


def test_marker_needs_both_the_range_and_the_threshold():
    stats = {"now": 0.05, "low": 0.0, "high": 0.04, "gap": 0.03}
    assert c.marked(stats, 0.02)
    assert not c.marked(stats, 0.03)  # must exceed it
    assert not c.marked({**stats, "high": 0.06}, 0.02)
    assert c.marked({"now": -0.05, "low": -0.01, "high": 0.04, "gap": -0.06}, 0.02)
