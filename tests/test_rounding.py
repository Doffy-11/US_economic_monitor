"""Every number on the page is rounded once, from full precision (AGENTS.md rule 9).

The page takes each value to eight decimals and rounds half up from there (format.js). A value
exported with too few decimals would be rounded twice (4.4499 -> 4.45 -> 4.5). This test
recomputes the measures at full precision and checks that rounding the exported value gives the
same text as rounding the full value, at every precision the page or a CSV reader might use.
Skipped when the raw downloads are not on disk (as in a fresh clone).
"""

import json
from decimal import ROUND_HALF_UP, Decimal

import pytest

from pipeline import config
from pipeline.measures import alternatives, breadth, pce_breakdown, rates, splits, trimmed

PROCESSED = config.ROOT / "data" / "processed"
RAW = config.RAW_DIR


def to_fixed(x: float, digits: int) -> str:
    """The page's rounding (site/src/lib/format.js, fixed): the value taken to eight decimals,
    which removes floating-point noise, then rounded half up on those decimal digits."""
    return str(Decimal(f"{abs(x):.8f}").quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP))


def same(full, exported, where):
    if full is None or exported is None:
        assert full is None and exported is None, where
        return 0
    for d in (0, 1, 2, 3):
        assert to_fixed(full, d) == to_fixed(exported, d), f"{where}: {full} vs {exported} at {d} decimals"
    return 1


@pytest.fixture(scope="module")
def data():
    if not RAW.exists() or not any(RAW.iterdir()):
        pytest.skip("no raw files here: make raw")
    from pipeline.validate import raw

    return raw.load(RAW)


@pytest.fixture(scope="module")
def setup(data):
    return config.load("categories"), config.load("sources"), config.load("page")


def load(name):
    return json.loads((PROCESSED / name).read_text())


def test_inflation_rates(data, setup):
    categories, _, page = setup
    full = rates.compute(data, categories, page)
    exported = {s["id"]: s for s in load("rates.json")["series"]}
    n = 0
    for key, item in full.items():
        rows = {m: r for m, *r in [[row[0], *row[1:]] for row in exported[key]["months"]]}
        for m, r in item["months"].items():
            for i, h in enumerate((1, 3, 6, 12)):
                n += same(r[h], rows[m][i], f"{key} {m} {h}")
    assert n > 3000


def test_all_measures_and_their_history(data, setup):
    categories, sources, page = setup
    middle = trimmed.compute(data, sources, categories)
    gauges = splits.compute(data, categories, sources)
    spread = breadth.compute(data, categories, page)
    full = alternatives.compute(
        data, categories, {**middle["pce"]["series"], **middle["cpi"]["series"]}, gauges, spread
    )
    exported = {r["id"]: r for g in load("pce_alternatives.json")["groups"] for r in g["rows"]}
    history = load("pce_alternatives_history.json")
    n = 0
    for g in full["groups"]:
        for r in g["rows"]:
            for k, v in r["latest"].items():
                n += same(v, exported[r["id"]]["rate"][k], f"{r['id']} {k}")
            n += same(r["average"], exported[r["id"]]["average"], f"{r['id']} average")
            for k, h in r["history"].items():
                for m, v in h.items():
                    n += same(
                        v, history["rows"][r["id"]][k][history["months"].index(m)], f"{r['id']} {k} {m}"
                    )
    assert n > 50000


def test_pce_breakdown_rates_shares_and_contributions(data, setup):
    categories, _, _ = setup
    full = pce_breakdown.compute(data, categories)
    exported = {r["id"]: r for r in load("pce_breakdown.json")["rows"]}
    history = load("pce_breakdown_history.json")
    n = 0
    for r in full["rows"]:
        e = exported[str(r["id"])]
        n += same(r["share"], e["share"], f"{r['id']} share")
        for k in ("mm", "3m", "6m", "yy"):
            n += same(r["latest"][k], e["rate"][k], f"{r['id']} {k} rate")
            n += same(r["contribution"][k], e["contribution"][k], f"{r['id']} {k} contribution")
            n += same(r["change"][k], e["change"][k], f"{r['id']} {k} change")
            n += same(r["share_start"][k], e["share_start"][k], f"{r['id']} {k} share")
        hist = history["rows"][str(r["id"])]
        for k, h in r["history"].items():
            for m, v in h.items():
                n += same(v, hist[k][history["months"].index(m)], f"{r['id']} {k} {m}")
    assert n > 100000


def test_breadth_shares(data, setup):
    categories, _, page = setup
    full = breadth.compute(data, categories, page)
    exported = load("breadth.json")["measures"]
    n = 0
    for key, measure in full.items():
        rows = {m: v for m, *v in exported[key]["months"]}
        for m, s in measure["months"].items():
            if s:
                for i, v in enumerate(s["shares"]):
                    n += same(v, rows[m][i], f"{key} {m} share {i}")
    assert n > 1000


def test_exports_hold_eight_decimals():
    from pipeline.export.files import PRECISION

    assert PRECISION == 8


def test_more_decimals_is_not_a_revision():
    from pipeline.export.revisions import revisions

    old = {("x", "2026-01"): "0.1907", ("x", "2026-02"): "0.2"}
    rows = [["x", "2026-01", 0.19072449], ["x", "2026-02", 0.31]]
    assert revisions(old, rows, "today") == [["today", "revision", "x", "2026-02", "0.2", "0.31"]]
