"""FRED API. Excluded: kept only so the rule is enforced in code.

FRED's terms of use forbid storing, caching or archiving its content, which is what this
pipeline does with every download. `storage_permitted` in config/sources.yaml is therefore
false and no series is configured: the fetcher refuses to run until that is cleared.
Series whose notes mention copyright are always refused.
"""

import json
from pathlib import Path

from pipeline.fetch.common import FetchError, RawStore, http, parse_json


def get(config: dict, endpoint: str, request: dict, key: str) -> bytes:
    params = {**request, "api_key": key, "file_type": "json"}
    return http("GET", f"{config['url']}/{endpoint}", secret=key, params=params)


def fetch(
    config: dict, series: list[str], store: RawStore, key: str | None, refresh: bool = False
) -> list[Path]:
    if not series:
        return []
    if not config["storage_permitted"]:
        raise FetchError("FRED: storing FRED content is not permitted (see config/sources.yaml)")
    if not key:
        raise FetchError("FRED_API_KEY is not set")
    paths = []
    for series_id in series:
        request = {"series_id": series_id}
        info_name, data_name = f"{series_id}_info", f"{series_id}_observations"
        if not refresh:
            hits = [store.cached(name, request, 0) for name in (info_name, data_name)]
            if all(hits):
                paths += hits
                continue
        info = get(config, "series", request, key)
        found = parse_json(info, f"FRED {series_id}").get("seriess")
        if not found:
            raise FetchError(f"FRED {series_id}: no such series")
        if "copyright" in json.dumps(found).lower():
            raise FetchError(f"FRED {series_id}: marked as copyrighted, refused")
        data = get(config, "series/observations", request, key)
        if not parse_json(data, f"FRED {series_id}").get("observations"):
            raise FetchError(f"FRED {series_id}: no observations")
        paths.append(store.save(info_name, request, info, key))
        paths.append(store.save(data_name, request, data, key))
    return paths


def parse(payload: dict) -> dict[str, float | None]:
    """{"YYYY-MM-DD": value}; FRED writes '.' for a missing value."""
    return {
        o["date"]: None if o["value"] == "." else float(o["value"])
        for o in payload["observations"]
    }
