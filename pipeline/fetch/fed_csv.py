"""Cleveland Fed median and trimmed-mean CPI and median PCE, for internal comparison only.

These files go to data/internal/, which git ignores and the release archive skips. Only the
size of the gaps to our own series leaves this module, never the published values.
"""

import csv
import io
import statistics
from datetime import datetime
from pathlib import Path

from pipeline.fetch.common import FetchError, RawStore, http


def parse(body: bytes, item: dict) -> dict[str, float]:
    """{"YYYY-MM": monthly change in percent}."""
    out, date_column, column = {}, item["date"], item["column"]
    for row in csv.DictReader(io.StringIO(body.decode("utf-8-sig"))):
        row = {k.strip(): (v or "").strip() for k, v in row.items() if k}
        if date_column not in row or column not in row:
            raise FetchError(f"Cleveland Fed: expected columns {date_column} and {column}")
        if row[date_column] and row[column] not in ("", "NaN"):
            month = datetime.strptime(row[date_column], "%m/%d/%Y").strftime("%Y-%m")
            out[month] = float(row[column]) * item["to_percent"]
    if not out:
        raise FetchError("Cleveland Fed: file holds no data")
    return out


def fetch(
    config: dict, store: RawStore, refresh: bool = False, offline: bool = False
) -> dict[str, dict[str, float]]:
    """The Cleveland Fed's median and trimmed-mean series, {series: {month: percent change}}, from today's
    copy or a new
        download."""
    out = {}
    for item in config["files"]:
        request = {"path": item["path"]}
        path = None if refresh else store.cached(item["series"], request, 10**6 if offline else 0)
        if path is None and offline:
            raise FetchError("no saved comparison data; run make update")
        if path is None:
            body = http("GET", f"{config['url']}/{item['path']}", params={"sc_lang": "en"})
            parse(body, item)
            path = store.save(item["series"], request, body)
        out[item["series"]] = parse(Path(path).read_bytes(), item)
    return out


def gaps(ours: dict[str, float], theirs: dict[str, float]) -> dict:
    """Our change minus theirs, in percentage points."""
    months = sorted(ours.keys() & theirs.keys())
    if not months:
        return {"months": 0}
    diffs = [ours[m] - theirs[m] for m in months]
    result = {
        "months": len(months),
        "from": months[0],
        "to": months[-1],
        "mean": statistics.fmean(diffs),
        "mean_absolute": statistics.fmean(map(abs, diffs)),
        "largest_absolute": float(max(map(abs, diffs))),
    }
    return {k: round(v, 4) if isinstance(v, float) else v for k, v in result.items()}
