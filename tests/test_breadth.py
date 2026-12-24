from datetime import date

import pytest

from pipeline.export.processed import release_dates
from pipeline.measures import breadth

LIMITS = [3, 5, 7]


def case(rates, weights=None, total=100):
    """rates: {item: (12-month, 3-month)}."""
    weights = weights or {k: 25 for k in rates}
    items = [{"name": k} for k in rates]
    return breadth.split(
        lambda i, m: weights[i["name"]],
        lambda i, m, h: rates[i["name"]][0 if h == 12 else 1],
        items,
        total,
        "2026-11",
        LIMITS,
    )


def test_shares_above_each_threshold():
    s = case({"A": (2.9, 1), "B": (3, 1), "C": (5.5, 1), "D": (8, 9)})
    assert s["shares"] == [75, 50, 25]  # at or above: 3.0 counts for 3
    assert s["above"] == 25 and s["coverage"] == 100 and s["count_above"] == 25


def test_weighted_and_counted_shares_differ():
    s = case({"A": (1, 2), "B": (3, 2), "C": (4, 2), "D": (5, 2)}, {"A": 70, "B": 10, "C": 10, "D": 10})
    assert s["above"] == 70 and s["count_above"] == 25


def test_missing_rate_is_left_out_and_shares_still_add_up():
    s = case({"A": (1, 2), "B": (3, 2), "C": (None, 2), "D": (5, None)})
    assert (
        s["shares"] == pytest.approx([200 / 3, 100 / 3, 0]) and s["coverage"] == 75
    )  # B (3) and D (5) at or above
    assert [i["name"] for i in s["missing"]] == ["C"] and [i["name"] for i in s["unpaired"]] == ["D"]
    assert s["above"] == 50 and s["paired"] == 2 and s["categories"] == 4


def test_no_split_without_a_total():
    assert case({"A": (1, 2)}, total=None) is None


def sources(gaps=None, items=()):
    return {
        "checks": {"breadth": {"fine_coverage_percent": {"cpi": [70, 101]}}},
        "known_gaps": {"cpi": gaps or {}},
        "known_item_gaps": [{"series": list(items), "months": ["2026-11"]}],
    }


def test_check_requires_index_gaps_to_be_documented():
    good = case({"A": (1, 2), "B": (3, 2), "C": (4, 2), "D": (5, 2)})
    result = {"cpi_core": {"family": "cpi", "months": {"2026-09": good, "2026-10": None, "2026-11": good}}}
    assert breadth.check(result, sources())["status"] == "fail"
    assert breadth.check(result, sources({"2025-10": "never published"}))["status"] == "pass"
    thin = case({"A": (1, 2), "B": (None, 2), "C": (None, 2), "D": (None, 2)})
    result["cpi_core"]["months"] = {"2026-11": thin}
    assert breadth.check(result, sources())["status"] == "fail"  # 25% covered
    thin["missing"] = [{**i, "nsa": f"S{n}"} for n, i in enumerate(thin["missing"])]
    assert breadth.check(result, sources(items=["S0", "S1", "S2"]))["status"] == "pass"
    assert breadth.check(result, sources(items=["S0"]))["status"] == "fail"


def test_release_dates():
    calendar = {
        "cpi": [{"reference": "2026-11", "date": date(2026, 12, 10)}],
        "pce": [{"reference": "2026-10", "date": date(2026, 11, 25)}],
    }
    assert release_dates({"cpi": "2026-11", "pce": "2026-10"}, calendar)["latest"] == "2026-12-10"
    assert release_dates({"cpi": "2026-12", "pce": "2026-10"}, calendar) == {
        "cpi": None,
        "pce": "2026-11-25",
        "latest": None,
    }


def test_a_parent_stands_in_for_its_children_only_when_one_is_missing():
    rates = {"A1": (1, 2), "A2": (None, 2), "B": (3, 2), "P": (2, 3)}
    weights = {"A1": 20, "A2": 20, "B": 60, "P": 40}
    items = [
        {"name": "A1", "parent": "P", "tag": "t"},
        {"name": "A2", "parent": "P", "tag": "t"},
        {"name": "B", "tag": "t"},
    ]
    go = lambda r: breadth.split(
        lambda i, m: weights[i["name"]],
        lambda i, m, h: r[i["name"]][0 if h == 12 else 1],
        items,
        100,
        "2026-11",
        LIMITS,
        {"P": {"name": "P"}},
    )
    s = go(rates)
    assert [i["name"] for i in s["parents"]] == ["P"] and s["missing"] == [] and s["coverage"] == 100
    assert s["shares"] == [60, 0, 0] and s["categories"] == 2  # B, at exactly 3, counts as at or above 3
    s = go({**rates, "A2": (1.5, 2)})
    assert s["parents"] == [] and s["categories"] == 3
    s = go({**rates, "P": (None, 3)})
    assert s["parents"] == [] and [i["name"] for i in s["missing"]] == ["A2"]


def test_listed_count_is_kept_when_a_parent_stands_in():
    rates = {"A1": (1, 2), "A2": (None, 2), "B": (3, 2), "P": (2, 3)}
    items = [
        {"name": "A1", "parent": "P", "tag": "t"},
        {"name": "A2", "parent": "P", "tag": "t"},
        {"name": "B", "tag": "t"},
    ]
    s = breadth.split(
        lambda i, m: 10,
        lambda i, m, h: rates[i["name"]][0 if h == 12 else 1],
        items,
        30,
        "2026-11",
        LIMITS,
        {"P": {"name": "P"}},
    )
    assert s["listed"] == 3 and s["categories"] == 2


def test_check_requires_shares_to_fall_as_the_threshold_rises():
    good = case({"A": (1, 2), "B": (3.5, 2), "C": (5.5, 2), "D": (8, 2)})
    result = {"cpi_core": {"family": "cpi", "months": {"2026-11": good}}}
    assert breadth.check(result, sources())["status"] == "pass"
    good["shares"] = [40, 60, 10]
    assert breadth.check(result, sources())["status"] == "fail"
    good["shares"] = [101, 60, 10]
    assert breadth.check(result, sources())["status"] == "fail"


def test_move_notes_name_the_category_that_crossed():
    def month(rows):
        s = case(rows, {k: 25 for k in rows})
        return s

    a = month({"Rent": (4.9, 1), "B": (1, 1), "C": (1, 1), "D": (1, 1)})
    b = month({"Rent": (5.1, 1), "B": (1, 1), "C": (1, 1), "D": (1, 1)})
    c = month({"Rent": (5.2, 1), "B": (5.5, 1), "C": (5.5, 1), "D": (1, 1)})
    notes = breadth.moves({"2026-01": a, "2026-02": b, "2026-03": None, "2026-04": c}, LIMITS, 10)
    assert notes[0] == ["2026-02", "2026-01", 5, 25.0, "Rent"]
    # two categories crossed together, neither alone half the move: no single name
    assert ["2026-04", "2026-02", 5, 50.0, None] in notes
    assert all(abs(n[3]) > 10 for n in notes)


def test_custom_thresholds_are_checked_in_order_with_the_fixed_ones():
    good = case({"A": (1, 2), "B": (3.5, 2), "C": (5.5, 2), "D": (8, 2)})
    good["fixed"], good["custom"] = LIMITS, {2.0: 75.0, 6.0: 25.0}
    result = {"cpi_core": {"family": "cpi", "months": {"2026-11": good}}}
    assert breadth.check(result, sources())["status"] == "pass"
    good["custom"][6.0] = 60.0  # above the share for 5%
    assert breadth.check(result, sources())["status"] == "fail"


def test_counted_shares_and_contributions():
    # weights 10, 20, 30, 40; y/y 1, 3.5, 5.5, 8; thresholds 3, 5, 7
    w = {"A": 10, "B": 20, "C": 30, "D": 40}
    s = case({"A": (1, 2), "B": (3.5, 2), "C": (5.5, 2), "D": (8, 2)}, w)
    assert s["counts"] == [75, 50, 25]
    expected = [
        (w["B"] * 3.5 + w["C"] * 5.5 + w["D"] * 8) / 100,
        (w["C"] * 5.5 + w["D"] * 8) / 100,
        w["D"] * 8 / 100,
    ]
    assert s["contrib"] == pytest.approx(expected)
    assert "contrib_count" not in s
    result = {"cpi_core": {"family": "cpi", "months": {"2026-11": s}}}
    assert breadth.check(result, sources())["status"] == "pass"
    s["contrib"] = [1.0, 2.0, 0.5]
    assert breadth.check(result, sources())["status"] == "fail"


def test_next_releases_are_the_first_months_after_the_data_shown():
    from pipeline.export.processed import next_releases

    calendar = {
        "cpi": [
            {"reference": "2026-12", "date": date(2027, 1, 13)},
            {"reference": "2026-11", "date": date(2026, 12, 10)},
        ],
        "pce": [{"reference": "2026-10", "date": date(2026, 11, 25)}],
    }
    assert next_releases({"cpi": "2026-11", "pce": "2026-10"}, calendar) == {
        "cpi": {"reference": "2026-12", "date": "2027-01-13"},
        "pce": None,
    }


def test_bands_at_or_above_and_below_zero():
    w = {"A": 10, "B": 20, "C": 30, "D": 40}
    rates = {"A": (-1, 2), "B": (3, 2), "C": (4, 2), "D": (2.9, 2)}
    s = breadth.split(
        lambda i, m: w[i["name"]],
        lambda i, m, h: rates[i["name"]][0 if h == 12 else 1],
        [{"name": k} for k in rates],
        100,
        "2026-11",
        LIMITS,
        None,
        {"at_or_above": [3, 4], "below": [0]},
    )
    # 3.0 counts as at or above 3, on Compare inflation measures and Inflation breadth alike
    assert s["bands"]["ge3"] == {"spending": 50, "count": 50}
    assert s["bands"]["ge4"] == {"spending": 30, "count": 25}
    assert s["bands"]["lt0"] == {"spending": 10, "count": 25}
    assert s["shares"][0] == 50  # at or above 3: B and C, the same rule as the bands
    assert s["shares"][0] == s["bands"]["ge3"]["spending"]
