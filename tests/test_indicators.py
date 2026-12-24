"""The indicator lists of the Labor market and Real activity monitors (docs/PLAN.md)."""

import pytest

from pipeline import config


@pytest.mark.parametrize(("name", "count"), [("labor", 233), ("activity", 89)])
def test_every_indicator_has_its_fields_and_the_count_is_the_planned_one(name, count):
    rows = config.load(name)["indicators"]
    assert len(rows) == count == len({r["id"] for r in rows}) == len({(r["group"], r["name"]) for r in rows})
    for r in rows:
        assert (
            r["name"]
            and r["group"]
            and r["publisher"]
            and r["status"] in ("planned", "live")
            or (r["status"] == "left_out" and r["why"])
        ), r
