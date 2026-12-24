"""The Inflation monitor: its downloads, checks and export (started by pipeline/run.py)."""

import os
import sys
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import processed
from pipeline.fetch import bea, bls, fed_csv
from pipeline.fetch.common import FetchError, RawStore, redact_all
from pipeline.measures import alternatives as alt_measures
from pipeline.measures import (
    breadth,
    chart_series,
    contributions,
    core_parts,
    cpi_breakdown,
    pce_breakdown,
    rates,
    splits,
    trimmed,
)
from pipeline.measures import external as ext_measures
from pipeline.measures import path as scenarios
from pipeline.monitors import outside as outside_files
from pipeline.monitors import report
from pipeline.validate import bea_tables, published_changes, raw, structure

STORES = ("bls", "bea")  # its folders in data/raw


def fetch_all(sources: dict, refresh: bool) -> None:
    """Downloads the BLS and BEA files, or takes today's copies, then the outside sources."""

    def ids(source):
        return [s["id"] for s in sources["series"] if s["source"] == source]

    api, env = sources["sources"], os.environ.get
    stores = {name: RawStore(config.RAW_DIR, name) for name in STORES}
    if not env("BLS_API_KEY"):
        print("BLS_API_KEY is not set: published CPI changes cannot be downloaded", file=sys.stderr)
    paths = bls.fetch(api["bls"], ids("bls"), stores["bls"], env("BLS_API_KEY"), refresh)
    paths += bea.fetch(api["bea"], stores["bea"], env("BEA_API_KEY"), refresh)
    print(f"fetch: {len(paths)} raw files in use")
    fetch_outside(sources, refresh)


def fetch_outside(sources: dict, refresh: bool, only: list[str] | None = None) -> None:
    """Downloads the outside sources, or only those named."""
    outside_files.download([s for s in sources.get("external", []) if not only or s["id"] in only], refresh)


def compare(sources: dict, result: dict, refresh: bool, offline: bool) -> dict:
    """Check our series against the Cleveland Fed's. Only the size of the gaps is kept.

    If their site is down there is nothing to compare: the check is skipped, not failed.
    """
    spec = sources["internal_comparison"]["cleveland_fed"]
    store = RawStore(config.INTERNAL_DIR, "cleveland_fed")
    try:
        theirs = fed_csv.fetch(spec, store, refresh, offline)
    except FetchError as exc:
        return {"check": "comparison", "status": "skipped", "problems": [redact_all(str(exc))]}
    ours = {k: v for family in result.values() for k, v in family["series"].items()}

    def yearly(monthly):
        return {m: r[12] for m, r in trimmed.horizons(monthly).items() if r[12] is not None}

    sizes, problems = {}, []
    for name, limits in sources["checks"]["comparison"]["tolerance_pp"].items():
        sizes[name] = {
            "monthly_change": fed_csv.gaps(ours[name], theirs[name]),
            "change_12m": fed_csv.gaps(yearly(ours[name]), yearly(theirs[name])),
        }
        for horizon, limit in limits.items():
            largest = sizes[name][horizon].get("largest_absolute")
            if largest is None or largest > limit:
                problems.append(f"{name} {horizon}: largest gap {largest}, limit {limit}")
    status = "fail" if problems else "pass"
    return {"check": "comparison", "status": status, "problems": problems, "gaps_pp": sizes}


def measure(
    data: raw.RawData, sources: dict, categories: dict, page: dict, published: dict
) -> tuple[list, dict]:
    """Every measure of the monitor, each followed by its own check: (checks, what the export writes)."""
    middle = trimmed.compute(data, sources, categories)
    pulse = rates.compute(data, categories, page)
    moved = contributions.compute(data, categories)
    spread = breadth.compute(data, categories, page)
    paths = scenarios.compute(data, categories, page)
    gauges = splits.compute(data, categories, sources)
    cpi = cpi_breakdown.compute(data, sources, categories)
    checks = [
        rates.check(pulse, published),
        contributions.check(data, sources, categories, moved),
        breadth.check(spread, sources),
        scenarios.check(paths, sources, page),
        splits.check(data, categories, sources, gauges),
        trimmed.check(middle, sources),
        cpi_breakdown.check(data, sources, categories, cpi),
        pce_breakdown.check(data, categories),
    ]
    found = {"result": middle, "pulse": pulse, "moved": moved, "spread": spread, "paths": paths, "cpi": cpi}
    if checks[-1]["status"] != "pass":
        return checks, found
    found["breakdown"] = pce_breakdown.compute(data, categories)
    found["parts"] = core_parts.compute(data, found["breakdown"], cpi, gauges)
    checks.append(core_parts.check(found["parts"], sources))
    # Bank and Treasury series: each source on its own, last good data kept on failure
    before = [config.PROCESSED_DIR / name for name in ("external.json", "display_only.json")]
    others = ext_measures.collect(sources, config.RAW_DIR, *before)
    report.unread(others)
    ours = {**middle["pce"]["series"], **middle["cpi"]["series"]}
    table = alt_measures.compute(data, categories, ours, gauges, spread, others, sources["licences"])
    custom = alt_measures.custom_inputs(data, categories, table["as_of"])
    found["alternatives"] = (table, custom, others)
    found["chart"] = chart_series.compute(data, categories)
    return checks, found


def validate(
    sources: dict, categories: dict, update: bool = False, refresh: bool = False, offline: bool = False
) -> bool:
    """Checks the stored files and the measures made from them; with `update`, exports when every check
    passed."""
    data, page, found = raw.load(config.RAW_DIR), config.load("page"), {}
    checks = [
        structure.licences(sources, categories),
        structure.coverage(data, sources),
        structure.sums(data, sources, categories),
        published := published_changes.run(data, sources),
        bea_tables.check(data.bea, sources["checks"]["bea_tables"]),
    ]
    if checks[1]["status"] == "pass":  # every series is present
        more, found = measure(data, sources, categories, page, published)
        checks += [*more, compare(sources, found["result"], refresh, offline=offline or not update)]
    good, now = report.passed(checks), datetime.now(UTC)
    report.save(checks, data.inputs, now, as_of={t["id"]: t.get("as_of") for t in published["targets"]})
    if update and good:
        logged = processed.export(
            data,
            **found,
            calendar=config.load("release_calendar"),
            page=page,
            earlier=published_changes.earlier_prints(data, sources),
            sources=sources,
            categories=categories,
            folder=config.PROCESSED_DIR,
            log=config.VALIDATION_DIR / "revisions.csv",
            now=now,
        )
        print(f"export: data/processed/ written, {logged} rows added to the revision log")
    return good


def update(refresh: bool = False) -> bool:
    """Download, check and export. False when a check failed: nothing was exported."""
    sources, categories = config.load("sources"), config.load("categories")
    fetch_all(sources, refresh)
    return validate(sources, categories, True, refresh)


def check() -> bool:
    """The checks alone, on the stored files."""
    return validate(config.load("sources"), config.load("categories"))


def recompute() -> bool:
    """The checks and the export, from the stored files alone."""
    return validate(config.load("sources"), config.load("categories"), True, offline=True)


def outside(only: list[str], refresh: bool = False) -> bool:
    """The outside sources alone: no BLS or BEA download, and their stored files are used again."""
    sources, categories = config.load("sources"), config.load("categories")
    fetch_outside(sources, refresh, only)
    return validate(sources, categories, True, offline=True)
