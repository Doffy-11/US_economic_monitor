"""The Real activity monitor: its downloads, checks and export (started by pipeline/run.py). Its BEA and
BLS files have their own folders, so that no monitor reads another's."""

import json
import os
from datetime import UTC, datetime

from pipeline import config
from pipeline.export import activity as output
from pipeline.fetch import bea, bls
from pipeline.fetch.common import RawStore, retrieved_on
from pipeline.measures import activity as measures
from pipeline.measures import external as ext_measures
from pipeline.measures import spending
from pipeline.measures.labor import levels
from pipeline.monitors import outside as outside_files
from pipeline.monitors import report
from pipeline.validate import activity as checks
from pipeline.validate import bea_tables

BEA, BLS = STORES = ("bea_activity", "bls_activity")
FOLDER = config.PROCESSED_DIR / "activity"


def bls_series(cfg: dict) -> list[str]:
    """The BLS series this monitor needs: the CPI, producer prices for real orders and shipments, and
    productivity."""
    b = cfg["bls"]
    return [
        b["series"],
        *b["prices"],
        *(s for own, theirs in b["productivity"].items() for s in (own, *theirs)),
    ]


def fetch(sources: dict, cfg: dict, refresh: bool) -> None:
    """Downloads BEA's tables and the BLS series, or takes today's copies."""
    paths = bea.fetch(
        {**sources["sources"]["bea"], **cfg["bea"]},
        RawStore(config.RAW_DIR, BEA),
        os.environ.get("BEA_API_KEY"),
        refresh,
    )
    api = {**sources["sources"]["bls"], "history_start": cfg["bls"]["history_start"]}
    paths += bls.fetch(
        api, bls_series(cfg), RawStore(config.RAW_DIR, BLS), os.environ.get("BLS_API_KEY"), refresh
    )
    print(f"fetch: {len(paths)} raw files in use")


def load(cfg: dict) -> tuple[dict, dict, list]:
    """BEA's tables ({table: {"data", "lines"}}, the newest file of each), the BLS series and the files they
    come from."""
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
    """Checks the stored files and the measures made from them; with `export`, writes them when every check
    passed."""
    sources, cfg, index = config.load("sources"), config.load("activity"), config.load("categories")["pce"]
    tables, prices, inputs = load(cfg)
    cpi = prices.get(cfg["bls"]["series"], {})
    done = [checks.licences(sources), checks.coverage(cfg, index, tables, prices)]
    if done[1]["status"] == "pass":
        specs = {"external": sources["activity_external"], "checks": sources["checks"]}
        others = ext_measures.collect(
            specs, config.RAW_DIR, FOLDER / "external.json", FOLDER / "display_only.json"
        )
        report.unread(others)
        estimates = measures.nowcasts(others, cfg["known_gaps"])
        found = measures.compute(cfg, tables, prices, cpi, others, estimates)
        gdp = measures.gdp(cfg, tables)
        bought = spending.compute(cfg, index, tables)
        series = {name: table["data"] for name, table in tables.items()}
        done.append(bea_tables.check(series, sources["checks"]["bea_tables"]))
        done += checks.run(cfg, sources, tables, prices, gdp, found, others)
        done.append(checks.spending_sums(cfg, sources, index, tables, bought))
    good, now = report.passed(done), datetime.now(UTC)
    report.save(done, inputs, now, "activity")
    if export and good:
        logged = output.export(
            cfg,
            sources,
            config.load("page"),
            tables,
            prices,
            inputs,
            found,
            gdp,
            estimates,
            others,
            config.load("release_calendar"),
            FOLDER,
            config.VALIDATION_DIR / "revisions.csv",
            now,
            index,
            bought,
        )
        print(f"export: data/processed/activity/ written, {logged} rows added to the revision log")
    return good


def update(refresh: bool = False) -> bool:
    """Download, check and export. False when a check failed: nothing was exported."""
    sources = config.load("sources")
    fetch(sources, config.load("activity"), refresh)
    outside_files.download(sources["activity_external"], refresh)
    return validate(True)


def check() -> bool:
    """The checks alone, on the stored files."""
    return validate()


def recompute() -> bool:
    """The checks and the export, from the stored files alone."""
    return validate(True)


def outside(only: list[str], refresh: bool = False) -> bool:
    """The outside sources alone, with the stored BEA and BLS files."""
    outside_files.download(
        [s for s in config.load("sources")["activity_external"] if not only or s["id"] in only], refresh
    )
    return validate(True)
