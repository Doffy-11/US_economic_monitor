"""Build a chart: the exported indexes are the published ones, and reproduce every exported rate."""

import json

import pytest

from pipeline import config

PROCESSED = config.ROOT / "data" / "processed"


def read(name):
    return json.loads((PROCESSED / name).read_text())


def test_every_breakdown_row_has_an_index_and_an_alias_points_to_a_measure():
    chart, tree, measures = (
        read("chart_series.json"),
        read("pce_breakdown.json"),
        read("pce_alternatives.json"),
    )
    ids = {r["id"] for g in measures["groups"] for r in g["rows"]}
    assert set(chart["alias"].values()) <= ids
    for row in tree["rows"]:
        assert chart["alias"].get(row["id"], f"pce-{row['id']}") in chart["rows"], row["name"]


def months_from(start, count):
    year, month = map(int, start.split("-"))
    return [f"{year + (month - 1 + i) // 12}-{(month - 1 + i) % 12 + 1:02d}" for i in range(count)]


def test_the_indexes_reproduce_the_exported_pce_rates():
    chart, tree = read("chart_series.json"), read("pce_breakdown_history.json")
    compared = 0
    for row, rates in tree["rows"].items():
        got = chart["rows"][chart["alias"].get(row, f"pce-{row}")]
        level = dict(zip(months_from(got["from"], len(got["level"])), got["level"]))
        for key, horizon in (("mm", 1), ("3m", 3), ("6m", 6), ("yy", 12)):
            for i, month in enumerate(tree["months"]):
                then = (
                    months_from(tree["months"][0], len(tree["months"]))[i - horizon] if i >= horizon else None
                )
                now, before, value = level.get(month), level.get(then), rates[key][i]
                if None in (now, before, value):
                    continue
                power = 1 if horizon in (1, 12) else 12 / horizon
                assert ((now / before) ** power - 1) * 100 == pytest.approx(value, abs=2e-5), (
                    row,
                    key,
                    month,
                )
                compared += 1
    assert compared > 100_000


def test_no_bank_series_or_statistic_has_an_index():
    chart, measures = read("chart_series.json"), read("pce_alternatives.json")
    for g in measures["groups"]:
        for r in g["rows"]:
            if r.get("publisher") or r["id"] in ("median", "trimmed", "cpi_median", "cpi_trimmed"):
                assert r["id"] not in chart["rows"], r["id"]
