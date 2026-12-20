from datetime import date

import pytest

from pipeline.export.processed import release_dates
from pipeline.measures import breadth

LIMITS = [0, 2, 4, 6]


def case(rates, weights=None):
    """rates: {item: (12-month, 3-month)}; W is the index."""
    weights = weights or {k: 25 for k in rates} | {"W": 100}
    rates = {"W": (3, 3), **rates}
    items = [{"name": k} for k in rates if k != "W"]
    return breadth.split(lambda i, m: weights[i["name"]], lambda i, m, h: rates[i["name"]][0 if h == 12 else 1],
                         items, {"name": "W"}, "2026-11", LIMITS)


def test_buckets_include_their_lower_limit():
    s = case({"A": (-0.01, 1), "B": (0, 1), "C": (2, 1), "D": (6, 7)})
    assert s["buckets"] == [25, 25, 25, 0, 25]
    assert s["above"] == 75 and s["coverage"] == 100


def test_missing_rate_is_left_out_and_shares_still_add_up():
    s = case({"A": (1, 2), "B": (3, 2), "C": (None, 2), "D": (5, None)})
    assert sum(s["buckets"]) == pytest.approx(100) and s["coverage"] == 75
    assert s["missing_share"] == 25
    assert [i["name"] for i in s["missing"]] == ["C"] and [i["name"] for i in s["unpaired"]] == ["D"]
    assert s["above"] == 50  # of A and B only


def test_no_split_without_an_index_rate():
    assert case({"W": (None, 3), "A": (1, 2)}, {"A": 100, "W": 100}) is None
    assert case({"W": (3, None), "A": (1, 2)}, {"A": 100, "W": 100})["above"] is None


def sources(gaps=None, items=()):
    return {"checks": {"breadth": {"coverage_percent": {"cpi": [70, 101]}, "sum_tolerance": 1e-6}},
            "known_gaps": {"cpi": gaps or {}}, "known_item_gaps": [{"series": list(items), "months": ["2025-11"]}]}


def test_check_requires_gaps_to_be_documented():
    good = case({"A": (1, 2), "B": (3, 2), "C": (4, 2), "D": (5, 2)})
    months = {"2026-09": good, "2026-10": None, "2026-11": good}
    result = {"cpi_core": {"family": "cpi", "months": months}}
    assert breadth.check(result, sources())["status"] == "fail"
    assert breadth.check(result, sources({"2025-10": "never published"}))["status"] == "pass"
    hole = {**good, "missing": [{"name": "C", "nsa": "S"}]}
    result["cpi_core"]["months"] = {"2026-11": hole}
    assert breadth.check(result, sources())["status"] == "fail"
    assert breadth.check(result, sources(items=["S"]))["status"] == "pass"


def test_release_dates():
    calendar = {"cpi": [{"reference": "2026-11", "date": date(2026, 12, 10)}],
                "pce": [{"reference": "2026-10", "date": date(2026, 11, 25)}]}
    assert release_dates({"cpi": "2026-11", "pce": "2026-10"}, calendar)["latest"] == "2026-12-10"
    assert release_dates({"cpi": "2026-12", "pce": "2026-10"}, calendar) == {"cpi": None, "pce": "2026-11-25", "latest": None}
