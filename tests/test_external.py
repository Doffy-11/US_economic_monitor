"""Federal Reserve Bank and Treasury series: parsed as published, kept when a source fails, never
mixed into our own calculations."""

import json

import pytest

from pipeline import config
from pipeline.fetch import external as ex
from pipeline.measures import external as ext

SOURCES = config.load("sources")


def test_every_source_is_cleared_credited_and_off_fred():
    for spec in SOURCES["external"]:
        licence = SOURCES["licences"][spec["licence"]]
        assert licence["status"] == "confirmed" and licence["attribution"] and licence["url"] and licence["checked"]
        assert "stlouisfed" not in spec["url"] and "fred" not in spec["url"].lower()
        assert spec["publisher"]


def test_treasury_breakevens_and_the_forward_rate():
    nominal = b'Date,"1 Yr","5 Yr","10 Yr"\n12/02/2026,4.0,4.5,5.0\n12/01/2026,4.0,4.3,4.8\n'
    real = b'Date,"5 YR","10 YR"\n12/02/2026,2.5,2.8\n12/01/2026,2.5,2.8\n'
    out = ex.treasury({("nominal", "2026"): nominal, ("real", "2026"): real})
    be5, be10 = (2.0 + 1.8) / 2, (2.2 + 2.0) / 2
    assert out["treasury_be5"]["2026-12"]["value"] == pytest.approx(be5)
    assert out["treasury_be10"]["2026-12"]["value"] == pytest.approx(be10)
    fwd = [((1.022 ** 10 / 1.02 ** 5) ** 0.2 - 1) * 100, ((1.02 ** 10 / 1.018 ** 5) ** 0.2 - 1) * 100]
    assert out["treasury_5y5y"]["2026-12"]["value"] == pytest.approx(sum(fwd) / 2)
    # the real curve starts at 5 years: there is no 1-year breakeven to compute
    assert "treasury_be1" not in out


def write_source(root, spec_id, name, body, day="2026-12-22"):
    folder = root / spec_id / day
    folder.mkdir(parents=True)
    (folder / name).write_bytes(body)


def test_a_failed_source_keeps_its_last_good_data_and_never_stops_the_run(tmp_path):
    spec = {"id": "ny_mct", "licence": "ny_fed", "page": "p", "publisher": "New York Fed", "format": "csv", "url": "u"}
    sources = {"external": [spec]}
    good = b"x,,,,\nc,,,,\ncolumn name,Date,MCT,MCT,MCT\n,2026-09-01,3.0,3.2,3.5\n,2026-10-01,3.1,3.3,3.6\n"
    write_source(tmp_path / "raw", "ny_mct", "ny_mct.csv", good)
    previous = tmp_path / "external.json"
    first = ext.collect(sources, tmp_path / "raw", previous)
    assert first["sources"]["ny_mct"]["status"] == "ok"
    assert first["series"]["ny_mct"]["months"]["2026-10"] == {"value": 3.3}
    previous.write_text(json.dumps(first))
    # the next day the file has changed shape: the last good data stay, marked stale, with their date
    write_source(tmp_path / "raw", "ny_mct", "ny_mct.csv", b"nothing,like,before\n1,2,3\n", day="2026-12-23")
    second = ext.collect(sources, tmp_path / "raw", previous)
    assert second["sources"]["ny_mct"]["status"] == "stale"
    assert second["sources"]["ny_mct"]["retrieved"] == "2026-12-22"
    assert "changed" in second["sources"]["ny_mct"]["problem"]
    assert second["series"]["ny_mct"] == first["series"]["ny_mct"]
    # a source never read is reported missing, and nothing raises
    other = {"id": "sf_ismi", "licence": "sf_fed", "page": "p", "publisher": "SF Fed", "format": "xlsx", "url": "u"}
    third = ext.collect({"external": [spec, other]}, tmp_path / "raw", previous)
    assert third["sources"]["sf_ismi"]["status"] == "missing"


def test_levels_and_rates_are_kept_apart():
    rates, only = ext.rates({"2026-10": {"6m": 2.4, "yy": 2.37}})
    assert only is None and rates[6]["2026-10"] == 2.4 and rates[12]["2026-10"] == 2.37 and rates[1] == {}
    levels, only = ext.rates({"2026-11": {"value": 3.49}})
    assert only == "yy" and levels[12]["2026-11"] == 3.49


def raw_ready():
    return any((config.RAW_DIR / spec["id"]).exists() for spec in SOURCES["external"])


@pytest.mark.skipif(not raw_ready(), reason="no Bank or Treasury files on disk")
def test_each_source_parses_into_months():
    for spec in SOURCES["external"]:
        series, retrieved, _ = ex.parse(spec, config.RAW_DIR)
        assert series, spec["id"]
        for key, months in series.items():
            assert all(len(m) == 7 and m[4] == "-" for m in months), key
            assert all(set(r) <= {"3m", "6m", "yy", "value"} for r in months.values()), key


@pytest.mark.skipif(not raw_ready(), reason="no Bank or Treasury files on disk")
def test_our_measures_do_not_change_with_the_outside_series():
    from pipeline.measures import alternatives, breadth, splits, trimmed
    from pipeline.validate import raw
    data = raw.load(config.RAW_DIR)
    categories, page = config.load("categories"), config.load("page")
    middle = trimmed.compute(data, SOURCES, categories)
    args = (data, categories, {**middle["pce"]["series"], **middle["cpi"]["series"]}, splits.compute(data, categories, SOURCES), breadth.compute(data, categories, page))
    without = alternatives.compute(*args)
    outside = ext.collect(SOURCES, config.RAW_DIR, config.ROOT / "nothing.json")
    with_them = alternatives.compute(*args, outside, SOURCES["licences"])
    ours = {r["id"]: r["latest"] for g in without["groups"] for r in g["rows"]}
    theirs = {r["id"]: r for g in with_them["groups"] for r in g["rows"]}
    for rid, latest in ours.items():
        assert theirs[rid]["latest"] == latest, rid
    added = [r for r in theirs.values() if r.get("credit")]
    assert len(added) == 22 and all(r["average"] is None for r in added)


def test_a_month_of_daily_data_is_to_date_until_its_last_weekday():
    assert ext.to_date("2026-12-21") is True   # Monday; weekdays remain in December
    assert ext.to_date("2026-10-30") is False  # Friday 30 October: no weekday left
    assert ext.to_date(None) is False
