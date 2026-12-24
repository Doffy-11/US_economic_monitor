import re
import sys
from pathlib import Path

import pytest

from pipeline import config, run
from pipeline.monitors import inflation
from pipeline.months import shift
from pipeline.validate import published_changes, structure
from pipeline.validate.published_changes import classify
from pipeline.validate.raw import RawData

SOURCES = config.load("sources")
CATEGORIES = config.load("categories")


def make(levels, published, gaps=None, window=3):
    """One BLS target with a one-month horizon."""
    months = {m: {"value": v, "pct_changes": {1: published.get(m)}, "aspects": {}} for m, v in levels.items()}
    ref = {"source": "bls", "series": "S"}
    target = {"id": "t", "family": "cpi", "horizon": 1, "index": ref, "published": ref}
    spec = {"window_months": window, "tolerance_pp": 0.051, "targets": [target]}
    sources = {"known_gaps": {"cpi": gaps or {}}, "checks": {"published_changes": spec}}
    return published_changes.run(RawData(bls={"S": months}), sources)


LEVELS = {"2025-12": 100.0, "2026-01": 100.2, "2026-02": 100.6, "2026-03": 100.5}
PUBLISHED = {"2026-01": 0.2, "2026-02": 0.4, "2026-03": -0.1}


def test_shift():
    assert shift("2026-01", -1) == "2025-12" and shift("2025-12", 1) == "2026-01"
    assert shift("2026-11", -12) == "2025-11"


def test_matching_changes_pass():
    result = make(LEVELS, PUBLISHED)
    assert result["status"] == "pass" and result["targets"][0]["counts"] == {"pass": 3}


def test_wrong_published_change_fails():
    assert make(LEVELS, {**PUBLISHED, "2026-02": 0.5})["status"] == "fail"


def test_rounding_boundary():
    assert classify(100.25, 100.0, 0.3, False, 0.051)[0] == "pass"
    assert classify(100.24, 100.0, 0.3, False, 0.051)[0] == "fail"


def test_documented_gap_affects_both_changes_that_need_it():
    levels = {**LEVELS, "2026-02": None}
    published = {"2026-01": 0.2}
    result = make(levels, published, {"2026-02": "not published"})
    assert [m["status"] for m in result["targets"][0]["months"]] == [
        "pass",
        "documented_gap",
        "documented_gap",
    ]
    assert result["status"] == "pass"
    assert make(levels, published)["status"] == "fail"  # same gap, not listed


def test_missing_published_figures_fail():
    result = make(LEVELS, {})
    assert result["status"] == "fail" and result["targets"][0]["counts"] == {"missing_published": 3}


def test_short_history_and_no_data_fail():
    assert make(LEVELS, PUBLISHED, window=4)["status"] == "fail"
    assert make({}, {})["status"] == "fail"


def test_all_gaps_is_not_a_pass():
    result = make(
        {"2026-01": None, "2026-02": None}, {}, {m: "x" for m in ("2025-12", "2026-01", "2026-02")}, 2
    )
    assert result["status"] == "fail"


def test_real_config_is_consistent():
    ids = [s["id"] for s in SOURCES["series"]]
    assert len(ids) == len(set(ids))
    assert structure.licences(SOURCES, CATEGORIES)["problems"] == []
    for series in SOURCES["series"]:
        assert {"id", "source", "units", "frequency", "licence"} <= set(series)
    for target in SOURCES["checks"]["published_changes"]["targets"]:
        assert {target["index"]["series"], target["published"]["series"]} <= set(ids)


def test_unconfirmed_licence_and_unknown_series_fail():
    licences = {**SOURCES["licences"], "bls": {"status": "pending", "attribution": "x"}}
    assert structure.licences({**SOURCES, "licences": licences}, CATEGORIES)["status"] == "fail"
    assert structure.licences({**SOURCES, "series": []}, CATEGORIES)["status"] == "fail"


def test_coverage_reports_absent_series():
    sources = {"series": [{"id": "A", "source": "bls"}, {"id": "B", "source": "bea", "table": "T"}]}
    data = RawData(bls={"A": {"2026-01": {"value": 1.0}}}, bea={"T": {"B": {"2026-01": None}}})
    assert structure.coverage(data, sources)["problems"] == ["B: no data in bea downloads"]


def sums(goods, max_weight=0.0):
    index = {
        "weights": {"source": "bea", "table": "W", "id_field": "spending"},
        "aggregates": {
            "all_items": {"spending": "T"},
            "goods": {"spending": "G"},
            "services": {"spending": "V"},
        },
        "groups": {
            "goods": {
                "aggregate": {"plus": ["goods"]},
                "components": [{"spending": "G1"}, {"spending": "G2"}],
                "other": {"max_weight": max_weight},
            },
            "services": {"aggregate": {"plus": ["services"]}, "components": [{"spending": "V"}]},
        },
    }
    table = {"T": 100.0, "G": 40.0, "V": 60.0, "G1": goods, "G2": 10.0}
    data = RawData(bea={"W": {k: {"2026-10": v} for k, v in table.items()}})
    return structure.sums(data, {"checks": {"group_sums": {"tolerance": {"x": 0.01}}}}, {"x": index})


def test_group_sums():
    assert sums(30.0)["status"] == "pass"
    assert sums(29.0)["status"] == "fail"
    assert sums(29.0, max_weight=1.5)["status"] == "pass"
    assert sums(31.0, max_weight=1.5)["status"] == "fail"


@pytest.mark.parametrize("command", ["update", "validate"])
def test_command_exits_non_zero_when_a_check_fails(monkeypatch, tmp_path, command):
    monkeypatch.setattr(config, "ROOT", tmp_path)
    monkeypatch.setattr(config, "RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr(config, "VALIDATION_DIR", tmp_path / "validation")
    monkeypatch.setattr(config, "PROCESSED_DIR", tmp_path / "processed")
    monkeypatch.setattr(config, "load", {"sources": SOURCES, "categories": CATEGORIES, "page": {}}.get)
    monkeypatch.setattr(inflation, "fetch_all", lambda *_: None)
    monkeypatch.setattr(
        run, "without_raw", lambda _: []
    )  # that is another message (test_reliable_updates.py)
    monkeypatch.setattr(sys, "argv", ["run", command])
    assert run.main() == 1
    assert len(list((tmp_path / "validation").glob("*.json"))) == 1


def test_one_monitor_that_fails_does_not_stop_the_others(monkeypatch, tmp_path, capsys):
    ran = []

    class Monitor:
        def __init__(self, name, result):
            self.name, self.result = name, result

        def update(self, refresh):
            ran.append(self.name)
            if isinstance(self.result, Exception):
                raise self.result
            return self.result

    monkeypatch.setattr(config, "VALIDATION_DIR", tmp_path)
    monkeypatch.setattr(config, "PROCESSED_DIR", tmp_path / "processed")
    monkeypatch.setattr(run, "NAMES", {k: k.upper() for k in "abcd"})
    monkeypatch.setattr(
        run,
        "MONITORS",
        {
            "a": Monitor("a", False),
            "b": Monitor("b", True),
            "c": Monitor("c", KeyError("x")),
            "d": Monitor("d", True),
        },
    )
    monkeypatch.setattr(sys, "argv", ["run", "update"])
    assert run.main() == 1
    assert ran == ["a", "b", "c", "d"]
    assert (tmp_path / "updated.txt").read_text() == "B\nD\n"
    assert (tmp_path / "failed.txt").read_text() == "A (a check failed)\nC (the code stopped (KeyError))\n"
    assert "KeyError" in capsys.readouterr().err


def test_every_tolerance_says_how_it_was_chosen():
    """A comment on the line, or directly above it, for each limit in checks."""
    text = (Path(__file__).parents[1] / "config" / "sources.yaml").read_text(encoding="utf-8")
    lines = text[text.index("\nchecks:") : text.index("\nseries:")].splitlines()
    limit = re.compile(r"^\s+(\w*(tolerance|limit|coverage_percent|split_error|main_gap)\w*):")
    found = 0
    for i, line in enumerate(lines):
        if not limit.match(line):
            continue
        found += 1
        # a mapping's own lines and other settings of the same check may stand between
        above = next((x for x in reversed(lines[max(0, i - 4) : i]) if x.strip().startswith("#")), "")
        assert "#" in line or above, line.strip()
    assert found >= 12
