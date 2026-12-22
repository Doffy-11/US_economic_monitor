"""Federal Reserve Bank and Treasury files, fetched from each publisher's own site (never FRED).

Each source is fetched and parsed on its own. A source that is late, missing or changed is
reported and skipped: the export keeps its last good data, with its date, and the BLS and BEA
update goes on. Files are kept as received, write-once, under data/raw/<source>/<date>/.
These series are shown as published and never enter our own calculations.

parse() returns {series id: {month: {key: value}}}, keys among "3m", "6m", "yy" (rates on our
definitions) and "value" (a level: an expectation, an index or a contribution), with "months"
as "YYYY-MM".
"""

import io
import re
from datetime import UTC, date, datetime
from pathlib import Path

import pandas as pd

from pipeline.fetch.common import FetchError, http

UA = {"User-Agent": "US-Inflation-Monitor (public, non-commercial; data pipeline)"}


class Store:
    """Write-once files under root/<source>/<date>/<name>, like the BLS and BEA store."""

    def __init__(self, root: Path, source: str, today: date | None = None):
        self.dir = root / source
        self.today = today or datetime.now(UTC).date()

    def latest(self, name: str) -> Path | None:
        found = sorted(self.dir.glob(f"*/{name}"))
        return found[-1] if found else None

    def fresh(self, name: str, max_age_days: int) -> Path | None:
        last = self.latest(name)
        if last and (self.today - date.fromisoformat(last.parent.name)).days <= max_age_days:
            return last
        return None

    def save(self, name: str, body: bytes) -> Path:
        folder = self.dir / self.today.isoformat()
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        if path.exists():
            return path  # write-once: the copy of the day stands
        path.write_bytes(body)
        return path


def _month(value) -> str | None:
    """"1988m1", "2026-11-01", 202611, a datetime: "YYYY-MM"; None for anything else."""
    if isinstance(value, (datetime, pd.Timestamp)):
        return f"{value.year}-{value.month:02d}"
    text = str(value).strip()
    for pattern in (r"^(\d{4})m(\d{1,2})$", r"^(\d{4})-(\d{2})(?:-\d{2})?", r"^(\d{4})(\d{2})$"):
        m = re.match(pattern, text)
        if m:
            return f"{m.group(1)}-{int(m.group(2)):02d}"
    return None


def _number(value) -> float | None:
    try:
        x = float(value)
    except (TypeError, ValueError):
        return None
    return None if x != x else x  # NaN


def _column(frame: pd.DataFrame, header_row: int, text: str, after: int = 0) -> int:
    """The index of the first column (from `after`) whose header contains `text`."""
    for i, cell in enumerate(frame.iloc[header_row]):
        if i >= after and text.lower() in str(cell).lower():
            return i
    raise FetchError(f"column not found: {text!r}")


def _series(frame: pd.DataFrame, start: int, date_col: int, columns: dict) -> dict:
    """{series: {month: {key: value}}} from rows `start` on; columns: {(series, key): index}."""
    out: dict = {}
    for row in frame.iloc[start:].itertuples(index=False):
        m = _month(row[date_col])
        if not m:
            continue
        for (series, key), i in columns.items():
            v = _number(row[i])
            if v is not None:
                out.setdefault(series, {}).setdefault(m, {})[key] = v
    return out


def _excel(body: bytes, sheet) -> pd.DataFrame:
    return pd.read_excel(io.BytesIO(body), sheet_name=sheet, header=None)


def dallas(body: bytes) -> dict:
    f = _excel(body, 0)
    head = next(i for i in range(10) if "12-month" in [str(x) for x in f.iloc[i]])
    return _series(f, head + 1, 0, {("dallas_trimmed", "6m"): _column(f, head, "6-month"), ("dallas_trimmed", "yy"): _column(f, head, "12-month")})


def sf_cyclical(body: bytes) -> dict:
    f = _excel(body, "Data")
    return _series(f, 1, 0, {("sf_cyclical", "yy"): _column(f, 0, "Cyclical core PCE inflation (y/y)"),
                             ("sf_acyclical", "yy"): _column(f, 0, "Acyclical core PCE inflation (y/y)")})


def sf_supply_demand(body: bytes) -> dict:
    f = _excel(body, "Data")
    cols = {}
    for scope in ("core", "headline"):
        for part, label in (("supply", "Supply-driven"), ("demand", "Demand-driven"), ("ambiguous", "Ambiguous")):
            cols[(f"sf_{part}_{scope}", "value")] = _column(f, 0, f"{label}{' Inflation' if part != 'ambiguous' else ''} ({scope}, y/y)")
    return _series(f, 1, 0, cols)


def sf_ismi(body: bytes) -> dict:
    f = _excel(body, "Data")
    return _series(f, 1, 0, {("sf_ismi", "value"): _column(f, 0, "ISM Index")})


def ny_mct(body: bytes) -> dict:
    f = pd.read_csv(io.BytesIO(body), header=None, encoding="utf-8-sig", dtype=str)
    head = next(i for i in range(8) if str(f.iloc[i, 0]).strip().lower() == "column name")
    date_col = _column(f, head, "Date")
    first = _column(f, head, "MCT")  # lower band, estimate, upper band: the estimate is the middle
    return _series(f, head + 1, date_col, {("ny_mct", "value"): first + 1})


def ny_sce(body: bytes) -> dict:
    f = _excel(body, "Inflation expectations")
    head = next(i for i in range(10) if any("Median one-year ahead" in str(x) for x in f.iloc[i]))
    return _series(f, head + 1, 0, {("ny_sce_1y", "value"): _column(f, head, "Median one-year ahead expected"),
                                    ("ny_sce_3y", "value"): _column(f, head, "Median three-year ahead expected"),
                                    ("ny_sce_5y", "value"): _column(f, head, "Median five-year ahead expected")})


def atlanta_sticky(body: bytes) -> dict:
    f = _excel(body, "Data")
    cols = {}
    for series, label in (("atl_flexible", "Flexible CPI (monthly)"), ("atl_core_flexible", "Core Flexible CPI (monthly)"),
                          ("atl_sticky", "Sticky CPI (monthly)"), ("atl_core_sticky", "Core Sticky CPI (monthly)")):
        start = next(i for i, c in enumerate(f.iloc[0]) if str(c).strip() == label)
        cols[(series, "3m")] = _column(f, 0, "3-mo a.r.", start)
        cols[(series, "yy")] = _column(f, 0, "12mo", start)
    return _series(f, 1, 0, cols)


def atlanta_bie(body: bytes) -> dict:
    """Year-ahead expected unit cost growth (question 4), mean, in percent (the file has fractions)."""
    f = _excel(body, "BIE Survey results")
    q4 = _column(f, 1, "Projecting ahead")
    mean = _column(f, 2, "Mean", q4)
    out = _series(f, 3, 0, {("atl_bie", "value"): mean})
    return {k: {m: {"value": r["value"] * 100} for m, r in v.items()} for k, v in out.items()}


def treasury(bodies: dict) -> dict:
    """Monthly averages of daily breakeven inflation, from the par nominal and par real (TIPS)
    yield curves: 5 and 10 years (nominal minus real), and the 5-year rate 5 years ahead,
    ((1 + b10)^10 / (1 + b5)^5)^(1/5) - 1. The real curve starts at 5 years, so there is no
    1-year breakeven."""
    days: dict = {}
    for (kind, _year), body in bodies.items():
        f = pd.read_csv(io.BytesIO(body), dtype=str)
        f.columns = [c.strip().lower() for c in f.columns]
        for row in f.itertuples(index=False):
            r = dict(zip(f.columns, row))
            d = datetime.strptime(r["date"], "%m/%d/%Y").date()
            for tenor in ("5", "10"):
                v = _number(r.get(f"{tenor} yr"))
                if v is not None:
                    days.setdefault(d, {})[f"{kind}{tenor}"] = v
    monthly: dict = {}
    for d, r in sorted(days.items()):
        if all(k in r for k in ("nominal5", "real5", "nominal10", "real10")):
            b5, b10 = r["nominal5"] - r["real5"], r["nominal10"] - r["real10"]
            fwd = (((1 + b10 / 100) ** 10 / (1 + b5 / 100) ** 5) ** (1 / 5) - 1) * 100
            monthly.setdefault(f"{d.year}-{d.month:02d}", []).append((b5, b10, fwd))
    out: dict = {"treasury_be5": {}, "treasury_be10": {}, "treasury_5y5y": {}}
    for m, vals in monthly.items():
        for i, key in enumerate(out):
            out[key][m] = {"value": sum(v[i] for v in vals) / len(vals)}
    return out


def through(bodies: dict) -> str | None:
    """The last day with both curves: the latest month's average runs to it."""
    last = None
    for body in bodies.values():
        f = pd.read_csv(io.BytesIO(body), dtype=str)
        for text in f[f.columns[0]]:
            d = datetime.strptime(text, "%m/%d/%Y").date()
            last = d if last is None or d > last else last
    return last.isoformat() if last else None


PARSERS = {"dallas_trimmed": dallas, "sf_cyclical": sf_cyclical, "sf_supply_demand": sf_supply_demand, "sf_ismi": sf_ismi,
           "ny_mct": ny_mct, "ny_sce": ny_sce, "atlanta_sticky": atlanta_sticky, "atlanta_bie": atlanta_bie}
KINDS = {"daily_treasury_yield_curve": "nominal", "daily_treasury_real_yield_curve": "real"}


def fetch(spec: dict, root: Path, refresh: bool = False, today: date | None = None) -> list[Path]:
    """Download one source's files (today's copy is reused unless `refresh`). Raises FetchError."""
    store = Store(root, spec["id"], today)
    if spec["format"] != "treasury":
        name = f"{spec['id']}.{spec['format']}"
        hit = None if refresh else store.fresh(name, 0)
        return [hit or store.save(name, http("GET", spec["url"], headers=UA))]
    paths = []
    for year in range(spec["first_year"], store.today.year + 1):
        for type_ in KINDS:
            name = f"{type_}_{year}.csv"
            # past years change rarely: downloaded again once a year
            hit = store.fresh(name, 365 if year < store.today.year else 0)
            if refresh and year == store.today.year:
                hit = None
            paths.append(hit or store.save(name, http("GET", spec["url"].format(year=year, type=type_), headers=UA)))
    return paths


def parse(spec: dict, root: Path) -> tuple[dict, str, str | None]:
    """The latest files of one source on disk: (series, retrieval date, last day of daily data
    or None). Raises on any problem."""
    store = Store(root, spec["id"])
    if spec["format"] == "treasury":
        bodies, dates = {}, []
        for path in sorted(store.dir.glob("*/*.csv")):
            type_, year = path.stem.rsplit("_", 1)
            bodies[(KINDS[type_], year)] = path.read_bytes()  # later dates replace earlier ones
            dates.append(path.parent.name)
        if not bodies:
            raise FetchError(f"{spec['id']}: no file on disk")
        return treasury(bodies), max(dates), through(bodies)
    last = store.latest(f"{spec['id']}.{spec['format']}")
    if not last:
        raise FetchError(f"{spec['id']}: no file on disk")
    try:
        series = PARSERS[spec["id"]](last.read_bytes())
    except FetchError:
        raise
    except Exception as exc:  # a changed file: report it, keep the last good data
        raise FetchError(f"{spec['id']}: the file has changed ({type(exc).__name__}: {exc})") from None
    if not series or not any(series.values()):
        raise FetchError(f"{spec['id']}: no values found")
    return series, last.parent.name, None
