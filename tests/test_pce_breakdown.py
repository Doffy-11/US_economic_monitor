import pytest

from pipeline import config
from pipeline.export.breakdowns import display_name
from pipeline.measures import pce_breakdown as pb
from pipeline.validate.raw import RawData

CFG = config.load("categories")["pce_breakdown"]


def test_the_tree_has_every_row_once():
    rows = pb.nodes(CFG)
    ids = [r["id"] for r in rows]
    assert len(ids) == len(set(ids)) == 334
    assert sum(1 for i in ids if i not in CFG["children"]) == 222
    assert CFG["children"][1] == [73, 371, 374]
    assert CFG["children"][374] == [375, 153, "xh"]


def test_lines_without_a_price_are_replaced_and_repeats_dropped():
    ids = {r["id"] for r in pb.nodes(CFG)}
    assert not ids & {145, 333, 157, 158, 159}
    assert {146, 149, 334, 338} <= ids
    assert not any(343 <= i <= 368 for i in ids if isinstance(i, int))
    assert 342 in ids and 342 not in CFG["children"]


def test_less_lines_enter_negatively():
    signs = {r["id"]: r["sign"] for r in pb.nodes(CFG)}
    assert signs[149] == signs[274] == signs[338] == -1
    assert signs[146] == signs[334] == 1


def test_rates_and_annualizing():
    index = {"2025-10": 100.0, "2026-04": 101.0, "2026-07": 102.0, "2026-09": 103.0, "2026-10": 104.0}
    assert pb.as_rate(pb.cumulative(index, "2026-10", 1), 1) == pytest.approx(100 * (104 / 103 - 1))
    assert pb.as_rate(pb.cumulative(index, "2026-10", 3), 3) == pytest.approx(100 * ((104 / 102) ** 4 - 1))
    assert pb.as_rate(pb.cumulative(index, "2026-10", 12), 12) == pytest.approx(4.0)


def test_leaving_out_by_spending_share():
    # whole rose 3%: a 20% part rose 8%, so the rest rose 1.75%
    assert pb.leave_out(0.03, [(0.2, 0.08)]) == pytest.approx((0.03 - 0.2 * 0.08) / 0.8)
    assert pb.leave_out(0.03, []) == pytest.approx(0.03)


def test_the_2_percent_reference_at_each_rate():
    ref = pb.reference(2)
    assert ref["yy"] == ref["6m"] == ref["3m"] == 2
    assert ref["mm"] == pytest.approx(0.1652, abs=1e-4)  # compounds to 2% a year
    assert (1 + ref["mm"] / 100) ** 12 == pytest.approx(1.02)


def small_data(break_sum=False):
    """A three-row world: 1 = 73 + 371 + 374, enough for the check."""
    cfg = {
        "prices": "P",
        "spending": "S",
        "replaced": {},
        "names": {1: "PCE", 2: "A", 3: "Less: B"},
        "children": {1: [2, 3]},
        "derived": {},
    }
    months = ["2026-01", "2026-02"]
    spend = {
        "s1": {m: 80.0 for m in months},
        "s2": {m: 100.0 for m in months},
        "s3": {m: 20.0 if not break_sum else 30.0 for m in months},
    }
    data = RawData(
        bea={"P": {}, "S": spend},
        bea_lines={
            "P": {1: ("p1", "PCE"), 2: ("p2", "A"), 3: ("p3", "Less: B")},
            "S": {1: ("s1", "PCE"), 2: ("s2", "A"), 3: ("s3", "Less: B")},
        },
    )
    return data, {"pce_breakdown": cfg}


def test_children_must_add_up_or_the_run_stops(monkeypatch):
    monkeypatch.setattr(pb, "levels", lambda data, cfg: ({}, {n: data.bea["S"][f"s{n}"] for n in (1, 2, 3)}))
    data, cats = small_data()
    assert pb.check(data, cats)["status"] == "pass"  # 100 - 20 = 80
    data, cats = small_data(break_sum=True)
    result = pb.check(data, cats)
    assert result["status"] == "fail" and "children add to 70" in result["problems"][0]


def test_a_renamed_line_stops_the_run():
    data, cats = small_data()
    data.bea_lines["S"][2] = ("s2", "Something else")
    assert pb.check(data, cats)["status"] == "fail"


def test_display_names_drop_cross_references():
    assert display_name("Tires (58)") == "Tires"
    assert display_name("Furniture and furnishings (parts of 31 and 32)") == "Furniture and furnishings"
    assert (
        display_name("Pharmaceutical and other medical products (40 and 41)")
        == "Pharmaceutical and other medical products"
    )
    assert (
        display_name(
            "Final consumption expenditures of nonprofit institutions serving households (NPISHs) (132)"
        )
        == "Final consumption expenditures of nonprofit institutions serving households (NPISHs)"
    )
