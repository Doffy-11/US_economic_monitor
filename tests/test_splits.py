import pytest

from pipeline.measures import splits


def test_derived_index_is_the_weighted_remainder():
    levels = {
        "all": {"a": 100.0, "b": 101.0, "c": None, "d": 103.0},
        "part": {"a": 100.0, "b": 103.0, "c": 104.0, "d": 104.0},
    }
    out = splits.derived(levels, lambda key, month: {"all": 60, "part": 20}[key], "all", "part")
    # (60 x 1% - 20 x 3%) / 40 = 0%
    assert out["b"] == pytest.approx(100.0)
    assert "c" not in out  # never filled
    # across the gap, b to d: (60 x 1.98% - 20 x 0.97%) / 40
    assert out["d"] == pytest.approx(100 * (1 + (60 * (103 / 101 - 1) - 20 * (104 / 103 - 1)) / 40))


def test_chain_starts_at_the_first_weights_and_stops_at_a_missing_one():
    levels = {"all": dict.fromkeys("abcd", 100.0), "part": dict.fromkeys("abcd", 100.0)}
    weights = {"a": None, "b": 50, "c": None, "d": 50}
    out = splits.derived(
        levels, lambda key, month: weights[month] and (60 if key == "all" else 20), "all", "part"
    )
    assert list(out) == ["b", "c"]
