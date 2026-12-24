"""CPI breakdown: contributions follow BLS's fixed-weight arithmetic across weight changes and gaps."""

import json

import pytest

from pipeline import config
from pipeline.measures import cpi_breakdown as cb
from pipeline.months import shift
from pipeline.validate.raw import RawData

CFG = config.load("categories")["cpi_breakdown"]
PROCESSED = config.ROOT / "data" / "processed"
MONTHS = [shift("2025-01", k) for k in range(24)]


def world(missing=(), unprinted=()):
    """A two-item CPI with fixed quantities, new ones each January: the exact answer is known."""
    price = {"A": {}, "B": {}}
    for i, m in enumerate(MONTHS):
        price["A"][m], price["B"][m] = 100 * 1.004**i, 100 * (1 + 0.001 * i + (0.02 if i % 5 == 0 else 0))
    total, weights, level = {}, {}, 100.0
    amount = {"A": 0.3, "B": 0.7}
    total[MONTHS[0]] = level
    for before, now in zip(MONTHS, MONTHS[1:]):
        if before[5:] == "12":  # new spending weights apply from January
            amount = {"A": 0.5 / price["A"][before], "B": 0.5 / price["B"][before]}
        cost = {k: amount[k] * price[k][before] for k in price}
        weights[now] = {k: 100 * v / sum(cost.values()) for k, v in cost.items()}
        total[now] = total[before] * sum(amount[k] * price[k][now] for k in price) / sum(cost.values())
    rows = {}
    for key, values in {"SA0": total, **price}.items():
        rows[f"CUUR0000{key}"] = {}
        for m, v in values.items():
            aspects = (
                {}
                if m not in weights or m in unprinted
                else {cb.WEIGHT: str(100 if key == "SA0" else weights[m][key])}
            )
            rows[f"CUUR0000{key}"][m] = {
                "value": None if m in missing else v,
                "aspects": {} if m in missing else aspects,
                "pct_changes": {},
            }
    return cb.Cpi(RawData(bls=rows)), total


@pytest.mark.parametrize("missing", [(), ("2025-10",)])
def test_parts_add_up_to_the_total_across_a_weight_change_and_a_gap(missing):
    cpi, total = world(missing, unprinted=("2025-11",) if missing else ())
    parts = [cb.contributions(cpi, k, MONTHS) for k in ("A", "B")]
    for h in cb.HORIZONS:
        checked = 0
        for month in MONTHS[h:]:
            start = shift(month, -h)
            if month in missing or start in missing:
                assert all(month not in p[h] for p in parts)  # a dash, never a filled value
                continue
            rate = cb.as_rate(total[month] / total[start] - 1, h)
            assert sum(p[h][month] for p in parts) == pytest.approx(rate, abs=1e-9), (h, month)
            checked += 1
        assert checked >= 10


def test_a_weight_is_carried_by_prices_but_never_across_december():
    cpi, _ = world(unprinted=("2025-06", "2026-01"))
    full, _ = world()
    assert cpi.weight("A", "2025-05") == pytest.approx(full.weight("A", "2025-05"))
    assert cpi.weight("A", "2025-12") is None  # January's new weights were not printed


def test_the_tree_lists_every_item_once_and_names_it():
    ids = [r["id"] for r in cb.nodes(CFG)]
    assert len(ids) == len(set(ids)) == 336
    assert CFG["children"]["SA0"] == ["SAF1", "SA0E", "SA0L1E"]
    assert set(ids) <= set(cb.names(config.load("sources")))
    assert set(CFG["children"]) <= set(ids)


def history():
    return json.loads((PROCESSED / "cpi_breakdown_history.json").read_text())


def test_october_2025_has_no_contribution_and_only_the_rates_bls_published():
    h = history()
    i, last = h["months"].index("2025-10"), len(h["months"])
    rows = {r["id"]: r for r in json.loads((PROCESSED / "cpi_breakdown.json").read_text())["rows"]}
    published = [n for n, r in rows.items() if "2025-10" not in r["gaps"] and r["last"] > "2025-10"]
    assert "SETB01" in published and len(published) < 30  # gasoline and a few others were published
    for node, row in h["rows"].items():
        # no all-items index in that month, so no contribution can start or end there
        for k, n in (("mm", 1), ("3m", 3), ("6m", 6), ("yy", 12)):
            assert row["points"][k][i] is None and (i + n >= last or row["points"][k][i + n] is None), (
                node,
                k,
            )
            if node not in published:
                assert row[k][i] is None and (i + n >= last or row[k][i + n] is None), (node, k)


def test_exported_parts_add_up_to_their_row_where_all_are_published():
    """At y/y, every row whose parts are all weighted and complete equals their sum."""
    h, tree = history(), CFG["children"]
    i, checked = h["months"].index("2026-11"), 0
    for parent in ("SA0", "SA0L1E", "SAF1", "SAF11", "SA0E", "SACL1E", "SAH1"):
        parts = [h["rows"][k]["points"]["yy"][i] for k in tree[parent]]
        assert sum(parts) == pytest.approx(h["rows"][parent]["points"]["yy"][i], abs=0.002), parent
        checked += 1
    assert checked == 7


def test_goods_housing_and_services_add_up_to_core():
    file = json.loads((PROCESSED / "core_parts.json").read_text())
    limits = config.load("sources")["checks"]["core_parts"]
    for family, keys in file["series"].items():
        for key, rows in keys.items():
            assert len(rows) == len({r[0] for r in rows}) and rows[0][0] < "2014"
            for _, core, goods, housing, services, *_, gap in rows:
                if None in (goods, housing, services):
                    continue
                assert goods + housing + services - core == pytest.approx(gap, abs=1e-7)
                assert abs(gap) <= limits[family][key]
