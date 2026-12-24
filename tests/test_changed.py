import json

from pipeline import changed, config


def test_run_stamps_are_ignored_and_data_is_not():
    old = json.dumps(
        {"generated": "2026-12-22T10:00:00+00:00", "inputs": [{"retrieved": "2026-12-22"}], "rows": [1, 2]}
    )
    same = json.dumps(
        {"generated": "2026-12-23T10:00:00+00:00", "inputs": [{"retrieved": "2026-12-23"}], "rows": [1, 2]}
    )
    new = json.dumps({"generated": "2026-12-23T10:00:00+00:00", "inputs": [], "rows": [1, 3]})
    f = "data/processed/x.json"
    assert changed.comparable(f, old) == changed.comparable(f, same)
    assert changed.comparable(f, old) != changed.comparable(f, new)
    assert changed.comparable("data/processed/x.csv", "a,b\n1,2\n") != changed.comparable(
        "data/processed/x.csv", "a,b\n1,3\n"
    )
    assert changed.comparable(f, None) is None


def test_noise_below_the_published_precision_is_no_change():
    assert changed.same({"a": [1.23456789, None]}, {"a": [1.23456788, None]})
    assert not changed.same({"a": [1.2345]}, {"a": [1.2346]}) and not changed.same([1], [None])
    assert changed.same("x,1.00000001\ny,2\n", "x,1.0\ny,2\n")
    assert not changed.same("x,1.01\n", "x,1.0\n") and not changed.same("2026-11", "2026-12")


def test_only_files_with_changed_data_count(tmp_path):
    import subprocess

    def git(*args):
        subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True)

    git("init", "-q")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    (tmp_path / "data" / "processed").mkdir(parents=True)
    (tmp_path / "data" / "validation").mkdir(parents=True)
    page = tmp_path / "data" / "processed" / "a.json"
    page.write_text(json.dumps({"generated": "2026-12-22", "rows": [1]}))
    (tmp_path / "data" / "validation" / "revisions.csv").write_text("logged\n")
    git("add", ".")
    git("commit", "-qm", "x")
    assert changed.changed_files(tmp_path) == []
    page.write_text(json.dumps({"generated": "2026-12-23", "rows": [1]}))  # a new run, same data
    assert changed.changed_files(tmp_path) == []
    page.write_text(json.dumps({"generated": "2026-12-23", "rows": [2]}))
    assert changed.changed_files(tmp_path) == ["data/processed/a.json"]
    (tmp_path / "data" / "processed" / "b.csv").write_text("x\n")  # a new file
    assert changed.changed_files(tmp_path) == ["data/processed/a.json", "data/processed/b.csv"]


def test_the_comparison_rows_are_read_as_the_export_writes_them():
    # the automatic runs of 23 December 2026 stopped here: the rows hold `rate`, not `latest`
    rows = changed.own_rows((config.ROOT / changed.TABLE).read_text(encoding="utf-8"))
    assert {"pce", "core", "cpi"} <= rows.keys() and "yy" in rows["pce"] and "as_of" in rows["pce"]
    assert "ny_mct" not in rows and changed.own_rows(None) == {}
