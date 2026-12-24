import csv
import json
import tarfile
from datetime import UTC, date, datetime

import pytest
import requests

from pipeline import archive, config, run
from pipeline.export.revisions import append_log, revisions
from pipeline.fetch import bls, common, fed_csv
from pipeline.fetch.common import FetchError, RawStore
from pipeline.measures import trimmed
from pipeline.monitors import inflation
from pipeline.validate import published_changes
from pipeline.validate.raw import RawData, load


def test_weighted_median():
    assert trimmed.weighted_median([(3, 10), (1, 45), (2, 45)]) == 2
    assert trimmed.weighted_median([(1, 50), (9, 50)]) == 1


def test_trimmed_mean_splits_components_on_the_cut():
    pairs = [(10.0, 25), (0.0, 25), (2.0, 25), (4.0, 25)]
    assert trimmed.trimmed_mean(pairs, 25, 25) == pytest.approx(3.0)
    assert trimmed.trimmed_mean(pairs, 0, 0) == pytest.approx(4.0)
    # keeps 15 of the 0.0 item and 15 of the 10.0 item
    assert trimmed.trimmed_mean(pairs, 10, 10) == pytest.approx((50 + 100 + 150) / 80)


def test_horizons_compound_and_need_every_month():
    monthly = {f"2026-{m:02d}": 1.0 for m in range(1, 8) if m != 2}
    rates = trimmed.horizons(monthly)
    assert rates["2026-07"][3] == pytest.approx((1.01**12 - 1) * 100)
    assert rates["2026-07"][6] is None and rates["2026-07"][12] is None


def test_region_shares_are_recovered():
    months = ["2025-12"] + [f"2026-{m:02d}" for m in range(1, 7)]
    regions = [{m: 100 + r * i + (i * r) ** 2 / 50 for i, m in enumerate(months)} for r in (1, 2, 3)]
    national = {m: 0.2 * regions[0][m] + 0.3 * regions[1][m] + 0.5 * regions[2][m] for m in months}
    shares, error = trimmed.region_shares(national, regions)
    assert shares[2026][0] == "2025-12" and shares[2026][1] == pytest.approx([0.2, 0.3, 0.5])
    assert error < 1e-9
    few = {m: national[m] for m in months[:3]}
    assert trimmed.region_shares(few, regions) == ({}, 0.0)


def cpi_case(item_gaps):
    """Items A and B, and rent in two regions. March was never published; nor was B in April."""
    months = ["2025-12"] + [f"2026-{m:02d}" for m in range(1, 7)]

    def rows(pace, weight, missing=()):
        return {
            m: {
                "value": None if m in ("2026-03", *missing) else 100 * (1 + pace / 100) ** i,
                "aspects": {} if m in ("2026-03", "2026-04") else {"RI": str(weight)},
            }
            for i, m in enumerate(months)
        }

    series = {
        "T": rows(1, 100),
        "A": rows(0.5, 40),
        "B": rows(3, 20, ("2026-04",)),
        "N": rows(1, 40),
        "R1": rows(1, 0),
        "R2": rows(1, 0),
    }
    index = {
        "weights": {"aspect": "RI"},
        "aggregates": {"all_items": {"nsa": "T"}},
        "underlying": {
            "trims": {"median": None, "trimmed_mean": [0, 0]},
            "split": {"national": "N", "regions": [{"nsa": "R1"}, {"nsa": "R2"}]},
            "components": [{"nsa": "A", "sa": None}, {"nsa": "B", "sa": None}],
        },
    }
    return trimmed.cpi(RawData(bls=series), index, {"2026-03": "never published"}, item_gaps)


def test_cpi_gap_rules():
    series, info = cpi_case([{"series": ["B"], "months": ["2026-04"], "name": "item B"}])
    mean = series["trimmed_mean"]
    assert mean["2026-02"] == pytest.approx(0.4 * 0.5 + 0.2 * 3 + 0.4 * 1)
    assert mean["2026-03"] == mean["2026-04"]  # monthly pace of the two-month change
    assert info["notes"]["2026-03"] == "average of 2 months; excludes item B, not published"
    assert info["notes"]["2026-05"] == "excludes item B, not published"
    assert set(info["notes"]) == {"2026-03", "2026-04", "2026-05"}
    assert all(v == pytest.approx(100, abs=1) for v in info["coverage"].values())


def test_unlisted_item_gap_shows_up_as_lost_coverage():
    _, info = cpi_case([])
    assert info["coverage"]["2026-05"] == pytest.approx(80)
    sources = {"checks": {"underlying": {"coverage_percent": {"cpi": [98, 101]}, "split_error": 1e-5}}}
    assert trimmed.check({"cpi": info}, sources)["status"] == "fail"


def test_pce_weights_average_two_shares():
    data = RawData(
        bea={
            "U20404": {
                "T": {"2026-01": 1.0, "2026-02": 1.0},
                "A": {"2026-01": 1.0, "2026-02": 2.0},
                "B": {"2026-01": 1.0, "2026-02": 1.0},
            },
            "U20405": {
                "TS": {"2026-01": 100.0, "2026-02": 1.0},
                "AS": {"2026-01": 50.0, "2026-02": 60.0},
                "BS": {"2026-01": 50.0, "2026-02": 70.0},
            },
        }
    )
    index = {
        "weights": {"table": "U20405"},
        "aggregates": {"all_items": {"price": "T", "spending": "TS"}},
        "underlying": {
            "trims": {"all": [0, 0]},
            "components": [{"price": "A", "spending": "AS"}, {"price": "B", "spending": "BS"}],
        },
    }
    series, info = trimmed.pce(data, index)
    # A: share 50/100 at old quantities, 30/100 at new quantities and old prices
    assert series["all"]["2026-02"] == pytest.approx(40.0)
    assert info["coverage"]["2026-02"] == pytest.approx(100)


def test_earlier_prints_are_found_but_do_not_matter_to_the_check():
    aspects = {
        "Historical reference to 1 month % change": "L-Jan. 2026",
        "1 month % change prior to the current month": "0.5",
    }
    levels = {"2025-12": 100.0, "2026-01": 100.4, "2026-02": 101.0}
    printed = {"2026-01": 0.4, "2026-02": 0.6}
    rows = {m: {"value": v, "pct_changes": {1: printed.get(m)}, "aspects": {}} for m, v in levels.items()}
    rows["2026-02"]["aspects"] = aspects
    ref = {"source": "bls", "series": "S"}
    target = {"id": "t", "family": "cpi", "horizon": 1, "index": ref, "published": ref}
    sources = {
        "known_gaps": {"cpi": {}},
        "checks": {"published_changes": {"window_months": 2, "tolerance_pp": 0.051, "targets": [target]}},
    }
    data = RawData(bls={"S": rows})
    assert published_changes.earlier_prints(data, sources) == [["S 1-month change", "2026-01", 0.5, 0.4]]
    assert published_changes.run(data, sources)["status"] == "pass"


# --- revision log


def test_revisions_ignore_new_months():
    old = {("A", "2026-01"): "1.0", ("A", "2026-02"): "2.0", ("B", "2026-01"): "3.0"}
    old[("GONE", "2026-01")] = "4.0"  # no longer exported: not a revision
    rows = [["A", "2026-01", 1.0], ["A", "2026-02", 2.5], ["A", "2026-03", 9.0], ["B", "2026-02", 3.1]]
    assert revisions(old, rows, "2026-12-20") == [
        ["2026-12-20", "revision", "A", "2026-02", "2.0", "2.5"],
        ["2026-12-20", "revision", "B", "2026-01", "3.0", ""],
    ]


def test_log_appends_and_does_not_repeat_earlier_prints(tmp_path):
    log = tmp_path / "revisions.csv"
    early = ["2026-12-20", "earlier_print", "S", "2025-01", 0.5, 0.4]
    assert append_log(log, [early]) == 1
    later = [["2027-01-13", *early[1:]], ["2027-01-13", "revision", "S", "2025-01", "1", "2"]]
    assert append_log(log, later) == 1
    assert len(list(csv.reader(log.open()))) == 3


# --- archive and internal data


def test_archive_lists_new_files_once_and_detects_edits(tmp_path):
    raw, manifest, out = tmp_path / "raw", tmp_path / "manifest.csv", tmp_path / "archive"
    path = RawStore(raw, "bea", date(2026, 12, 20)).save("T1", {}, b"{}")
    made = archive.build(raw, manifest, out, "raw-1", {"bea"})
    [((name, _), row)] = archive.read_manifest(manifest).items()
    assert name == path.relative_to(raw).as_posix() and row["source"] == "bea"
    assert row["retrieved"] == "2026-12-20" and row["sha256"] == archive.sha256(path)
    with tarfile.open(made) as tar:
        assert sorted(tar.getnames()) == sorted([name, name.replace(".json", ".meta")])
    assert archive.build(raw, manifest, out, "raw-2", {"bea"}) is None
    # another computer downloads the same table the same day: a second row, not an edit
    other = RawStore(tmp_path / "raw2", "bea", date(2026, 12, 20)).save("T1", {}, b"{ }")
    assert archive.build(tmp_path / "raw2", manifest, out, "raw-2", {"bea"}) and other.name == path.name
    assert [r["file"] for r in archive.read_manifest(manifest).values()] == [name, name]
    path.write_bytes(b"edited")
    with pytest.raises(SystemExit, match="changed"):
        archive.build(raw, manifest, out, "raw-3", {"bea"})


def test_internal_data_stays_out_of_git_and_archives():
    ignored = (config.ROOT / ".gitignore").read_text().split()
    assert {"data/raw/", "data/internal/", "data/archive/"} <= set(ignored)
    assert config.RAW_DIR not in config.INTERNAL_DIR.parents
    sources = config.load("sources")
    assert sources["internal_comparison"]["cleveland_fed"]["display"] is False
    assert {s["source"] for s in sources["series"]} == {"bls", "bea"}


def test_fed_csv_parse_and_gaps():
    item = {"date": "date", "column": "chg", "to_percent": 100}
    values = fed_csv.parse(
        b"\xef\xbb\xbfdate ,chg\r\n1/1/2026,0.002\r\n2/1/2026,0.003\r\n3/1/2026,NaN\r\n", item
    )
    assert values == pytest.approx({"2026-01": 0.2, "2026-02": 0.3})
    size = fed_csv.gaps({"2026-01": 0.3, "2026-02": 0.1, "2026-03": 1.0}, values)
    assert size["months"] == 2 and size["mean"] == -0.05
    assert size["mean_absolute"] == 0.15 and size["largest_absolute"] == 0.2
    with pytest.raises(FetchError):
        fed_csv.parse(b"<html>moved</html>", item)


def test_comparison_failure_does_not_stop_a_run(monkeypatch):
    def broken(*_):
        raise FetchError("down")

    monkeypatch.setattr(fed_csv, "fetch", broken)
    result = inflation.compare(config.load("sources"), {}, False, False)
    assert result["status"] == "skipped" and result["problems"] == ["down"]


def test_comparison_catches_a_sudden_break(monkeypatch):
    sources = {
        "internal_comparison": {"cleveland_fed": {}},
        "checks": {"comparison": {"tolerance_pp": {"x": {"monthly_change": 0.1, "change_12m": 0.5}}}},
    }
    theirs = {f"2025-{m:02d}": 0.2 for m in range(1, 13)}
    monkeypatch.setattr(fed_csv, "fetch", lambda *_: {"x": theirs})

    def status(ours):
        return inflation.compare(sources, {"cpi": {"series": {"x": ours}}}, False, False)["status"]

    assert status(theirs) == "pass"
    assert status({**theirs, "2025-12": 0.35}) == "fail"
    assert status({}) == "fail"


def test_comparison_offline_needs_saved_data(tmp_path):
    spec = config.load("sources")["internal_comparison"]["cleveland_fed"]
    with pytest.raises(FetchError, match="no saved"):
        fed_csv.fetch(spec, RawStore(tmp_path, "cleveland_fed"), offline=True)


# --- loader order and keys in logs


def test_newest_download_wins_on_the_same_day(tmp_path):
    store = RawStore(tmp_path, "bls", date(2026, 12, 20))
    paths = []
    for value in ("1.0", "2.0"):
        row = {"year": "2026", "period": "M11", "value": value}
        body = {"Results": {"series": [{"seriesID": "S", "data": [row]}]}}
        paths.append(store.save("timeseries", {"v": value}, json.dumps(body).encode()))
    for first, second in (paths, paths[::-1]):  # whatever the file names sort to
        for path, hour in ((first, 8), (second, 9)):
            meta = path.with_suffix(".meta")
            stamp = datetime(2026, 12, 20, hour, tzinfo=UTC).isoformat()
            meta.write_text(json.dumps({"retrieved_at": stamp}))
        expected = 1.0 if second is paths[0] else 2.0
        assert load(tmp_path).bls["S"]["2026-11"]["value"] == expected


def test_keys_echoed_by_the_server_never_reach_the_log(monkeypatch, tmp_path, capsys):
    key = "SECRET-KEY-123"
    monkeypatch.setenv("BLS_API_KEY", key)
    body = json.dumps({"status": "REQUEST_NOT_PROCESSED", "message": [f"The key:{key} is invalid"]})
    response = requests.Response()
    response.status_code, response._content = 200, body.encode()
    monkeypatch.setattr(requests, "request", lambda *_, **__: response)
    settings = config.load("sources")["sources"]["bls"]
    with pytest.raises(FetchError, match="invalid") as error:
        bls.fetch(settings, ["S"], RawStore(tmp_path, "bls"), key)
    assert key not in str(error.value)
    try:
        raise ValueError(f"https://x.test/?UserID={key}")
    except ValueError as exc:
        run.print_crash(type(exc), exc, exc.__traceback__)
    printed = capsys.readouterr().err
    assert "ValueError" in printed and key not in printed
    assert common.redact_all(f"a {key.lower()} b") == "a REDACTED b"


def test_release_calendar_covers_the_year():
    calendar = config.load("release_calendar")
    for index in ("cpi", "pce"):
        rows = [r for r in calendar[index] if r["date"].year == calendar["year"]]
        assert [r["date"].month for r in rows] == list(range(1, 13))
        for row in rows:
            assert row["date"].year == calendar["year"] and row["date"].weekday() < 5
            assert row["reference"] == published_changes.shift(f"{row['date']:%Y-%m}", -1)
