import json

from pipeline import changed


def test_run_stamps_are_ignored_and_data_is_not():
    old = json.dumps({"generated": "2026-12-22T10:00:00+00:00", "inputs": [{"retrieved": "2026-12-22"}], "rows": [1, 2]})
    same = json.dumps({"generated": "2026-12-23T10:00:00+00:00", "inputs": [{"retrieved": "2026-12-23"}], "rows": [1, 2]})
    new = json.dumps({"generated": "2026-12-23T10:00:00+00:00", "inputs": [], "rows": [1, 3]})
    f = "data/processed/x.json"
    assert changed.comparable(f, old) == changed.comparable(f, same)
    assert changed.comparable(f, old) != changed.comparable(f, new)
    assert changed.comparable("data/processed/x.csv", "a,b\n1,2\n") != changed.comparable("data/processed/x.csv", "a,b\n1,3\n")
    assert changed.comparable(f, None) is None


def test_the_committed_outputs_are_unchanged():
    # the working tree holds the committed outputs: nothing to commit
    assert changed.changed_files() == []
