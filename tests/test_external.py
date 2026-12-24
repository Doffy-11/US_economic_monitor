"""Federal Reserve Bank and Treasury series: parsed as published, kept when a source fails, never
mixed into our own calculations."""

import io
import json

import pandas as pd
import pytest

from pipeline import config
from pipeline.fetch import external as ex
from pipeline.measures import external as ext

SOURCES = config.load("sources")


def test_every_source_is_cleared_credited_and_off_fred():
    for spec in SOURCES["external"]:
        licence = SOURCES["licences"][spec["licence"]]
        assert (
            licence["status"] == "confirmed"
            and licence["attribution"]
            and licence["url"]
            and licence["checked"]
        )
        text = json.dumps(spec).lower()
        assert "stlouisfed" not in text and "fred." not in text and "/fred" not in text
        assert spec["publisher"]


def test_treasury_breakevens_and_the_forward_rate():
    nominal = b'Date,"1 Yr","5 Yr","10 Yr"\n12/02/2026,4.0,4.5,5.0\n12/01/2026,4.0,4.3,4.8\n'
    real = b'Date,"5 YR","10 YR"\n12/02/2026,2.5,2.8\n12/01/2026,2.5,2.8\n'
    out = ex.treasury({("nominal", "2026"): nominal, ("real", "2026"): real})
    be5, be10 = (2.0 + 1.8) / 2, (2.2 + 2.0) / 2
    assert out["treasury_be5"]["2026-12"]["value"] == pytest.approx(be5)
    assert out["treasury_be10"]["2026-12"]["value"] == pytest.approx(be10)
    fwd = [((1.022**10 / 1.02**5) ** 0.2 - 1) * 100, ((1.02**10 / 1.018**5) ** 0.2 - 1) * 100]
    assert out["treasury_5y5y"]["2026-12"]["value"] == pytest.approx(sum(fwd) / 2)
    # the real curve starts at 5 years: there is no 1-year breakeven to compute
    assert "treasury_be1" not in out


def write_source(root, spec_id, name, body, day="2026-12-22"):
    folder = root / spec_id / day
    folder.mkdir(parents=True)
    (folder / name).write_bytes(body)


def test_a_failed_source_keeps_its_last_good_data_and_never_stops_the_run(tmp_path):
    spec = {
        "id": "ny_mct",
        "licence": "ny_fed",
        "page": "p",
        "publisher": "New York Fed",
        "format": "csv",
        "url": "u",
    }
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
    other = {
        "id": "sf_ismi",
        "licence": "sf_fed",
        "page": "p",
        "publisher": "SF Fed",
        "format": "xlsx",
        "url": "u",
    }
    third = ext.collect({"external": [spec, other]}, tmp_path / "raw", previous)
    assert third["sources"]["sf_ismi"]["status"] == "missing"


def test_levels_and_rates_are_kept_apart():
    rates, only = ext.rates({"2026-10": {"6m": 2.4, "yy": 2.37}})
    assert only is None and rates[6]["2026-10"] == 2.4 and rates[12]["2026-10"] == 2.37 and rates[1] == {}
    levels, only = ext.rates({"2026-11": {"value": 3.49}})
    assert only == "yy" and levels[12]["2026-11"] == 3.49


def on_disk():
    """The sources with files here: none in a fresh clone, all but a failed one after an update on GitHub."""
    return [spec for spec in SOURCES["external"] if (config.RAW_DIR / spec["id"]).exists()]


@pytest.mark.skipif(not on_disk(), reason="no Bank or Treasury files here: make raw brings the Treasury's")
def test_each_source_parses_into_months():
    for spec in on_disk():
        try:
            series, retrieved, _ = ex.parse(spec, config.RAW_DIR)
        except ex.FetchError:
            continue  # a source that failed today keeps its last good data (tested below)
        assert series, spec["id"]
        for key, months in series.items():
            assert all(len(m) == 7 and m[4] == "-" for m in months), key
            assert all(set(r) <= {"3m", "6m", "yy", "value", "preliminary"} for r in months.values()), key


@pytest.mark.skipif(not on_disk(), reason="no Bank or Treasury files here: make raw brings the Treasury's")
def test_our_measures_do_not_change_with_the_outside_series():
    from pipeline.measures import alternatives, breadth, splits, trimmed
    from pipeline.validate import raw

    data = raw.load(config.RAW_DIR)
    categories, page = config.load("categories"), config.load("page")
    middle = trimmed.compute(data, SOURCES, categories)
    args = (
        data,
        categories,
        {**middle["pce"]["series"], **middle["cpi"]["series"]},
        splits.compute(data, categories, SOURCES),
        breadth.compute(data, categories, page),
    )
    without = alternatives.compute(*args)
    outside = ext.collect(
        SOURCES,
        config.RAW_DIR,
        config.PROCESSED_DIR / "external.json",
        config.PROCESSED_DIR / "display_only.json",
    )
    with_them = alternatives.compute(*args, outside, SOURCES["licences"])
    ours = {r["id"]: r["latest"] for g in without["groups"] for r in g["rows"]}
    theirs = {r["id"]: r for g in with_them["groups"] for r in g["rows"]}
    for rid, latest in ours.items():
        assert theirs[rid]["latest"] == latest, rid
    added = [r for r in theirs.values() if r.get("credit")]
    assert len(added) == 89 and all(r["average"] is None for r in added)


def test_a_month_of_daily_data_is_to_date_until_its_last_weekday():
    assert ext.to_date("2026-12-21") is True  # Monday; weekdays remain in December
    assert ext.to_date("2026-10-30") is False  # Friday 30 October: no weekday left
    assert ext.to_date(None) is False


def test_michigan_marks_a_preliminary_month_and_only_that_month():
    monthly = b"Month,Year,1,5\nNovember,2026,3.6,3.3\nDecember,2026,3.4,3.1\n"
    page = "<h2>{} Results for December 2026</h2>"
    current = b"x,y,1,5\nDecember,2026(P),3.4,3.1\n"
    early = ex.michigan({"monthly": monthly, "current": current, "home": page.format("Preliminary").encode()})
    assert early["mich_1y"]["2026-12"] == {"value": 3.4, "preliminary": 1}
    assert early["mich_5y"]["2026-11"] == {"value": 3.3}
    final = ex.michigan(
        {
            "monthly": monthly,
            "current": b"x,y,1,5\nDecember,2026,3.5,3.2\n",
            "home": page.format("Final").encode(),
        }
    )
    assert "preliminary" not in final["mich_1y"]["2026-12"]
    with pytest.raises(ex.FetchError):
        ex.michigan({"monthly": monthly, "current": current, "home": b"<p>new page</p>"})


def test_fed_projections_are_the_medians_by_year_from_the_meeting():
    def table(head):
        cells = lambda row, tag: "<tr>" + "".join(f"<{tag}>{c}</{tag}>" for c in row) + "</tr>"
        return (
            "<table>"
            + cells(["Variable", head, "Range"], "th")
            + cells(["2026", "2027", "Longer run", "2026", "2027", "Longer run"], "th")
            + cells(["PCE inflation", "3.7", "2.4", "2.0", "9", "9", "9"], "td")
            + cells(["Core PCE inflation4", "3.3", "2.7", "", "9", "9", ""], "td")
            + "</table>"
        ).encode()

    assert ex.fomc_table(table("Median1"), "20261209") == {
        "fomc_pce_y0": 3.7,
        "fomc_pce_y1": 2.4,
        "fomc_pce_long": 2.0,
        "fomc_core_y0": 3.3,
        "fomc_core_y1": 2.7,
    }
    with pytest.raises(ex.FetchError):
        ex.fomc_table(table("Central tendency"), "20261209")


def test_a_source_not_offered_as_a_file_is_only_in_the_display_only_export():
    folder = config.PROCESSED_DIR
    held = json.loads((folder / "display_only.json").read_text())
    assert set(held["history"]) == {"spf_cpi_1y", "spf_cpi_10y", "spf_pce_q", "spf_core_q", "spf_pce_10y"}
    assert set(held["sources"]) == {"philly_spf"} and "Not offered as a download" in held["notice"]
    for name in ("external.json", "pce_alternatives_history.json", "pce_alternatives.csv"):
        text = (folder / name).read_text()
        assert "spf_" not in text and "Professional Forecasters" not in text, name


def test_a_quarterly_survey_is_never_spread_over_months():
    import pandas as pd

    frame = pd.DataFrame([["Date", "Mean"], ["2026.3", "3.3"], ["2026.4", "3.5"], ["note", "x"]])
    assert ex._quarters(frame, 1, 0, 1, 1) == {"2026-07": {"value": 3.3}, "2026-10": {"value": 3.5}}


def test_the_retrieval_date_is_the_day_in_us_eastern_time(tmp_path):
    from datetime import UTC, datetime
    from os import utime

    from pipeline.fetch.common import RawStore, retrieved_on

    def stamp(path, *when):
        moment = datetime(*when, tzinfo=UTC).timestamp()
        utime(path, (moment, moment))
        return path

    # 02:29 UTC on 23 December is the evening of the 22nd in the East
    folder = tmp_path / "richmond" / "2026-12-23"
    folder.mkdir(parents=True)
    late = folder / "richmond_mfg.xlsx"
    late.write_bytes(b"x")
    assert retrieved_on(stamp(late, 2026, 12, 23, 2, 29)) == "2026-12-22"
    assert retrieved_on(stamp(late, 2026, 12, 23, 15, 0)) == "2026-12-23"
    # a copy whose own time was lost keeps the date of its folder
    assert retrieved_on(stamp(late, 2027, 3, 1, 12, 0)) == "2026-12-23"
    # the recorded time comes first, in summer time too (03:30 UTC is 23:30 the day before)
    path = RawStore(tmp_path, "bls").save("a", {}, b"{}")
    path.with_suffix(".meta").write_text(json.dumps({"retrieved_at": "2026-07-02T03:30:00+00:00"}))
    assert retrieved_on(path) == "2026-07-01"
    # a new outside file records its time beside it
    new = ex.Store(tmp_path, "michigan").save("m.csv", b"1")
    assert retrieved_on(new) and new.with_suffix(".meta").exists()


def test_san_francisco_contributions_are_read_as_published(tmp_path):
    import io

    import pandas as pd

    head = [
        "time_month",
        "Cyclical core PCE inflation (y/y)",
        "Acyclical core PCE inflation (y/y)",
        "Cyclical core PCE contribution (y/y)",
        "Ayclical core PCE contribution (y/y)",
        "Health-care services portion of acyclical contribution (y/y)",
        "Cyclical core PCE contribution (m/m, ar)",
    ]
    for heading in (
        "Ayclical core PCE contribution (y/y)",
        "Acyclical core PCE contribution (y/y)",
    ):  # as spelled today, and corrected
        head[4] = heading
        book = io.BytesIO()
        with pd.ExcelWriter(book) as writer:
            pd.DataFrame([head, [" 1988m1", 4.03, 3.83, 1.54, 2.37, 0.9, 2.14]]).to_excel(
                writer, sheet_name="Data", header=False, index=False
            )
        out = ex.sf_cyclical(book.getvalue())
        assert {k: v["1988-01"] for k, v in out.items()} == {
            "sf_cyclical": {"yy": 4.03},
            "sf_acyclical": {"yy": 3.83},
            "sf_cyclical_contribution": {"value": 1.54},
            "sf_acyclical_contribution": {"value": 2.37},
        }


def test_only_us_government_files_go_in_a_public_release():
    from pipeline.archive import allowed, read_manifest

    assert allowed(SOURCES) == {
        "bls",
        "bls_labor",
        "bea",
        "treasury_yields",
        "fomc_sep",
        "fomc_unemployment",
        "fomc_gdp",
        "bls_activity",
        "bea_activity",
        "bea_first",
        "census_retail",
        "census_qpc",
        "plant_capacity",
        "census_construction",
        "census_home_sales",
        "census_m3",
        "frb_g17",
        "frb_g17_diffusion",
        "fhfa_hpi",
        "frb_cie",
        "frb_dkw",
    }
    # a source with no word about it, such as a new one, stays out
    assert allowed(
        {
            "licences": {"bls": {}, "bea": {"raw_archive": True}, "x": {}},
            "external": [{"id": "new", "licence": "x"}],
        }
    ) == {"bea", "bea_activity"}  # each monitor keeps its own BEA files
    listed = {r["source"] for r in read_manifest(config.MANIFEST).values()}
    assert listed <= allowed(SOURCES)


def test_a_release_holds_no_file_of_another_source(tmp_path):
    import tarfile

    from pipeline.archive import allowed, build

    for source in ("treasury_yields", "michigan", "philly_spf", "dallas_trimmed"):
        write_source(tmp_path / "raw", source, "a.csv", source.encode())
    made = build(tmp_path / "raw", tmp_path / "manifest.csv", tmp_path / "out", "t", allowed(SOURCES))
    with tarfile.open(made) as tar:
        assert tar.getnames() == ["treasury_yields/2026-12-22/a.csv"]


def test_a_failed_source_says_since_when_and_a_shorter_file_is_a_failure(tmp_path):
    spec = {
        "id": "ny_mct",
        "licence": "ny_fed",
        "page": "p",
        "publisher": "New York Fed",
        "format": "csv",
        "url": "u",
    }
    head = b"x,,,,\nc,,,,\ncolumn name,Date,MCT,MCT,MCT\n,2026-09-01,3.0,3.2,3.5\n"
    write_source(tmp_path / "raw", "ny_mct", "ny_mct.csv", head + b",2026-10-01,3.1,3.3,3.6\n")
    previous, sources = tmp_path / "external.json", {"external": [spec]}

    def read(root, day):
        out = ext.collect(sources, root, previous, today=day)
        previous.write_text(json.dumps(out))
        return out["sources"]["ny_mct"]

    assert read(tmp_path / "raw", "2026-12-22")["failing_since"] is None
    # GitHub's computers start with no raw files: a source that cannot be read has none at all
    empty = tmp_path / "empty"
    assert read(empty, "2026-12-23")["failing_since"] == "2026-12-23"
    later = read(empty, "2026-12-24")
    assert (later["status"], later["failing_since"], later["series"]) == ("stale", "2026-12-23", ["ny_mct"])
    write_source(tmp_path / "half", "ny_mct", "ny_mct.csv", head)
    assert "ends before" in read(tmp_path / "half", "2026-12-25")["problem"]
    assert read(tmp_path / "raw", "2026-12-26") | {"problem": None} == read(tmp_path / "raw", "2026-12-26")


def test_a_treasury_page_that_is_not_data_does_not_stop_the_run(tmp_path):
    spec = next(s for s in SOURCES["external"] if s["id"] == "treasury_yields")
    write_source(
        tmp_path, "treasury_yields", "daily_treasury_yield_curve_2026.csv", b"<html>maintenance</html>"
    )
    with pytest.raises(ex.FetchError):
        ex.parse(spec, tmp_path)


def test_atlanta_wage_growth_reads_cells_formatted_as_dates_and_leaves_gaps_empty():
    from datetime import datetime as dt
    from datetime import time

    assert ex.excel_number(dt(1900, 1, 5, 2, 24)) == 5.1  # days since 1899-12-31
    assert ex.excel_number(time(12)) == 0.5 and ex.excel_number(4.2) == 4.2 and ex.excel_number(".") is None
    book = io.BytesIO()
    with pd.ExcelWriter(book) as out:
        for sheet, columns in ex.WGT.items():
            rows = [
                ["", *columns],
                ["2025-09-01", *[4.1] * len(columns)],
                ["2025-10-01", *["."] * len(columns)],
                ["2025-11-01", *[dt(1900, 1, 5, 2, 24)] * len(columns)],
            ]
            pd.DataFrame(rows).to_excel(out, sheet_name=sheet, header=False, index=False)
    got = ex.atlanta_wgt(book.getvalue())
    assert len(got) == 81 and got["wgt_overall"] == {"2025-09": {"value": 4.1}, "2025-11": {"value": 5.1}}
    planned = {r["id"] for r in config.load("labor")["indicators"] if r["id"].startswith("wgt")}
    assert set(got) == planned


def test_indeed_is_the_united_states_only_and_in_percent():
    country = (
        b"jobcountry,month,posted_wage_growth_yoy,posted_wage_growth_yoy_3moavg\n"
        b"US,Jan-19,0.035,\nGB,Jan-19,0.05,0.05\nUS,Mar-19,0.04,0.038\n"
    )
    sector = (
        b"jobcountry,sector,month,posted_wage_growth_yoy,posted_wage_growth_yoy_3moavg\n"
        b"US,Cleaning & Sanitation,Mar-19,0.041,0.04\n"
    )
    got = ex.indeed({"country": country, "sector": sector})
    assert got["indeed_overall_monthly"] == {"2019-01": {"value": 3.5}, "2019-03": {"value": 4.0}}
    assert got["indeed_overall_3_month_average"] == {"2019-03": {"value": 3.8}}
    assert got["indeed_cleaning_sanitation_monthly"] == {"2019-03": {"value": 4.1}}
