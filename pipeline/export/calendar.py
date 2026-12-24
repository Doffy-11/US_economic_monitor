"""data/processed/calendar.json: the release dates of config/release_calendar.yaml for the site, with the
FOMC meetings. The site works out what comes next in the reader's browser, so every date is written.

`python -m pipeline.export.calendar` writes it alone, after a change to the file by hand.
"""

import json
from datetime import time
from pathlib import Path

from pipeline import config
from pipeline.due import LATER, NAMES, RELEASED
from pipeline.export.files import write_json

STATEMENT = time(
    14
)  # the FOMC's policy statement, on the second day (config/release_calendar.yaml has the source)


def build(calendar: dict) -> dict:
    """Each release with its dates in order: [last month of the period, day, 1 for a later estimate]."""
    releases = {
        name: {
            **calendar["releases"][name],
            "time": LATER.get(name, RELEASED).strftime("%H:%M"),
            "dates": [
                [r["reference"], r["date"].isoformat(), int(bool(r.get("revision")))]
                for r in sorted(calendar[name], key=lambda r: r["date"])
            ],
        }
        for name in NAMES
    }
    meetings = [
        {
            "start": m["start"].isoformat(),
            "date": m["date"].isoformat(),
            "projections": bool(m.get("projections")),
            "strategy": bool(m.get("strategy")),
        }
        for m in sorted(calendar["fomc"], key=lambda m: m["date"])
    ]
    return {
        "as_of": calendar["checked"].isoformat(),
        "year": calendar["year"],
        "sources": {k: v for k, v in calendar["sources"].items() if k != "bea_file"},
        "releases": releases,
        "fomc": {"page": calendar["sources"]["fomc"], "time": STATEMENT.strftime("%H:%M"), "dates": meetings},
    }


def retrieved(folder: Path) -> dict[str, str]:
    """{outside source: the day it was last read}, for those without a release date. Small enough to be
    committed with every update (pipeline/changed.py), as the files it comes from are not."""
    found = {}
    for part in ("", "labor", "activity"):
        for path in (folder / part / "external.json", folder / part / "display_only.json"):
            if path.exists():
                found |= {
                    name: s["retrieved"]
                    for name, s in json.loads(path.read_text(encoding="utf-8"))["sources"].items()
                }
    return found


def write_calendar(folder: Path) -> bool:
    """Writes data/processed/calendar.json."""
    write_json(
        folder / "calendar.json", {**build(config.load("release_calendar")), "retrieved": retrieved(folder)}
    )
    return True


if __name__ == "__main__":
    write_calendar(config.PROCESSED_DIR)
