"""Bank and Treasury series for Compare inflation measures, with the last good data kept for any source that
fails (docs/METHODS.md, "Federal Reserve Bank and Treasury series").

collect() parses each source's latest files. A source that cannot be read keeps the series of
the last export (data/processed/external.json, display_only.json), marked "stale" with the date it was retrieved
the problem and the day it first failed; one never read before is "missing". A file that ends before the
last good data, or lacks a series, is a failed read too (half a download, for example). Nothing here enters our own calculations.
"""

import json
from datetime import datetime
from pathlib import Path

from pipeline.fetch import external as ex
from pipeline.fetch.common import EASTERN, FetchError


def shorter(series: dict, old: dict | None, before: dict) -> str | None:
    """The first series that is missing or ends earlier than in the last good data."""
    for key in (old or {}).get("series", []):
        last = max(before.get(key, {}).get("months", {}), default=None)
        if last and max(series.get(key, {}), default="") < last:
            return key
    return None


def collect(sources: dict, root: Path, *previous: Path, today: str | None = None) -> dict:
    """{"sources": {id: {licence, page, retrieved, status, problem, failing_since, series}},
        "series": {series id: {"source": id, "months": {month: {key: value}}}}}"""
    before: dict = {"sources": {}, "series": {}}
    for path in previous:  # the exported series, and those shown but never offered as a file
        if path.exists():
            last = json.loads(path.read_text())
            before["sources"].update(last["sources"])
            before["series"].update(last["series"])
    out: dict = {"sources": {}, "series": {}}
    for spec in sources.get("external", []):
        old = before["sources"].get(spec["id"])
        base = {"licence": spec["licence"], "page": spec["page"], "publisher": spec["publisher"]}
        try:
            series, retrieved, last_day = ex.parse(spec, root)
            if first := spec.get("first"):
                series = {k: {m: v for m, v in months.items() if m >= first} for k, months in series.items()}
            if spec.get("keeps_history"):  # only the newest years are read again
                series = {k: {**before["series"].get(k, {}).get("months", {}), **months} for k, months in series.items()}
            if lost := shorter(series, old, before["series"]):
                raise FetchError(f"{spec['id']}: {lost} is missing or ends before the last good data")
            status, problem = "ok", None
        except FetchError as exc:
            if not old or old.get("status") == "missing":
                out["sources"][spec["id"]] = {**base, "retrieved": None, "status": "missing", "problem": str(exc), "series": []}
                continue
            series = {k: before["series"][k]["months"] for k in old["series"] if k in before["series"]}
            retrieved, status, problem, last_day = old["retrieved"], "stale", str(exc), old.get("through")
        out["sources"][spec["id"]] = {**base, "retrieved": retrieved, "status": status, "problem": problem, "series": sorted(series),
                                      "failing_since": None if status == "ok" else old.get("failing_since") or today or datetime.now(EASTERN).date().isoformat(),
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
