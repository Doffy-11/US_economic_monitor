import json
from pathlib import Path

import pytest

from pipeline import config
from pipeline.measures import alternatives as al

CATS = config.load("categories")


def test_every_measure_is_defined_once_with_an_explanation_and_one_source():
    cfg = CATS["pce_alternatives"]
    groups = cfg["groups"]
    assert set(g["section"] for g in groups) <= set(cfg["sections"])
    ids = [r["id"] for g in groups for r in g["rows"]]
    assert len(ids) == len(set(ids)) == 168
    kinds = ("line", "base", "trimmed", "split", "bls", "bea_q", "breadth", "external")
    for g in groups:
        for r in g["rows"]:
            assert r["explain"].endswith(".") and len(r["explain"]) < 120, r["id"]
            assert sum(k in r for k in kinds) == 1, r["id"]


def test_every_series_shown_is_configured_with_a_confirmed_license():
    sources = config.load("sources")
    listed = {s["id"]: s for s in sources["series"]}
    tables = {t["table"] for t in sources["sources"]["bea"]["tables"]}
    for g in CATS["pce_alternatives"]["groups"]:
        for r in g["rows"]:
            for sid in (r.get("bls") or {}).values():
                assert sid in listed, sid
                assert sources["licences"][listed[sid]["licence"]]["status"] == "confirmed", sid
            if "bea_q" in r:
                assert r["bea_q"]["table"] in tables


def test_quarterly_rates_sit_on_quarter_ends():
    levels = {"2025Q1": 100.0, "2025Q2": 101.0, "2025Q3": 102.0, "2025Q4": 103.0, "2026Q1": 104.0}
    r = al.quarterly_rates(levels)
    assert r[3]["2025-06"] == pytest.approx((1.01**4 - 1) * 100)
    assert r[6]["2025-09"] == pytest.approx(((102 / 100) ** 2 - 1) * 100)
    assert r[12]["2026-03"] == pytest.approx(4.0)
    assert r[1] == {}
    assert (
        al.average(
            {"2016-03": 1.0, "2016-06": 2.0, "2016-09": 3.0, "2016-12": 4.0}, [2016, 2016], quarterly=True
        )
        == 2.5
    )


def test_leave_out_takes_lines_out_by_spending_share():
    prices = {1: {"2025-10": 100.0, "2026-10": 104.0}, 2: {"2025-10": 100.0, "2026-10": 110.0}}
    spending = {1: {"2025-10": 1000.0}, 2: {"2025-10": 200.0}}
    # 4% overall; a fifth of spending rose 10%, so the rest rose 2.5%
    assert al.leave_out_change(prices, spending, 1, [2], "2026-10", 12) == pytest.approx(
        (0.04 - 0.2 * 0.10) / 0.8
    )
    assert al.leave_out_change(prices, spending, 1, [], "2026-10", 12) == pytest.approx(0.04)
    assert al.leave_out_change(prices, {1: {}, 2: {}}, 1, [2], "2026-10", 12) is None


def test_starting_points_for_make_your_own():
    bases = CATS["pce_alternatives"]["custom_bases"]
    assert bases == {"": 1, "73": 372, "371": 373, "73,371": 374}
    names = CATS["pce_breakdown"]["names"]
    assert names[1] == "Personal consumption expenditures" and 73 in names and 371 in names


def test_key_rows_are_rows_of_their_own_group_and_exported_as_configured():
    root = Path(__file__).resolve().parents[1]
    cfg = CATS["pce_alternatives"]
    assert list(cfg["key_rows"]) == list(cfg["sections"])
    for section, ids in cfg["key_rows"].items():
        rows = {r["id"] for g in cfg["groups"] if g.get("section", "pce") == section for r in g["rows"]}
        assert 1 <= len(ids) <= 2 and set(ids) <= rows, section
    exported = json.loads((root / "data" / "processed" / "pce_alternatives.json").read_text())
    assert exported["key_rows"] == cfg["key_rows"]
