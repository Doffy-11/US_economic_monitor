"""BLS Public Data API v2.

Requests are batched to the API's limits. Old windows of years are cached for
`history_max_age_days`; the window holding the current year is downloaded once a day.

Without BLS_API_KEY the API still serves indexes and weights, with smaller batches,
but not the published percent changes ("calculations").
"""

from pathlib import Path

from pipeline.fetch.common import FetchError, RawStore, http, parse_json, redact

NAME = "timeseries"


def year_windows(start: int, end: int, size: int) -> list[tuple[int, int]]:
    """Split start..end into windows of at most `size` years, the last one full length."""
    windows = []
    while end >= start:
        windows.append((max(start, end - size + 1), end))
        end -= size
    return windows[::-1]


def plan(config: dict, series: list[str], year: int, registered: bool) -> list[dict]:
    """The questions put to BLS's API: groups of series and spans of years within its limits."""
    limits = config["limits"]["registered" if registered else "unregistered"]
    step = limits["series_per_query"]
    ids = sorted(series)
    requests = [
        {
            "seriesid": ids[i : i + step],
            "startyear": str(first),
            "endyear": str(last),
            "aspects": True,
            "calculations": registered,
        }
        for first, last in year_windows(config["history_start"], year, limits["years_per_query"])
        for i in range(0, len(ids), step)
    ]
    if len(requests) > limits["queries_per_day"]:
        raise FetchError(
            f"BLS: {len(requests)} queries planned, above the daily limit of {limits['queries_per_day']}"
        )
    return requests


def check(payload: dict, request: dict, is_current: bool) -> None:
    """Stops when BLS refused the question, cut its years, or left out a series."""
    messages = "; ".join(payload.get("message") or [])
    if payload.get("status") != "REQUEST_SUCCEEDED":
        raise FetchError(f"BLS: {payload.get('status')}: {messages}")
    if "year range" in messages.lower():
        raise FetchError(f"BLS: {messages}")
    results = payload.get("Results") or {}
    got = {s["seriesID"]: s["data"] for s in results.get("series", [])}
    # A series may start after an old window, but must exist and have data in the current one.
    bad = [s for s in request["seriesid"] if s not in got or (is_current and not got[s])]
    if bad:
        raise FetchError(f"BLS: no data for {', '.join(bad)}: {messages}")


def fetch(
    config: dict, series: list[str], store: RawStore, key: str | None, refresh: bool = False
) -> list[Path]:
    """The answers to every planned question, from disk when recent enough. Stops when BLS answers with an
    error."""
    paths = []
    for request in plan(config, series, store.today.year, bool(key)):
        is_current = int(request["endyear"]) == store.today.year
        max_age = 0 if is_current else config["history_max_age_days"]
        if not (refresh and is_current):
            hit = store.cached(NAME, request, max_age)
            if hit:
                paths.append(hit)
                continue
        payload = {**request, "registrationkey": key} if key else request
        body = http("POST", config["url"], secret=key, json=payload)
        check(parse_json(redact(body, key), "BLS"), request, is_current)
        paths.append(store.save(NAME, request, body, key))
    return paths


def number(text: str | None) -> float | None:
    """BLS writes '-' for a value that was not published."""
    text = (text or "").strip().replace(",", "")
    return None if text in ("", "-") else float(text)


def parse(payload: dict) -> dict[str, dict[str, dict]]:
    """{series: {"YYYY-MM": {value, pct_changes, net_changes, aspects, footnotes}}}, missing values as None.
    A month given twice with two values stops the monitor: nothing says which one is right."""
    out: dict[str, dict[str, dict]] = {}
    for series in payload["Results"]["series"]:
        months = out.setdefault(series["seriesID"], {})
        for row in series["data"]:
            period = row["period"]
            if "Q01" <= period <= "Q04":  # a quarter is written as its last month; Q05 is the annual average
                period = f"M{int(period[1:]) * 3:02d}"
            if not "M01" <= period <= "M12":
                continue  # M13 is the annual average
            changes = row.get("calculations") or {}
            month, value = f"{row['year']}-{period[1:]}", number(row["value"])
            if month in months and months[month]["value"] != value:
                raise FetchError(f"BLS: {series['seriesID']} has two values for {month}")
            months[month] = {
                "value": value,
                "pct_changes": {int(k): number(v) for k, v in (changes.get("pct_changes") or {}).items()},
                "net_changes": {int(k): number(v) for k, v in (changes.get("net_changes") or {}).items()},
                "aspects": {a["name"]: a["value"] for a in row.get("aspects") or []},
                "footnotes": [f["text"] for f in row.get("footnotes") or [] if f.get("text")],
            }
    return out
