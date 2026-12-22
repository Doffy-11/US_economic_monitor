"""BEA Data API (NIPA and NIUnderlyingDetail tables, monthly or quarterly).

Each table is downloaded whole in one request, so a series never mixes two vintages.
BEA echoes the API key in every response; RawStore removes it before writing.
"""

from pathlib import Path

from pipeline.fetch.common import FetchError, RawStore, http, parse_json, redact


def build_request(table: dict, year: int) -> dict:
    return {
        "method": "GetData",
        "datasetname": table["dataset"],
        "TableName": table["table"],
        "Frequency": table.get("frequency", "M"),
        "Year": ",".join(str(y) for y in range(table["history_start"], year + 1)),
        "ResultFormat": "JSON",
    }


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
    if not key:
        raise FetchError("BEA_API_KEY is not set")
    paths = []
    for table in config["tables"]:
        request = build_request(table, store.today.year)
        hit = None if refresh else store.cached(table["table"], request, 0)
        if hit:
            paths.append(hit)
            continue
        body = http("GET", config["url"], secret=key, params={"UserID": key, **request})
        rows(parse_json(redact(body, key), f"BEA {table['table']}"))
        paths.append(store.save(table["table"], request, body, key))
    return paths


def lines(payload: dict) -> dict[int, tuple[str, str]]:
    """{line number: (series code, description)}, as the table prints them."""
    return {int(row["LineNumber"]): (row["SeriesCode"], row["LineDescription"]) for row in rows(payload)}


def parse(payload: dict) -> dict[str, dict[str, float | None]]:
    """{series code: {"YYYY-MM" or "YYYYQn": value}}. A code on several lines holds the same values."""
    out: dict[str, dict[str, float | None]] = {}
    for row in rows(payload):
        period = row["TimePeriod"]
        if "Q" in period:  # a quarterly table: "2026Q3"
            year, quarter = period.split("Q")
            text = row["DataValue"].replace(",", "").strip()
            try:
                out.setdefault(row["SeriesCode"], {})[f"{year}Q{quarter}"] = float(text)
            except ValueError:
                out.setdefault(row["SeriesCode"], {})[f"{year}Q{quarter}"] = None
            continue
        year, month = period.split("M")
        text = row["DataValue"].replace(",", "").strip()
        try:
            value = float(text)
        except ValueError:  # "---" and "(D)" style markers
            value = None
        out.setdefault(row["SeriesCode"], {})[f"{year}-{month}"] = value
    return out
