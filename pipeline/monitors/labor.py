"""The Labor market monitor: its downloads, checks and export (started by pipeline/run.py). Its BLS
files have their own folder, so that the Inflation monitor never reads them."""

import json
import os
import sys
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import labor as output
from pipeline.fetch import bls
from pipeline.fetch.common import RawStore, retrieved_on
from pipeline.measures import external as ext_measures
from pipeline.measures import industries
from pipeline.measures import labor as measures
from pipeline.monitors.inflation import download_outside
from pipeline.validate import labor as checks

STORE = "bls_labor"
STORES = (STORE,)
FOLDER = config.PROCESSED_DIR / "labor"


def fetch_bls(sources: dict, cfg: dict, refresh: bool) -> None:
    api = {**sources["sources"]["bls"], **cfg["bls"]}
    paths = bls.fetch(api, sorted({*measures.series_ids(cfg), *industries.series_ids(config.load("industries"))}), RawStore(config.RAW_DIR, STORE), os.environ.get("BLS_API_KEY"), refresh)
    print(f"fetch: {len(paths)} raw files in use")


def fetch_outside(sources: dict, refresh: bool, only: list[str] | None = None) -> None:
    before = FOLDER / "external.json"
    known = json.loads(before.read_text())["series"] if before.exists() else {}
    # a source whose earlier years stay from our last good data is read again from last year on
    specs = [{**s, "first_year": datetime.now(UTC).year - 1} if s.get("keeps_history") and s["id"] in known else s
             for s in sources["labor_external"] if not only or s["id"] in only]
    download_outside(specs, refresh)


def load() -> tuple[dict, list]:
    data, inputs = {}, []
    for path in RawStore(config.RAW_DIR, STORE).latest():  # oldest first, so newest wins
        for series, months in bls.parse(json.loads(path.read_bytes())).items():
            data.setdefault(series, {}).update(months)
        inputs.append({"file": str(path.relative_to(config.RAW_DIR)), "retrieved": retrieved_on(path)})
    return data, inputs


def validate(export: bool = False) -> bool:
    sources, cfg = config.load("sources"), config.load("labor")
    ind = config.load("industries")
    data, inputs = load()
    done, found, jobs = [checks.licences(sources), checks.coverage(cfg, data), checks.industry_months(ind, data)], None, None
    if all(c["status"] == "pass" for c in done[1:]):
        outside = ext_measures.collect({"external": sources["labor_external"], "checks": sources["checks"]}, config.RAW_DIR, FOLDER / "external.json")
        for sid, src in outside["sources"].items():
            if src["status"] != "ok":
                print(f"external: {sid} {src['status']} (data of {src['retrieved']}): {src['problem']}", file=sys.stderr)
        found = measures.compute(cfg, data, outside)
        jobs = industries.compute(ind, data, cfg["first_month"])
        done += checks.run(cfg, sources, data, found, outside, ind, jobs)
    good, now = all(c["status"] == "pass" for c in done), datetime.now(UTC)
    config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    path = config.VALIDATION_DIR / f"{now:%Y-%m-%dT%H%M%S}Z-labor.json"
    with path.open("x", encoding="utf-8") as handle:
        handle.write(json.dumps({"run_at": now.isoformat(timespec="seconds"), "status": "pass" if good else "fail", "inputs": inputs, "checks": done}, indent=2) + "\n")
    for check in done:
        print(f"{check['status'].upper():4}  {check['check']}" + (f" ({check['compared']} compared)" if "compared" in check else ""))
        for problem in check["problems"]:
            print(f"        {problem}")
        if "gaps" in check:
            print("        largest gaps: " + ", ".join(f"{k} {v:g}" for k, v in check["gaps"].items()))
    if export and good:
        logged = output.export(cfg, sources, config.load("page"), data, inputs, found, outside, config.load("release_calendar"), FOLDER, config.VALIDATION_DIR / "revisions.csv", now, ind, jobs)
        print(f"export: data/processed/labor/ written, {logged} rows added to the revision log")
    print(f"report: {path.relative_to(config.ROOT)}")
    return good


def update(refresh: bool = False) -> bool:
    """Download, check and export. False when a check failed: nothing was exported."""
    sources = config.load("sources")
    fetch_bls(sources, config.load("labor"), refresh)
    fetch_outside(sources, refresh)
    return validate(True)


def check() -> bool:
    """The checks alone, on the stored files."""
    return validate()


def recompute() -> bool:
    """The checks and the export, from the stored files alone."""
    return validate(True)


def outside(only: list[str], refresh: bool = False) -> bool:
    """The outside sources alone, with the stored BLS files."""
    fetch_outside(config.load("sources"), refresh, only)
    return validate(True)
