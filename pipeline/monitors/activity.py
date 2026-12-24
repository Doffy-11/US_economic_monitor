"""The Real activity monitor: its downloads, checks and export (started by pipeline/run.py). Its BEA and
BLS files have their own folders, so that no monitor reads another's."""

import json
import os
import sys
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import activity as output
from pipeline.fetch import bea, bls
from pipeline.fetch.common import RawStore, retrieved_on
from pipeline.measures import activity as measures
from pipeline.measures import external as ext_measures
from pipeline.measures import spending
from pipeline.measures.labor import levels
from pipeline.monitors.inflation import download_outside
from pipeline.validate import activity as checks
from pipeline.validate import bea_tables

BEA, BLS = STORES = ("bea_activity", "bls_activity")
FOLDER = config.PROCESSED_DIR / "activity"


def bls_series(cfg: dict) -> list[str]:
    b = cfg["bls"]
    return [b["series"], *b["prices"], *(s for own, theirs in b["productivity"].items() for s in (own, *theirs))]


def fetch(sources: dict, cfg: dict, refresh: bool) -> None:
    paths = bea.fetch({**sources["sources"]["bea"], **cfg["bea"]}, RawStore(config.RAW_DIR, BEA), os.environ.get("BEA_API_KEY"), refresh)
    api = {**sources["sources"]["bls"], "history_start": cfg["bls"]["history_start"]}
    paths += bls.fetch(api, bls_series(cfg), RawStore(config.RAW_DIR, BLS), os.environ.get("BLS_API_KEY"), refresh)
    print(f"fetch: {len(paths)} raw files in use")


def load(cfg: dict) -> tuple[dict, dict, list]:
    """BEA's tables ({table: {"data", "lines"}}, the newest file of each), the BLS series and the files they come from."""
    tables, series, inputs = {}, {}, []
    for path in RawStore(config.RAW_DIR, BEA).latest():  # oldest first, so the newest wins, table by table
        payload = json.loads(path.read_bytes())
        table = next(t["table"] for t in cfg["bea"]["tables"] if path.name.startswith(f"{t['table']}_"))
        tables[table] = {"data": bea.parse(payload), "lines": bea.lines(payload)}
        inputs.append({"file": str(path.relative_to(config.RAW_DIR)), "retrieved": retrieved_on(path)})
    for path in RawStore(config.RAW_DIR, BLS).latest():
        for name, months in bls.parse(json.loads(path.read_bytes())).items():
            series.setdefault(name, {}).update(months)
        inputs.append({"file": str(path.relative_to(config.RAW_DIR)), "retrieved": retrieved_on(path)})
    return tables, {name: levels(series, name) for name in series}, inputs


def validate(export: bool = False) -> bool:
    sources, cfg, index = config.load("sources"), config.load("activity"), config.load("categories")["pce"]
    tables, prices, inputs = load(cfg)
    cpi = prices.get(cfg["bls"]["series"], {})
    done, found, gdp, estimates, outside = [checks.licences(sources), checks.coverage(cfg, index, tables, prices)], None, None, None, None
    bought = None
    if done[1]["status"] == "pass":
        outside = ext_measures.collect({"external": sources["activity_external"], "checks": sources["checks"]}, config.RAW_DIR, FOLDER / "external.json", FOLDER / "display_only.json")
        for sid, src in outside["sources"].items():
            if src["status"] != "ok":
                print(f"external: {sid} {src['status']} (data of {src['retrieved']}): {src['problem']}", file=sys.stderr)
        estimates = measures.nowcasts(outside, cfg["known_gaps"])
        found, gdp = measures.compute(cfg, tables, prices, cpi, outside, estimates), measures.gdp(cfg, tables)
        bought = spending.compute(cfg, index, tables)
        done.append(bea_tables.check({t: v["data"] for t, v in tables.items()}, sources["checks"]["bea_tables"]))
        done += checks.run(cfg, sources, tables, prices, gdp, found, outside)
        done.append(checks.spending_sums(cfg, sources, index, tables, bought))
    good, now = all(c["status"] == "pass" for c in done), datetime.now(UTC)
    config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    path = config.VALIDATION_DIR / f"{now:%Y-%m-%dT%H%M%S}Z-activity.json"
    with path.open("x", encoding="utf-8") as handle:
        handle.write(json.dumps({"run_at": now.isoformat(timespec="seconds"), "status": "pass" if good else "fail", "inputs": inputs, "checks": done}, indent=2) + "\n")
    for check in done:
        print(f"{check['status'].upper():4}  {check['check']}" + (f" ({check['compared']} compared)" if "compared" in check else ""))
        for problem in check["problems"]:
            print(f"        {problem}")
        if "gaps" in check:
            print("        largest gaps: " + ", ".join(f"{k} {v:g}" for k, v in check["gaps"].items()))
    if export and good:
        logged = output.export(cfg, sources, config.load("page"), tables, prices, inputs, found, gdp, estimates, outside, config.load("release_calendar"), FOLDER, config.VALIDATION_DIR / "revisions.csv", now, index, bought)
        print(f"export: data/processed/activity/ written, {logged} rows added to the revision log")
    print(f"report: {path.relative_to(config.ROOT)}")
    return good


def update(refresh: bool = False) -> bool:
    """Download, check and export. False when a check failed: nothing was exported."""
    sources = config.load("sources")
    fetch(sources, config.load("activity"), refresh)
    download_outside(sources["activity_external"], refresh)
    return validate(True)


def check() -> bool:
    """The checks alone, on the stored files."""
    return validate()


def recompute() -> bool:
    """The checks and the export, from the stored files alone."""
    return validate(True)


def outside(only: list[str], refresh: bool = False) -> bool:
    """The outside sources alone, with the stored BEA and BLS files."""
    download_outside([s for s in config.load("sources")["activity_external"] if not only or s["id"] in only], refresh)
    return validate(True)
