"""Real activity: the outside files, the estimates that count, and what is written (docs/METHODS.md, "Real
activity")."""

import io
import json
import zipfile
from datetime import datetime

import openpyxl
import pytest

from pipeline import config
from pipeline.fetch import external
from pipeline.fetch.bls import FetchError
from pipeline.measures import activity
from pipeline.validate import activity as checks

CFG = config.load("activity")
FOLDER = config.ROOT / "data" / "processed" / "activity"


def book(sheets: dict) -> bytes:
    out = openpyxl.Workbook()
    out.remove(out.active)
    for name, rows in sheets.items():
        sheet = out.create_sheet(name)
        for r in rows:
            sheet.append(r)
    body = io.BytesIO()
    out.save(body)
    return body.getvalue()


def test_gdpnow_reads_three_sheets_and_nothing_else():
    day = datetime
    head = ["Forecast Date", "Quarter being forecasted", "GDP Nowcast", "Blue Chip consensus"]
    sheets = {
        "TrackingDeepArchives": [head, [day(2011, 10, 20), day(2011, 9, 30), 3.2, 9.9]],
        "TrackingArchives": [
            head,
            [day(2026, 10, 27), day(2026, 9, 30), 3.5, 9.9],
            [day(2026, 10, 28), day(2026, 9, 30), None, 9.9],
        ],
        "CurrentQtrEvolution": [
            ["Date", "Release", "GDP*", None, "Date", "Release", "GDP*"],
            [day(2026, 10, 30), "Initial GDPNow 26:Q4 forecast", 2.0, None, day(2026, 12, 1), "ISM", 1.4],
        ],
    }
    found = external.gdpnow(book(sheets))
    assert found == {
        "gdpnow:2011-09": {"2011-10-20": {"value": 3.2}},
        "gdpnow:2026-09": {"2026-10-27": {"value": 3.5}},
        "gdpnow:2026-12": {"2026-10-30": {"value": 2.0}, "2026-12-01": {"value": 1.4}},
    }
    sheets["CurrentQtrEvolution"][0][2] = "Consensus"
    with pytest.raises(FetchError):
        external.gdpnow(book(sheets))


def test_retail_sales_are_the_adjusted_total_in_dollars():
    lines = [
        "CATEGORIES",
        "cat_idx,cat_code,cat_desc,cat_indent",
        '1,44X72,"Retail Trade and Food Services",0',
        "2,44000,Retail,0",
        "",
        "DATA TYPES",
        "dt_idx,dt_code,dt_desc,dt_unit",
        "1,SM,Sales,MLN$",
        "2,MPCSM,Change,PCT",
        "",
        "GEO LEVELS",
        "geo_idx,geo_code,geo_desc",
        "1,US,U.S. Total",
        "",
        "TIME PERIODS",
        "per_idx,per_name",
        "1,Oct-2026",
        "2,Nov-2026",
        "",
        "DATA",
        "per_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val",
        "1,1,1,0,1,1,700",
        "2,1,1,0,1,1,710",
        "2,1,1,0,1,0,999",
        "2,2,1,0,1,1,600",
        "2,1,2,0,1,1,1.4",
        "2,1,1,1,1,1,0.5",
    ]
    body = io.BytesIO()
    with zipfile.ZipFile(body, "w") as z:
        z.writestr("MARTS-mf.csv", "\n".join(lines))
    assert external.census_retail(body.getvalue()) == {
        "census_retail": {"2026-10": {"value": 700.0}, "2026-11": {"value": 710.0}}
    }


def test_the_last_estimate_is_one_made_before_the_day_of_beas_first():
    path = lambda **days: {"months": {d.replace("_", "-")[1:]: {"value": v} for d, v in days.items()}}
    outside = {
        "series": {
            "bea_first": {
                "months": {
                    "2026-06": {"value": 1.5, "day": "2026-07-30"},
                    "2026-09": {"value": 3.4, "day": "2026-10-29"},
                }
            },
            "ny_nowcast:2026-06": path(d2026_07_24=2.0),
            "ny_nowcast:2026-09": path(d2026_10_23=2.5, d2026_10_29=3.3, d2026_10_30=3.4),
            "ny_nowcast:2026-12": path(d2026_12_11=2.9, d2026_12_18=3.0),
        }
    }
    found = activity.nowcasts(outside, {"ny_nowcast": {"2026-06": "not published"}})
    assert found["quarter"] == "2026-12"
    assert found["last"]["ny_nowcast"] == {
        "2026-09": {"day": "2026-10-23", "value": 2.5}
    }  # one of the day itself comes too late
    assert found["now"]["ny_nowcast"] == {"2026-12": {"2026-12-11": 2.9, "2026-12-18": 3.0}}


def test_a_month_without_a_cpi_has_no_real_sales():
    assert activity.ratio(
        {"2025-09": 200.0, "2025-10": 210.0, "2025-11": 220.0}, {"2025-09": 100.0, "2025-11": 110.0}
    ) == {"2025-09": 200.0, "2025-11": 200.0}


def test_growth_and_sums_further_off_than_beas_rounding_stop_the_export():
    quarters = [f"{y}Q{q}" for y in (2024, 2025, 2026) for q in (1, 2, 3, 4)]
    cfg = {
        "first_month": "2025-01",
        "components": [
            {"line": 1, "name": "Real GDP"},
            {"line": 2, "name": "A"},
            {"line": 3, "name": "B", "signs": True},
        ],
        "splits": {"one": [{"name": "A", "lines": [2]}, {"name": "B", "lines": [3]}]},
    }
    level = {q: 100 * 1.01**i for i, q in enumerate(quarters)}
    lines = {1: ("G", "GDP"), 2: ("A", "A"), 3: ("B", "B")}
    table = lambda **data: {"lines": lines, "data": data}
    flat = lambda v: dict.fromkeys(quarters, v)
    bea = {
        "T10101": table(G=flat(4.1), A=flat(4.1)),
        "T10102": table(G=flat(4.1), A=flat(5.0), B=flat(-0.92)),
        "T10103": table(A=level),
        "T11706": {"data": {"A191RX": level}},
    }
    limits = {"window_quarters": 4, "percent": 0.055, "growth_rounding": 0.05, "contribution_rounding": 0.005}
    found = activity.gdp(cfg, bea)
    assert found["rows"][3]["q"] == {} and found["rows"][2]["q"]["2026-12"] == pytest.approx(4.060401)
    assert [f(cfg, bea, found, limits)["status"] for f in (checks.growth, checks.sums)] == ["pass", "pass"]
    bea["T10101"]["data"]["A"] = flat(4.2)
    bea["T10102"]["data"]["B"] = flat(-0.7)
    found = activity.gdp(cfg, bea)
    assert [f(cfg, bea, found, limits)["status"] for f in (checks.growth, checks.sums)] == ["fail", "fail"]


def test_gdpnow_is_written_to_display_only_alone():
    names = {f.name: f.read_text(encoding="utf-8") for f in FOLDER.iterdir()}
    only = json.loads(names.pop("display_only.json"))
    values = [str(v) for _, v in only["nowcasts"]["gdpnow"]["last"].values() if len(str(v)) > 8]
    assert len(values) > 20
    for name, text in names.items():
        assert not any(v in text for v in values), name


def test_what_is_live_is_what_the_table_holds():
    table = json.loads((FOLDER / "compare.json").read_text(encoding="utf-8"))
    only = json.loads((FOLDER / "display_only.json").read_text(encoding="utf-8"))
    shown = {
        r["id"]
        for g in [*table["groups"], *({"rows": r} for r in only["groups"].values())]
        for r in g["rows"]
    }
    assert shown == {r["id"] for r in CFG["indicators"] if r["status"] == "live"}
    assert all(r.get("why") for r in CFG["indicators"] if r["status"] == "left_out")


def zipped(rows, codes):
    """One of the Census Bureau's files, with the parts the parser reads. rows: [(category, type, "Oct-2026",
    value)]"""
    import io
    import zipfile

    cats, types, periods = (list(dict.fromkeys(r[i] for r in rows)) for i in range(3))
    text = "CATEGORIES\ncat_idx,cat_code,cat_desc,cat_indent\n" + "".join(
        f"{i + 1},{c},x,0\n" for i, c in enumerate(cats)
    )
    text += "DATA TYPES\ndt_idx,dt_code,dt_desc,dt_unit\n" + "".join(
        f"{i + 1},{c},x,K\n" for i, c in enumerate(types)
    )
    text += (
        "GEO LEVELS\ngeo_idx,geo_code,geo_desc\n1,US,United States\n"
        + "TIME PERIODS\nper_idx,per_name\n"
        + "".join(f"{i + 1},{p}\n" for i, p in enumerate(periods))
    )
    text += "DATA\nper_idx,cat_idx,dt_idx,geo_idx,is_adj,val\n" + "".join(
        f"{periods.index(p) + 1},{cats.index(c) + 1},{types.index(t) + 1},1,1,{v}\n" for c, t, p, v in rows
    )
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr(f"{codes}-mf.csv", text)
    return out.getvalue()


def test_the_advance_report_gives_the_newest_month_and_the_one_before_until_the_full_report():
    from pipeline.fetch.external import M3, census_m3

    full = [(c, t, p, v) for c, t in M3.values() for p, v in (("Sep-2026", 90), ("Oct-2026", 100))]
    durable = [("MDM", "NO", "Sep-2026", 91), ("MDM", "NO", "Oct-2026", 99), ("MDM", "NO", "Nov-2026", 98)]
    found = census_m3({"full": zipped(full, "M3"), "advance": zipped(durable, "M3ADV")})
    assert found["census_m3_orders_durable"] == {
        "2026-09": {"value": 90},
        "2026-10": {"value": 99},
        "2026-11": {"value": 98, "preliminary": 1},
    }
    assert max(found["census_m3_orders_total"]) == "2026-10"
    full += [(c, t, "Nov-2026", 97) for c, t in M3.values()]
    found = census_m3({"full": zipped(full, "M3"), "advance": zipped(durable, "M3ADV")})
    assert found["census_m3_orders_durable"] == {
        "2026-09": {"value": 90},
        "2026-10": {"value": 100},
        "2026-11": {"value": 97},
    }


def test_changes_further_off_than_the_published_ones_stop_the_export():
    cfg = {
        "bls": {"productivity": {"P": ["Q", "Y"]}},
        "indicators": [
            {"id": "p", "status": "live", "release": "productivity", "from": ["P"], "unit": "real"},
            {"id": "ip", "status": "live", "release": "ip", "from": ["ip_total"], "unit": "real"},
        ],
    }
    limits = {"window_quarters": 24, "productivity": 0.055, "industrial_production": 0.051}
    outside = {"series": {"check_ip_total": {"months": {"2026-11": {"value": -0.1, "yy": 1.8}}}}}
    values = {
        "p": {"d3": {"2026-09": 4.93}, "d12": {"2026-09": 2.4}},
        "ip": {"d1": {"2026-11": -0.12}, "d12": {"2026-11": 1.84}},
    }
    bls = {"Q": {"2026-09": 4.9}, "Y": {"2026-09": 2.4}}
    assert [r["status"] for r in checks.published_changes(cfg, bls, values, outside, limits)] == [
        "pass",
        "pass",
    ]
    values["p"]["d12"]["2026-09"] = 2.5
    values["ip"]["d1"]["2026-11"] = 0.0
    assert [r["status"] for r in checks.published_changes(cfg, bls, values, outside, limits)] == [
        "fail",
        "fail",
    ]
