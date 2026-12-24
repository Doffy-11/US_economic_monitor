"""The Labor market monitor: its downloads, checks and export (started by pipeline/run.py). Its BLS
files have their own folder, so that the Inflation monitor never reads them."""

import json
import os
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import labor as output
from pipeline.fetch import bls
from pipeline.fetch.common import RawStore, retrieved_on
from pipeline.measures import external as ext_measures
from pipeline.measures import industries
from pipeline.measures import labor as measures
from pipeline.monitors import outside as outside_files
from pipeline.monitors import report
from pipeline.validate import labor as checks

STORE = "bls_labor"
STORES = (STORE,)
FOLDER = config.PROCESSED_DIR / "labor"


def fetch_bls(sources: dict, cfg: dict, refresh: bool) -> None:
    """Downloads the BLS series of the indicators and of the industries, or takes today's copies."""
    api = {**sources["sources"]["bls"], **cfg["bls"]}
    paths = bls.fetch(
        api,
        sorted({*measures.series_ids(cfg), *industries.series_ids(config.load("industries"))}),
        RawStore(config.RAW_DIR, STORE),
        os.environ.get("BLS_API_KEY"),
        refresh,
    )
    print(f"fetch: {len(paths)} raw files in use")


def fetch_outside(sources: dict, refresh: bool, only: list[str] | None = None) -> None:
    """Downloads the outside sources, or only those named."""
    before = FOLDER / "external.json"
    known = json.loads(before.read_text())["series"] if before.exists() else {}
    # a source whose earlier years stay from our last good data is read again from last year on
    specs = [
        {**s, "first_year": datetime.now(UTC).year - 1} if s.get("keeps_history") and s["id"] in known else s
        for s in sources["labor_external"]
        if not only or s["id"] in only
    ]
    outside_files.download(specs, refresh)


def load() -> tuple[dict, list]:
    """Every BLS series on disk, newest values, and the files they come from."""
    data, inputs = {}, []
    for path in RawStore(config.RAW_DIR, STORE).latest():  # oldest first, so newest wins
        for series, months in bls.parse(json.loads(path.read_bytes())).items():
            data.setdefault(series, {}).update(months)
        inputs.append({"file": str(path.relative_to(config.RAW_DIR)), "retrieved": retrieved_on(path)})
    return data, inputs


def validate(export: bool = False) -> bool:
    """Checks the stored files and the measures made from them; with `export`, writes them when every check
    passed."""
    sources, cfg, ind = config.load("sources"), config.load("labor"), config.load("industries")
    data, inputs = load()
    done = [checks.licences(sources), checks.coverage(cfg, data), checks.industry_months(ind, data)]
    if all(c["status"] == "pass" for c in done[1:]):
        specs = {"external": sources["labor_external"], "checks": sources["checks"]}
        others = ext_measures.collect(specs, config.RAW_DIR, FOLDER / "external.json")
        report.unread(others)
        found = measures.compute(cfg, data, others)
        jobs = industries.compute(ind, data, cfg["first_month"])
        done += checks.run(cfg, sources, data, found, others, ind, jobs)
    good, now = report.passed(done), datetime.now(UTC)
    report.save(done, inputs, now, "labor")
    if export and good:
        logged = output.export(
            cfg,
            sources,
            config.load("page"),
            data,
            inputs,
            found,
            others,
            config.load("release_calendar"),
            FOLDER,
            config.VALIDATION_DIR / "revisions.csv",
            now,
            ind,
            jobs,
        )
        print(f"export: data/processed/labor/ written, {logged} rows added to the revision log")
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
