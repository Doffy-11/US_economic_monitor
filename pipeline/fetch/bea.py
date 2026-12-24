"""BEA Data API (NIPA and NIUnderlyingDetail tables, monthly or quarterly).

Each table is downloaded whole in one request, so a series never mixes two vintages. BEA echoes the API key in
every response; RawStore removes it before writing. BEA refuses a key for a minute once it has taken 100 MB
within a minute (its API user guide), so downloads are paced."""

import time
from pathlib import Path

from pipeline.fetch.common import FetchError, RawStore, http, parse_json, redact

# On a bad day BEA answers one request in three with "503 Service Unavailable" and the next one with the data:
# six tries, over about a minute.
TRIES = 6


def build_request(table: dict, year: int) -> dict:
    """The question put to BEA's API for one table, from its first year of history to `year`."""
    return {
        "method": "GetData",
        "datasetname": table["dataset"],
        "TableName": table["table"],
        "Frequency": table.get("frequency", "M"),
        "Year": ",".join(str(y) for y in range(table["history_start"], year + 1)),
        "ResultFormat": "JSON",
    }


_taken: list[tuple[float, int]] = []  # (when, bytes) of this run's downloads, for every monitor


def pace(pause_above_mb: float) -> None:
    """Wait for a new minute when the last one's downloads leave no room for the largest table."""
    now = time.monotonic()
    recent = [(t, size) for t, size in _taken if now - t < 61]
    if sum(size for _, size in recent) > pause_above_mb * 1e6:
        time.sleep(61 - (now - recent[-1][0]))
        recent = []
    _taken[:] = recent


def rows(payload: dict) -> list[dict]:
    """BEA reports errors with HTTP 200, in one of two places."""
    api = payload.get("BEAAPI") or {}
    results = api.get("Results") or {}
    if isinstance(results, list):
        results = results[0] if results else {}
    error = api.get("Error") or results.get("Error")
    if error:
        raise FetchError(f"BEA: {error}")
    if not results.get("Data"):
        raise FetchError("BEA: response holds no data")
    return results["Data"]


def fetch(config: dict, store: RawStore, key: str | None, refresh: bool = False) -> list[Path]:
    """Today's copy of each table: the one on disk, or a new download. Stops when BEA answers with an
    error."""
    if not key:
        raise FetchError("BEA_API_KEY is not set")
    paths = []
    for table in config["tables"]:
        request = build_request(table, store.today.year)
        hit = None if refresh else store.cached(table["table"], request, 0)
        if hit:
            paths.append(hit)
            continue
        pace(config["pause_above_mb"])
        try:
            body = http("GET", config["url"], secret=key, retries=TRIES, params={"UserID": key, **request})
        except FetchError as exc:
            raise FetchError(f"BEA {table['table']}: {exc}") from None
        _taken.append((time.monotonic(), len(body)))
        rows(parse_json(redact(body, key), f"BEA {table['table']}"))
        paths.append(store.save(table["table"], request, body, key))
    return paths


def lines(payload: dict) -> dict[int, tuple[str, str]]:
    """{line number: (series code, description)}, as the table prints them."""
    return {int(row["LineNumber"]): (row["SeriesCode"], row["LineDescription"]) for row in rows(payload)}


def parse(payload: dict) -> dict[str, dict[str, float | None]]:
    """{series code: {"YYYY-MM" or "YYYYQn": value}}. A code on several lines holds the same values: a period
    with two different ones stops the monitor, as nothing says which one is right."""
    out: dict[str, dict[str, float | None]] = {}
    for row in rows(payload):
        period = row["TimePeriod"].replace("M", "-")  # "2026M11" is written 2026-11, a quarter stays "2026Q3"
        try:
            value = float(row["DataValue"].replace(",", "").strip())
        except ValueError:  # "---" and "(D)" style markers
            value = None
        periods = out.setdefault(row["SeriesCode"], {})
        if periods.setdefault(period, value) != value:
            raise FetchError(f"BEA: {row['SeriesCode']} has two values for {period}")
    return out
