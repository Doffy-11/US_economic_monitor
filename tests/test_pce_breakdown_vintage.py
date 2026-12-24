"""October 2026 check values, tied to BEA's 25 Nov 2026 release.

The values were read from BEA's website for that release: a cross-check, never data. The test
reads the raw downloads of that vintage (retrieved after 25 Nov and before the next release on
23 Dec 2026), so later releases and revisions cannot break it. Raw data are not committed, so
the test skips where those downloads are absent (`make raw ALL=1` brings them).
"""

import json
from pathlib import Path

import pytest

from pipeline import config
from pipeline.fetch import bea
from pipeline.measures import pce_breakdown as pb
from pipeline.validate.raw import RawData

RELEASE, NEXT = "2026-11-25", "2026-12-23"
YY = {1: 3.84, 374: 3.26, 73: 1.92, 371: 22.45, 375: 2.35, 153: 3.30, "xh": 3.64, 172: 2.65}
SHARE_2025 = {73: 7.3, 371: 3.7, 375: 21.8, 153: 15.9, "xh": 51.3}
# From yearly averages, so monthly averages may differ a little (energy most)
PUBLISHED_ONLY = {376: 3.56, 377: 3.87, 402: 3.18}  # lines that are not rows of the page


def vintage() -> RawData | None:
    folders = sorted(p for p in (config.RAW_DIR / "bea").glob("*") if RELEASE <= p.name < NEXT)
    for folder in reversed(folders):
        files = {t: next(folder.glob(f"{t}_*.json"), None) for t in ("U20404", "U20405")}
        if all(files.values()):
            data = RawData()
            for table, path in files.items():
                payload = json.loads(Path(path).read_bytes())
                data.bea[table], data.bea_lines[table] = bea.parse(payload), bea.lines(payload)
            return data
    return None


DATA = vintage()
pytestmark = pytest.mark.skipif(
    DATA is None, reason="no BEA files of the 25 Nov 2026 release here: make raw ALL=1"
)


@pytest.fixture(scope="module")
def rows():
    result = pb.compute(DATA, config.load("categories"))
    assert result["as_of"] == "2026-10"
    return {r["id"]: r for r in result["rows"]}


def test_october_2026_rates(rows):
    for node, value in YY.items():
        assert round(rows[node]["latest"]["yy"], 2) == pytest.approx(value, abs=0.005), node


def test_published_lines_not_on_the_page():
    for line, value in PUBLISHED_ONLY.items():
        series = DATA.bea["U20404"][DATA.bea_lines["U20404"][line][0]]
        assert round((series["2026-10"] / series["2025-10"] - 1) * 100, 2) == pytest.approx(
            value, abs=0.005
        ), line


def test_2025_shares(rows):
    for node, value in SHARE_2025.items():
        assert rows[node]["share_year"][2025] == pytest.approx(value, abs=0.05), node


def test_adding_the_parts_back(rows):
    # Contributions are shares of PCE; divided by the parent's own share they re-add its rate.
    for parent, parts, gap in (
        (1, [73, 371, 374], 0.02),
        (374, [375, 153, "xh"], 0.02),
        (371, [113, 169], 0.1),
    ):
        share = rows[parent]["contribution"]["yy"] / rows[parent]["latest"]["yy"]
        readded = sum(rows[p]["contribution"]["yy"] for p in parts) / share
        assert readded == pytest.approx(rows[parent]["latest"]["yy"], abs=gap), parent


def test_a_change_worked_out_by_hand(rows):
    # November 2025 to October 2026, y/y contributions, from BEA's raw tables (docs/METHODS.md)
    hand = {73: -0.002, 371: 0.659, 375: 0.218, 153: 0, "xh": 0.269, 1: 1.134}

    def contribution(row, month, start):
        return row["share_history"][start] * row["history"]["yy"][month] / 100

    for node, value in hand.items():
        moved = contribution(rows[node], "2026-10", "2025-10") - contribution(
            rows[node], "2025-11", "2024-11"
        )
        assert moved == pytest.approx(value, abs=0.0006), node
