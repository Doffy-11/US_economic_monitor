"""Bank and Treasury series for Compare inflation measures, with the last good data kept for any source that
fails (docs/METHODS.md, "Federal Reserve Bank and Treasury series").

collect() parses each source's latest files. A source that cannot be read keeps the series of
the last export (data/processed/external.json, display_only.json), marked "stale" with the date it was retrieved
and the problem; one never read before is "missing". Nothing here enters our own calculations.
"""

import json
from pathlib import Path

from pipeline.fetch import external as ex
from pipeline.fetch.common import FetchError


def collect(sources: dict, root: Path, *previous: Path) -> dict:
    """{"sources": {id: {licence, page, retrieved, status, problem, series}},
        "series": {series id: {"source": id, "months": {month: {key: value}}}}}"""
    before: dict = {"sources": {}, "series": {}}
    for path in previous:  # the exported series, and those shown but never offered as a file
        if path.exists():
            last = json.loads(path.read_text())
            before["sources"].update(last["sources"])
            before["series"].update(last["series"])
    out: dict = {"sources": {}, "series": {}}
    for spec in sources.get("external", []):
        base = {"licence": spec["licence"], "page": spec["page"], "publisher": spec["publisher"]}
        try:
            series, retrieved, last_day = ex.parse(spec, root)
            status, problem = "ok", None
        except FetchError as exc:
            old = before["sources"].get(spec["id"])
            if not old or old.get("status") == "missing":
                out["sources"][spec["id"]] = {**base, "retrieved": None, "status": "missing", "problem": str(exc), "series": []}
                continue
            series = {k: before["series"][k]["months"] for k in old["series"] if k in before["series"]}
            retrieved, status, problem, last_day = old["retrieved"], "stale", str(exc), old.get("through")
        out["sources"][spec["id"]] = {**base, "retrieved": retrieved, "status": status, "problem": problem, "series": sorted(series),
                                      "through": last_day, "to_date": to_date(last_day)}
        for key, months in series.items():
            out["series"][key] = {"source": spec["id"], "months": months}
    return out


def to_date(day: str | None) -> bool:
    """Whether a month of daily data is not complete yet: weekdays remain after its last day."""
    if not day:
        return False
    from datetime import date, timedelta
    d = date.fromisoformat(day) + timedelta(days=1)
    while d.month == date.fromisoformat(day).month:
        if d.weekday() < 5:
            return True
        d += timedelta(days=1)
    return False


KEYS = {"3m": 3, "6m": 6, "yy": 12}


def rates(months: dict) -> tuple[dict, str | None]:
    """A series as the table's rates {1, 3, 6, 12: {month: value}}, and whether it is a level
    (an expectation, an index or a contribution, shown in the y/y column with its own units)."""
    out = {1: {}, 3: {}, 6: {}, 12: {}}
    level = any("value" in r for r in months.values())
    for m, r in months.items():
        if level:
            if "value" in r:
                out[12][m] = r["value"]
            continue
        for key, h in KEYS.items():
            if key in r:
                out[h][m] = r[key]
    return out, ("yy" if level else None)
