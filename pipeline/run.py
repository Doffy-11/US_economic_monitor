"""Command line entry point: `python -m pipeline.run update|validate|outside`."""

import argparse
import json
import os
import sys
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import processed
from pipeline.fetch import bea, bls, external, fed_csv
from pipeline.fetch.common import FetchError, RawStore, redact_all
from pipeline.measures import alternatives as alt_measures, breadth, chart_series, contributions, core_parts, cpi_breakdown, pce_breakdown, rates, splits, trimmed
from pipeline.measures import external as ext_measures
from pipeline.measures import path as scenarios
from pipeline.validate import published_changes, raw, structure


def fetch_all(sources: dict, refresh: bool) -> None:
    def ids(source):
        return [s["id"] for s in sources["series"] if s["source"] == source]

    api, env = sources["sources"], os.environ.get
    stores = {name: RawStore(config.RAW_DIR, name) for name in ("bls", "bea")}
    if not env("BLS_API_KEY"):
        print("BLS_API_KEY is not set: published CPI changes cannot be downloaded", file=sys.stderr)
    paths = bls.fetch(api["bls"], ids("bls"), stores["bls"], env("BLS_API_KEY"), refresh)
    paths += bea.fetch(api["bea"], stores["bea"], env("BEA_API_KEY"), refresh)
    print(f"fetch: {len(paths)} raw files in use")
    fetch_outside(sources, refresh)


def fetch_outside(sources: dict, refresh: bool, only: list[str] | None = None) -> None:
    """Outside files: a failure, of any kind, is reported and never stops the BLS and BEA update."""
    def one(spec):
        try:
            return len(external.fetch(spec, config.RAW_DIR, refresh)), None
        except Exception as exc:
            return 0, redact_all(f"{type(exc).__name__}: {exc}")

    specs = [s for s in sources.get("external", []) if not only or s["id"] in only]
    with ThreadPoolExecutor(6) as pool:  # a site that does not answer holds up only its own source
        for spec, (count, problem) in zip(specs, pool.map(one, specs)):
            if problem:
                print(f"fetch: {spec['id']}: not updated, the last good data stay ({problem})", file=sys.stderr)
            else:
                print(f"fetch: {spec['id']}: {count} file{'s' if count > 1 else ''}")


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


def validate(sources: dict, categories: dict, update: bool = False, refresh: bool = False, offline: bool = False) -> bool:
    data = raw.load(config.RAW_DIR)
    checks = [
        structure.licences(sources, categories),
        structure.coverage(data, sources),
        structure.sums(data, sources, categories),
        published_changes.run(data, sources),
    ]
    result = pulse = moved = spread = paths = gauges = breakdown = alternatives = chart = cpi = parts = None
    page = config.load("page")
    if checks[1]["status"] == "pass":  # every series is present
        result = trimmed.compute(data, sources, categories)
        pulse = rates.compute(data, categories, page)
        checks.append(rates.check(pulse, checks[3]))
        moved = contributions.compute(data, categories)
        checks.append(contributions.check(data, sources, categories, moved))
        spread = breadth.compute(data, categories, page)
        checks.append(breadth.check(spread, sources))
        paths = scenarios.compute(data, categories, page)
        checks.append(scenarios.check(paths, sources, page))
        gauges = splits.compute(data, categories, sources)
        checks.append(splits.check(data, categories, sources, gauges))
        checks.append(trimmed.check(result, sources))
        cpi = cpi_breakdown.compute(data, sources, categories)
        checks.append(cpi_breakdown.check(data, sources, categories, cpi))
        checks.append(pce_breakdown.check(data, categories))
        if checks[-1]["status"] == "pass":
            breakdown = pce_breakdown.compute(data, categories)
            parts = core_parts.compute(data, breakdown, cpi, gauges)
            checks.append(core_parts.check(parts, sources))
            # Bank and Treasury series: each source on its own, last good data kept on failure
            outside = ext_measures.collect(sources, config.RAW_DIR, config.PROCESSED_DIR / "external.json", config.PROCESSED_DIR / "display_only.json")
            for sid, src in outside["sources"].items():
                if src["status"] != "ok":
                    print(f"external: {sid} {src['status']} (data of {src['retrieved']}): {src['problem']}", file=sys.stderr)
            alt = alt_measures.compute(data, categories, {**result["pce"]["series"], **result["cpi"]["series"]}, gauges, spread,
                                       outside, sources["licences"])
            chart = chart_series.compute(data, categories)
            alternatives = (alt, alt_measures.custom_inputs(data, categories, alt["as_of"]), outside)
        checks.append(compare(sources, result, refresh, offline=offline or not update))
    good = all(c["status"] in ("pass", "skipped") for c in checks)
    now = datetime.now(UTC)
    report = {
        "run_at": now.isoformat(timespec="seconds"),
        "status": "pass" if good else "fail",
        "as_of": {t["id"]: t.get("as_of") for t in checks[3]["targets"]},
        "inputs": data.inputs,
        "checks": checks,
    }
    config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    path = config.VALIDATION_DIR / f"{now:%Y-%m-%dT%H%M%S}Z.json"
    with path.open("x", encoding="utf-8") as handle:
        handle.write(json.dumps(report, indent=2) + "\n")

    for check in checks:
        print(f"{check['status'].upper():4}  {check['check']}")
        for problem in check.get("problems", []):
            print(f"        {problem}")
        for item in check.get("indexes", []):
            print(f"        {item['status']:4}  {item['index']} (as of {item['as_of']})")
        for item in check.get("targets", []):
            print(f"        {item['status']:4}  {item['id']:16} {item.get('counts') or item.get('reason')}")
        for name, sizes in check.get("gaps_pp", {}).items():
            largest = ", ".join(f"{h} {g['largest_absolute']}" for h, g in sizes.items())
            print(f"        largest gap, {name}: {largest}")
    if update and good:
        logged = processed.export(
            data, result, pulse, moved, spread, paths, gauges, config.load("release_calendar"), page, published_changes.earlier_prints(data, sources), sources, categories,
            config.PROCESSED_DIR, config.VALIDATION_DIR / "revisions.csv", now, breakdown, alternatives, chart, cpi, parts,
        )
        print(f"export: data/processed/ written, {logged} rows added to the revision log")
    print(f"report: {path.relative_to(config.ROOT)}")
    return good


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("update", "validate", "outside"))
    parser.add_argument("only", nargs="*", help="outside: the sources to download (all when none is named)")
    parser.add_argument("--refresh", action="store_true", help="ignore today's cached downloads")
    args = parser.parse_args()
    sources, categories = config.load("sources"), config.load("categories")
    if args.command == "update":
        try:
            fetch_all(sources, args.refresh)
        except FetchError as exc:
            print(f"fetch failed: {redact_all(str(exc))}", file=sys.stderr)
            return 1
    if args.command == "outside":
        # the outside sources alone: no BLS or BEA download, and their stored files are used again
        unknown = set(args.only) - {s["id"] for s in sources["external"]}
        if unknown:
            parser.error(f"not in config/sources.yaml: {', '.join(sorted(unknown))}")
        fetch_outside(sources, args.refresh, args.only)
        return 0 if validate(sources, categories, True, offline=True) else 1
    updating = args.command == "update"
    return 0 if validate(sources, categories, updating, args.refresh) else 1


def print_crash(kind, error, trace) -> None:
    """Tracebacks can quote URLs and responses, so keys are removed from them too."""
    print(redact_all("".join(traceback.format_exception(kind, error, trace))), file=sys.stderr)


if __name__ == "__main__":
    sys.excepthook = print_crash
    sys.exit(main())
