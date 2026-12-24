"""What moved in consumer spending, the headline split, and the Board's diffusion indexes."""

import csv
import json

import pytest

from pipeline import config
from pipeline.fetch.external import frb_g17_diffusion
from pipeline.measures import spending

ACTIVITY = config.PROCESSED_DIR / "activity"


def table(rows: dict) -> dict:
    return {
        "data": {code: values for code, _, values in rows.values()},
        "lines": {n: (code, name) for n, (code, name, _) in rows.items()},
    }


def two_goods(net: bool = False):
    """Two months of two categories, with the total's price and quantity as BEA chains them (Fisher)."""
    p = {"A": (1.0, 1.10), "B": (1.0, 0.97)}
    q = {"A": (50.0, 44.0), "B": (7.0, 7.8) if net else (70.0, 78.0)}
    sign = {"A": 1, "B": -1 if net else 1}
    cost = lambda i, j: sum(sign[k] * p[k][i] * q[k][j] for k in p)
    price = ((cost(1, 0) / cost(0, 0)) * (cost(1, 1) / cost(0, 1))) ** 0.5
    quantity = ((cost(0, 1) / cost(0, 0)) * (cost(1, 1) / cost(1, 0))) ** 0.5
    months = ("2026-01", "2026-02")
    at = lambda values: dict(zip(months, values, strict=True))
    names = {1: "T", 2: "A", 3: "B"}
    tables = {
        "U20403": table(
            {
                n: (f"{k}RA", k, at((100, 100 * quantity) if k == "T" else [100 * v / q[k][0] for v in q[k]]))
                for n, k in names.items()
            }
        ),
        "U20404": table({n: (f"{k}RG", k, at((1, price) if k == "T" else p[k])) for n, k in names.items()}),
        "U20405": table(
            {
                n: (f"{k}RC", k, at([cost(i, i) if k == "T" else p[k][i] * q[k][i] for i in (0, 1)]))
                for n, k in names.items()
            }
        ),
    }
    for t in ("T20803", "T20804"):
        tables[t] = table({28: ("X", "PCE services excluding energy and housing", at((100, 101)))})
    item = lambda k: {"name": k, "price": f"{k}RG", "spending": f"{k}RC"}
    groups = {
        g: {"name": g, "tag": g, "aggregate": {"plus": ["all_items"]}, "components": []}
        for g in spending.GROUPS
    }
    groups["food"]["components"] = [item("A"), {**item("B"), "sign": sign["B"]}]
    return (
        {"first_month": "2026-01", "spending": {"services_line": 28}},
        {"aggregates": {"all_items": item("T")}, "groups": groups},
        tables,
        100 * (quantity - 1),
    )


@pytest.mark.parametrize("net", [False, True])
def test_contributions_reproduce_a_chained_total_exactly(net):
    cfg, index, tables, growth = two_goods(net)
    found = spending.compute(cfg, index, tables)
    parts = [history["2026-02"] for _, _, history in found["components"]]
    assert sum(parts) == pytest.approx(growth, abs=1e-9) == found["total"]["2026-02"]
    assert parts[0] < 0 and (parts[1] < 0) == net  # more of a category that is subtracted lowers the total
    assert found["own"]["A"]["real"]["2026-02"] == pytest.approx(-12) and found["own"]["A"]["price"][
        "2026-02"
    ] == pytest.approx(10)


def test_a_gap_over_the_limit_is_a_problem():
    cfg, index, tables, _ = two_goods()
    tables["U20403"]["data"]["TRA"]["2026-02"] += 0.1
    tables["T20801"] = table({1: ("P", "T", {"2026-02": 0.0})})
    found = spending.compute(cfg, index, tables)
    limits = {
        "sum": 0.035,
        "groups": 9,
        "published_change": 9,
        "published_contribution": 9,
        "window_months": 1,
    }
    problems, _, gaps = spending.check(cfg, index, {**tables, "T20802": table({})}, found, limits)
    assert (
        len(problems) == 1 and "miss the m/m" in problems[0] and gaps["sum"] == pytest.approx(0.1, abs=1e-6)
    )


def test_a_category_that_moved_line_or_lacks_a_month_is_found():
    cfg, index, tables, _ = two_goods()
    assert spending.coverage(cfg, index, tables) == []
    del tables["U20403"]["data"]["ARA"]["2026-02"]
    assert any("ARG has no quantity in 2026-02" in p for p in spending.coverage(cfg, index, tables))
    tables["U20405"]["lines"][2] = ("ARC", "Something else")
    assert any("line 2 is" in p for p in spending.coverage(cfg, index, tables))


def test_the_exported_month_adds_up_and_has_the_categories_of_prices():
    file = json.loads((ACTIVITY / "spending_moved.json").read_text())
    limit = config.load("sources")["checks"]["activity"]["spending"]["sum"]
    index = config.load("categories")["pce"]
    names = [c["name"] for g in spending.GROUPS for c in index["groups"][g]["components"]]
    assert [i["full_name"] for i in file["items"] if i["kind"] == "component"] == names
    for m, x in file["months"].items():
        assert sum(c[1] for c in x["components"]) + x["other"][0] == pytest.approx(x["total"][0], abs=1e-6), m
        assert abs(x["other"][0]) <= limit
        assert x["total"][0] == x["total"][7]  # the total's contribution is its own m/m


def test_the_headline_split_adds_up_and_shares_its_parts_with_no_own_rate():
    file, limits = (
        json.loads((config.PROCESSED_DIR / "core_parts.json").read_text()),
        config.load("sources")["checks"]["headline_parts"],
    )
    published = {
        (s["id"], m[0]): {"3m": m[2], "yy": m[4]}
        for s in json.loads((config.PROCESSED_DIR / "rates.json").read_text())["series"]
        for m in s["months"]
    }
    for family, keys in file["headline"].items():
        for key, rows in keys.items():
            for m, whole, *parts, gap in rows:
                if None in parts:
                    continue
                assert len(parts) == 4 and sum(parts) - whole == pytest.approx(gap, abs=1e-7)
                assert abs(gap) <= limits[family][key]
                if (known := published.get((f"{family}_headline", m), {}).get(key)) is not None:
                    assert whole == known, (family, key, m)


def test_the_boards_diffusion_indexes_are_read_as_published():
    text = b'"DIFFUSION_1: over one month"\r\n' + b"".join(
        b'"DIFFUSION_%d"   2025      49.8270   56.0554\r\n"DIFFUSION_%d"   2026      57.7855\r\n' % (n, n)
        for n in (1, 3, 6)
    )
    found = frb_g17_diffusion(text)
    assert found["ip_diffusion_3"] == {
        "2025-01": {"value": 49.827},
        "2025-02": {"value": 56.0554},
        "2026-01": {"value": 57.7855},
    }
    file = json.loads((ACTIVITY / "production_breadth.json").read_text())
    with (ACTIVITY / "production_breadth.csv").open() as handle:
        rows = list(csv.reader(handle))[1:]
    assert [r["span"] for r in file["rows"]] == [1, 3, 6] and all(
        0 <= v <= 100 for r in file["rows"] for v in r["values"]
    )
    assert [float(rows[-1][i + 1]) for i in range(3)] == [r["values"][-1] for r in file["rows"]]
