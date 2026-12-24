"""Outside files (Federal Reserve Banks, the Board, the Treasury, the University of Michigan), fetched
from each publisher's own site (never FRED).

Each source is fetched and parsed on its own. A source that is late, missing or changed is
reported and skipped: the export keeps its last good data, with its date, and the BLS and BEA
update goes on. Files are kept as received, write-once, under data/raw/<source>/<date>/.
These series are shown as published and never enter our own calculations.

parse() returns {series id: {month: {key: value}}}, keys among "3m", "6m", "yy" (rates on our definitions) and
"value" (a level: an expectation, an index or a contribution), with "months" as "YYYY-MM" (a nowcast has the
days of its estimates); "preliminary": 1 marks a value its publisher will replace. A quarterly or yearly
source has values only at the months of its own surveys: nothing is filled in between."""

import csv
import hashlib
import io
import json
import re
import zipfile
from datetime import UTC, date, datetime
from datetime import time as clock
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

import pandas as pd

from pipeline.fetch.common import FetchError, http, retrieved_on

UA = {"User-Agent": "US-Economic-Monitor (public, non-commercial; data pipeline)"}


class Store:
    """Write-once files under root/<source>/<date>/<name>, like the BLS and BEA store."""

    def __init__(self, root: Path, source: str, today: date | None = None):
        self.dir = root / source
        self.today = today or datetime.now(UTC).date()

    def latest(self, name: str) -> Path | None:
        """The newest copy of a file."""
        found = sorted(self.dir.glob(f"*/{name}"))
        return found[-1] if found else None

    def fresh(self, name: str, max_age_days: int) -> Path | None:
        """The newest copy of a file, if it is at most `max_age_days` old."""
        last = self.latest(name)
        if last and (self.today - date.fromisoformat(last.parent.name)).days <= max_age_days:
            return last
        return None

    def save(self, name: str, body: bytes) -> Path:
        """Writes a download, with the time beside it; the first copy of a day stands."""
        folder = self.dir / self.today.isoformat()
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / name
        if path.exists():
            return path  # write-once: the copy of the day stands
        path.write_bytes(body)
        meta = {
            "retrieved_at": datetime.now(UTC).isoformat(timespec="microseconds"),
            "sha256": hashlib.sha256(body).hexdigest(),
        }
        path.with_suffix(".meta").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        return path


MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")


def _month(value) -> str | None:
    """ "1988m1", "2026-11-01", 202611, "Nov-26", a datetime: "YYYY-MM"; None for anything else."""
    if isinstance(value, (datetime, pd.Timestamp)):
        return f"{value.year}-{value.month:02d}"
    text = str(value).strip()
    named = re.match(r"^([A-Za-z]{3})-(\d{2})$", text)
    if named and named.group(1).lower() in MONTHS:
        return f"20{named.group(2)}-{MONTHS.index(named.group(1).lower()) + 1:02d}"
    for pattern in (r"^(\d{4})m(\d{1,2})$", r"^(\d{4})-(\d{1,2})(?:-\d{1,2})?", r"^(\d{4})(\d{2})$"):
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
    """The Dallas Fed's trimmed mean PCE inflation rate, over 6 months annualized and over 12 months."""
    f = _excel(body, 0)
    head = next(i for i in range(10) if "12-month" in [str(x) for x in f.iloc[i]])
    return _series(
        f,
        head + 1,
        0,
        {
            ("dallas_trimmed", "6m"): _column(f, head, "6-month"),
            ("dallas_trimmed", "yy"): _column(f, head, "12-month"),
        },
    )


def sf_cyclical(body: bytes) -> dict:
    """Each group's own rate, and its contribution to core PCE inflation, both y/y, as published."""
    f = _excel(body, "Data")
    part = _column(f, 0, "Cyclical core PCE contribution (y/y)")
    return _series(
        f,
        1,
        0,
        {
            ("sf_cyclical", "yy"): _column(f, 0, "Cyclical core PCE inflation (y/y)"),
            ("sf_acyclical", "yy"): _column(f, 0, "Acyclical core PCE inflation (y/y)"),
            ("sf_cyclical_contribution", "value"): part,
            # the Bank's heading reads "Ayclical", so the next column is found by the rest of it
            ("sf_acyclical_contribution", "value"): _column(
                f, 0, "clical core PCE contribution (y/y)", after=part + 1
            ),
        },
    )


def sf_supply_demand(body: bytes) -> dict:
    """The San Francisco Fed's supply-driven, demand-driven and ambiguous contributions to y/y PCE inflation,
    headline
        and core, in percentage points."""
    f = _excel(body, "Data")
    cols = {}
    for scope in ("core", "headline"):
        for part, label in (
            ("supply", "Supply-driven"),
            ("demand", "Demand-driven"),
            ("ambiguous", "Ambiguous"),
        ):
            cols[(f"sf_{part}_{scope}", "value")] = _column(
                f, 0, f"{label}{' Inflation' if part != 'ambiguous' else ''} ({scope}, y/y)"
            )
    return _series(f, 1, 0, cols)


def sf_ismi(body: bytes) -> dict:
    """The San Francisco Fed's Inflation Shock Momentum Index."""
    f = _excel(body, "Data")
    return _series(f, 1, 0, {("sf_ismi", "value"): _column(f, 0, "ISM Index")})


def ny_mct(body: bytes) -> dict:
    """The New York Fed's Multivariate Core Trend of PCE inflation: the estimate, without its band."""
    f = pd.read_csv(io.BytesIO(body), header=None, encoding="utf-8-sig", dtype=str)
    head = next(i for i in range(8) if str(f.iloc[i, 0]).strip().lower() == "column name")
    date_col = _column(f, head, "Date")
    first = _column(f, head, "MCT")  # lower band, estimate, upper band: the estimate is the middle
    return _series(f, head + 1, date_col, {("ny_mct", "value"): first + 1})


SCE_GROUPS = {
    "age_u40": "Age Under 40",
    "age_40_60": "Age 40-60",
    "age_o60": "Age Over 60",
    "edu_hs": "Education High School or Less",
    "edu_some": "Education Some College",
    "edu_ba": "Education BA or Higher",
    "inc_u50": "Income under 50k",
    "inc_50_100": "Income 50-100k",
    "inc_o100": "Income Over 100k",
}


def ny_sce(body: bytes) -> dict:
    """Households' median expected inflation 1, 3 and 5 years ahead, and expected price changes of single
    items and of
        homes, from the New York Fed's Survey of Consumer Expectations."""
    f = _excel(body, "Inflation expectations")
    head = next(i for i in range(10) if any("Median one-year ahead" in str(x) for x in f.iloc[i]))
    out = _series(
        f,
        head + 1,
        0,
        {
            ("ny_sce_1y", "value"): _column(f, head, "Median one-year ahead expected"),
            ("ny_sce_3y", "value"): _column(f, head, "Median three-year ahead expected"),
            ("ny_sce_5y", "value"): _column(f, head, "Median five-year ahead expected"),
        },
    )
    # one-year change in the price of single items, and of homes
    f = _excel(body, "Commodity expectations")
    head = next(i for i in range(10) if "Rent" in [str(x).strip() for x in f.iloc[i]])
    out |= _series(
        f,
        head + 1,
        0,
        {
            (f"ny_sce_{key}", "value"): _column(f, head, label)
            for key, label in (
                ("gas", "Gas"),
                ("food", "Food"),
                ("rent", "Rent"),
                ("medical", "Medical care"),
                ("college", "College education"),
            )
        },
    )
    f = _excel(body, "Home price expectations")
    head = next(i for i in range(10) if any("Median expected home price change" in str(x) for x in f.iloc[i]))
    out |= _series(
        f, head + 1, 0, {("ny_sce_home", "value"): _column(f, head, "Median expected home price change")}
    )
    # one-year-ahead inflation by group: the first of the sheet's three blocks (then 3 and 5 years)
    f = _excel(body, "Inflation expectations Demo")
    head = next(i for i in range(10) if "Age Under 40" in [str(x).strip() for x in f.iloc[i]])
    three = _column(f, head - 1, "Median three-year ahead")
    cols = {(f"ny_sce_{key}", "value"): _column(f, head, label) for key, label in SCE_GROUPS.items()}
    if max(cols.values()) >= three or "one-year" not in str(f.iloc[head - 1, 0]).lower():
        raise FetchError("the blocks of the sheet by group have moved")
    return out | _series(f, head + 1, 0, cols)


def atlanta_sticky(body: bytes) -> dict:
    """The Atlanta Fed's sticky and flexible CPI, all items and core, over 3 months annualized and over 12
    months."""
    f = _excel(body, "Data")
    cols = {}
    for series, label in (
        ("atl_flexible", "Flexible CPI (monthly)"),
        ("atl_core_flexible", "Core Flexible CPI (monthly)"),
        ("atl_sticky", "Sticky CPI (monthly)"),
        ("atl_core_sticky", "Core Sticky CPI (monthly)"),
    ):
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
    # the longer-run question, "per year over the next five to 10 years", asked once a quarter
    f = _excel(body, "Quarterly - Long-Term Infl Exp")
    if "five to 10 years" not in str(f.iloc[0, 0]).lower():
        raise FetchError("the longer-run question has changed")
    out |= _series(f, 3, 0, {("atl_bie_long", "value"): _column(f, 2, "Mean")})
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


def michigan(bodies: dict) -> dict:
    """Median expected price change, next year and next 5 to 10 years. The monthly file has the
    history; the current table and the home page say whether the latest month is preliminary."""

    def read(body, first):
        out: dict = {}
        for row in pd.read_csv(io.BytesIO(body), header=None, dtype=str, names=range(20)).itertuples(
            index=False
        ):
            name = re.match(r"^\s*([A-Za-z]{3})[a-z]*\b(.*)$", str(row[0]))
            year = re.match(r"^\s*(\d{4})", str(row[1]))
            if not name or not year or name.group(1).lower() not in MONTHS:
                continue
            m = f"{year.group(1)}-{MONTHS.index(name.group(1).lower()) + 1:02d}"
            prelim = "(p" in f"{row[0]} {row[1]} {row[2]}".lower()
            values = (
                [v for v in (_number(x) for x in row[2:]) if v is not None]
                if first is None
                else [_number(row[first]), _number(row[first + 1])]
            )
            for key, v in zip(("mich_1y", "mich_5y"), values):
                if v is not None:
                    out.setdefault(key, {})[m] = {"value": v, **({"preliminary": 1} if prelim else {})}
        return out

    out = read(bodies["monthly"], 2)
    for key, months in read(bodies["current"], None).items():
        for m, r in months.items():
            if m not in out.get(key, {}) or "preliminary" in r:
                out.setdefault(key, {})[m] = r
    page = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", bodies["home"].decode("utf-8", "replace"))))
    state = re.search(r"(Preliminary|Final) Results for ([A-Z][a-z]+) (\d{4})", page)
    if not state:
        raise FetchError("the home page no longer says whether results are preliminary")
    if state.group(1) == "Preliminary":
        m = f"{state.group(3)}-{MONTHS.index(state.group(2)[:3].lower()) + 1:02d}"
        for months in out.values():
            if m in months:
                months[m]["preliminary"] = 1
    return out


def richmond(bodies: dict) -> dict:
    """Average percent change in prices paid and received, not seasonally adjusted: over the last
    12 months, and expected over the next 12 (the horizon each release states)."""
    out: dict = {}
    names = {
        "mfg": ("nsa_mfg_pct_chg_prcs_pd", "nsa_mfg_pct_chg_prcs_recd"),
        "svc": ("nsa_svc_pct_chg_prcs_pd", "nsa_svc_prcs_recd"),
    }
    for sector, (paid, received) in names.items():
        f = _excel(bodies[sector], 0)
        heads = [str(x).strip() for x in f.iloc[0]]
        cols = {}
        for what, name in (("paid", paid), ("received", received)):
            for when, end in (("past", "_c"), ("next", "_e")):
                if name + end not in heads:
                    raise FetchError(f"column not found: {name + end!r}")
                cols[(f"ric_{sector}_{what}_{when}", "value")] = heads.index(name + end)
        out |= _series(f, 1, 0, cols)
    return out


def _quarters(frame: pd.DataFrame, start: int, date_col: int, value_col: int, month: int) -> dict:
    """{month: {"value"}} from dates written "2026.4": a quarter's survey sits on the month of the
    quarter in which it is taken (`month`: 1, 2 or 3)."""
    out = {}
    for row in frame.iloc[start:].itertuples(index=False):
        q = re.match(r"^(\d{4})\.([1-4])0?$", str(row[date_col]).strip())
        v = _number(row[value_col])
        if q and v is not None:
            out[f"{q.group(1)}-{(int(q.group(2)) - 1) * 3 + month:02d}"] = {"value": v}
    return out


def cleveland_sofie(body: bytes) -> dict:
    """CEOs' mean expected CPI inflation: next 12 months (every quarter), and the average over the
    next 5 years (each October). Surveys are taken in the first month of the quarter."""
    out = {}
    for key, sheet, words in (
        ("sofie_1y", "Question_1", "over the next 12 months"),
        ("sofie_5y", "Question_2C", "over the next 5 years"),
    ):
        f = _excel(body, sheet)
        top = " ".join(str(x) for x in f.iloc[:4, 0])
        if words not in top or "Consumer Price Index" not in top:
            raise FetchError(f"{sheet}: the question has changed")
        out[key] = _quarters(f, 4, 0, 1, 1)
    return out


def cleveland_infexp(body: bytes) -> dict:
    """The Bank's model of expected inflation; the file has fractions."""
    f = _excel(body, "Expected Inflation")
    heads = [str(x).strip() for x in f.iloc[0]]
    out = _series(
        f, 1, 0, {(f"cle_{n}y", "value"): heads.index(f"{n} year Expected Inflation") for n in (1, 5, 10)}
    )
    return {k: {m: {"value": r["value"] * 100} for m, r in v.items()} for k, v in out.items()}


def _csv_columns(body: bytes, columns: dict) -> dict:
    f = pd.read_csv(io.BytesIO(body), header=None, dtype=str, encoding="utf-8-sig")
    heads = [str(x).strip() for x in f.iloc[0]]
    missing = [c for c in columns.values() if c not in heads]
    if missing:
        raise FetchError(f"columns not found: {missing}")
    return _series(f, 1, 0, {(k, "value"): heads.index(c) for k, c in columns.items()})


def ny_empire(body: bytes) -> dict:
    """Prices paid and received by New York State manufacturers, now and six months ahead: diffusion indexes,
    seasonally adjusted."""
    return _csv_columns(
        body,
        {
            "esms_paid_now": "PPCDISA",
            "esms_paid_next": "PPFDISA",
            "esms_received_now": "PRCDISA",
            "esms_received_next": "PRFDISA",
        },
    )


def ny_leaders(body: bytes) -> dict:
    """Prices paid and received by service firms of the New York region, now and six months ahead: diffusion
    indexes, not adjusted."""
    return _csv_columns(
        body,
        {
            "bls_paid_now": "PPCDINA",
            "bls_paid_next": "PPFDINA",
            "bls_received_now": "PRCDINA",
            "bls_received_next": "PRFDINA",
        },
    )


def _dallas_survey(body: bytes, columns: dict) -> dict:
    f = _excel(body, 0)
    heads = [str(x).strip() for x in f.iloc[0]]
    missing = [c for c in columns.values() if c not in heads]
    if missing:
        raise FetchError(f"columns not found: {missing}")
    return _series(f, 1, 0, {(k, "value"): heads.index(c) for k, c in columns.items()})


def dallas_tmos(body: bytes) -> dict:
    """Prices of raw materials paid and of finished goods received by Texas manufacturers, now and six months
    ahead."""
    return _dallas_survey(
        body,
        {
            "tmos_paid_now": "prm",
            "tmos_paid_next": "fprm",
            "tmos_received_now": "pfg",
            "tmos_received_next": "fpfg",
        },
    )


def dallas_tssos(body: bytes) -> dict:
    """Input and selling prices of Texas service firms, now and six months ahead."""
    return _dallas_survey(
        body,
        {
            "tssos_paid_now": "inp",
            "tssos_paid_next": "finp",
            "tssos_received_now": "sell",
            "tssos_received_next": "fsell",
        },
    )


def philly_spf(bodies: dict) -> dict:
    """Medians, on the middle month of the survey's quarter. CPI over the next year is the Bank's
    own four-quarter figure; the next quarter's PCE and core PCE are annualized quarterly rates."""
    out: dict = {}

    def add(key, frame, column):
        heads = [str(x).strip() for x in frame.iloc[0]]
        year, quarter, col = heads.index("YEAR"), heads.index("QUARTER"), heads.index(column)
        for row in frame.iloc[1:].itertuples(index=False):
            v = _number(row[col])
            if v is not None:
                out.setdefault(key, {})[f"{int(row[year])}-{int(row[quarter]) * 3 - 1:02d}"] = {"value": v}

    add("spf_cpi_1y", _excel(bodies["inflation"], "INFLATION"), "INFCPI1YR")
    for key, sheet, column in (
        ("spf_cpi_10y", "CPI10", "CPI10"),
        ("spf_pce_10y", "PCE10", "PCE10"),
        ("spf_pce_q", "PCE", "PCE3"),
        ("spf_core_q", "COREPCE", "COREPCE3"),
    ):
        add(key, _excel(bodies["median"], sheet), column)
    return out


class _Tables(HTMLParser):
    """Every table of a page as rows of cell texts."""

    def __init__(self):
        super().__init__()
        self.tables, self.cell = [], False

    def handle_starttag(self, tag, attrs):
        """Opens a table, a row or a cell."""
        if tag == "table":
            self.tables.append([])
        elif tag == "tr" and self.tables:
            self.tables[-1].append([])
        elif tag in ("td", "th") and self.tables and self.tables[-1]:
            self.tables[-1][-1].append("")
            self.cell = True

    def handle_endtag(self, tag):
        """Closes a cell."""
        if tag in ("td", "th"):
            self.cell = False

    def handle_data(self, data):
        """Adds text to the open cell."""
        if self.cell and self.tables[-1] and self.tables[-1][-1]:
            self.tables[-1][-1][-1] += data


def fomc_table(body: bytes, day: str) -> dict:
    """The medians of one Summary of Economic Projections (Table 1): {series: value}. A series is
    a measure and how many years ahead of the meeting's year ("y0" to "y3"), or the longer run."""
    rows = _fomc_rows(body, day)
    out = {}
    for key, name in (("pce", "PCE inflation"), ("core", "Core PCE inflation")):
        for head, v in _fomc_medians(rows, name, day).items():
            out[f"fomc_{key}_{'long' if head == 'Longer run' else f'y{int(head) - int(day[:4])}'}"] = v
    return out


def _fomc_rows(body: bytes, day: str) -> list[list[str]]:
    reader = _Tables()
    reader.feed(body.decode("utf-8", "replace"))
    rows = [[re.sub(r"\s+", " ", c).strip() for c in row] for row in (reader.tables or [[]])[0]]
    if (
        len(rows) < 3
        or not re.match(r"^Median ?1?$", rows[0][1] if len(rows[0]) > 1 else "")
        or "Longer run" not in rows[1]
    ):
        raise FetchError(f"projections of {day}: the table has changed")
    return rows


def _fomc_medians(rows: list[list[str]], name: str, day: str) -> dict:
    """{"2026": median, ..., "Longer run": median} of one row of the table."""
    heads = [h for h in rows[1] if h != "Variable"]
    n = heads.index("Longer run") + 1  # the first block of columns holds the medians
    row = next((r for r in rows if re.sub(r" ?\d$", "", r[0]) == name), None)
    if row is None:
        raise FetchError(f"projections of {day}: no row {name!r}")
    return {head: v for head, cell in zip(heads[:n], row[1 : n + 1]) if (v := _number(cell)) is not None}


def fomc_sep(bodies: dict) -> dict:
    """The FOMC's median projections, by the month of the meeting that made them."""
    out: dict = {}
    for day, body in sorted(bodies.items()):
        for key, v in fomc_table(body, day).items():
            out.setdefault(key, {})[f"{day[:4]}-{day[4:6]}"] = {"value": v}
    return out


def fomc_unemployment(bodies: dict) -> dict:
    """The median longer-run unemployment rate of each set of projections."""
    out = {}
    for day, body in sorted(bodies.items()):
        rows = _fomc_rows(body, day)
        out[f"{day[:4]}-{day[4:6]}"] = {"value": _fomc_medians(rows, "Unemployment rate", day)["Longer run"]}
    return {"fomc_unemployment_long": out}


def fomc_gdp(bodies: dict) -> dict:
    """The median longer-run growth of real GDP of each set of projections."""
    out = {}
    for day, body in sorted(bodies.items()):
        rows = _fomc_rows(body, day)
        out[f"{day[:4]}-{day[4:6]}"] = {"value": _fomc_medians(rows, "Change in real GDP", day)["Longer run"]}
    return {"fomc_gdp_long": out}


def _day(value) -> str | None:
    return value.date().isoformat() if isinstance(value, datetime) else None


def _quarter_end(year: int, quarter: int) -> str:
    return f"{year}-{quarter * 3:02d}"


def _estimates(source: str, found: dict) -> dict:
    """{(quarter, day): value} as one series a quarter: {"gdpnow:2026-12": {"2026-12-23": {"value": 0.8}}}."""
    out: dict = {}
    for (quarter, day), v in sorted(found.items()):
        out.setdefault(f"{source}:{quarter}", {})[day] = {"value": round(v, 8)}
    return out


def gdpnow(body: bytes) -> dict:
    """The Atlanta Fed's estimates of real GDP growth, by quarter and date. Three sheets, and in each only the
    date, the quarter and the estimate: the quarter under way (side by side, a block a month), the quarters
    since the model went live in 2014, and those before, from 2011."""
    import openpyxl

    book = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    found = {}
    for name in ("TrackingDeepArchives", "TrackingArchives"):
        rows = book[name].iter_rows(values_only=True)
        head = [str(c).strip() for c in next(rows)]
        d, q, v = (head.index(x) for x in ("Forecast Date", "Quarter being forecasted", "GDP Nowcast"))
        for r in rows:
            if (day := _day(r[d])) and (end := _day(r[q])) and (value := _number(r[v])) is not None:
                found[end[:7], day] = value
    rows = [r for r in book["CurrentQtrEvolution"].iter_rows(values_only=True)]
    columns = [i for i, c in enumerate(rows[0]) if c == "Date"]
    if not columns or any(rows[0][i + 2] != "GDP*" for i in columns):
        raise FetchError("gdpnow: the sheet of the quarter under way has changed")
    start = re.search(r"Initial GDPNow (\d\d):Q([1-4]) forecast", str(rows[1][1]))
    if not start:
        raise FetchError("gdpnow: the quarter under way is not named")
    quarter = _quarter_end(2000 + int(start[1]), int(start[2]))
    for r in rows[1:]:
        for i in columns:
            if (day := _day(r[i])) and (value := _number(r[i + 2])) is not None:
                found[quarter, day] = value
    return _estimates("gdpnow", found)


def ny_nowcast(bodies: dict) -> dict:
    """The New York Fed's estimates, by quarter and date: a column a quarter, a row a week. The file to August
    2021 also has quarters before 2016, which the Bank rebuilt afterwards: they are left out."""
    found = {}
    for name in ("before", "current"):
        f = _excel(bodies[name], "Forecasts By Quarter")
        head = next(i for i in range(len(f)) if str(f.iloc[i, 0]).strip() == "Forecast Date")
        quarters = {
            i: _quarter_end(int(m[1]), int(m[2]))
            for i, c in enumerate(f.iloc[head])
            if (m := re.match(r"(\d{4})Q([1-4])$", str(c).strip()))
        }
        for r in f.iloc[head + 1 :].itertuples(index=False):
            if day := _day(r[0]):
                found |= {
                    (q, day): v
                    for i, q in quarters.items()
                    if q >= "2016" and (v := _number(r[i])) is not None
                }
    return _estimates("ny_nowcast", found)


def bea_first(body: bytes) -> dict:
    """The first growth rate of real GDP that BEA published for each quarter, and the day: the last estimate
    listed under the quarter in its file of every estimate."""
    f = _excel(body, "Vintage History")
    out, quarter = {}, None
    for r in f.itertuples(index=False):
        if m := re.match(r"(\d{4})Q([1-4])$", str(r[0]).strip()):
            quarter = _quarter_end(int(m[1]), int(m[2]))
        elif (
            quarter
            and (day := re.match(r"([A-Z][a-z]{2}) (\d{1,2}), (\d{4})", str(r[6])))
            and (v := _number(r[4])) is not None
        ):
            out[quarter] = {
                "value": v,
                "day": f"{day[3]}-{MONTHS.index(day[1].lower()) + 1:02d}-{int(day[2]):02d}",
                "name": str(r[1]).strip(),
            }
    if any(x.pop("name") not in ("Advance", "Initial") for x in out.values()):
        raise FetchError("bea_first: a quarter does not end with its first estimate")
    return {"bea_first": out}


def _census(body: bytes) -> dict:
    """{(category, type of number): {month: value}}, seasonally adjusted, whole country, from one of the
    Bureau's zip files: a table for each code (category, type of number, period), then the numbers by code."""
    with zipfile.ZipFile(io.BytesIO(body)) as z:
        text = z.read(next(n for n in z.namelist() if n.endswith("-mf.csv"))).decode("utf-8-sig", "replace")
    parts: dict = {}
    for line in text.replace("\r", "").split("\n"):
        if re.match(r"^[A-Z][A-Z ]+$", line):
            part = parts.setdefault(line, [])
        elif parts and line.strip():
            part.append(line)
    code = {
        name: {r[0]: r[1] for r in csv.reader(parts[name])}
        for name in ("CATEGORIES", "DATA TYPES", "GEO LEVELS")
    }
    periods = {r[0]: r[1] for r in csv.reader(parts["TIME PERIODS"])}
    out: dict = {}
    for r in csv.DictReader(parts["DATA"]):
        # `et_idx` numbers the margins of error, in the files that have them
        if (
            r["is_adj"] == "1"
            and r.get("et_idx", "0") == "0"
            and code["GEO LEVELS"][r["geo_idx"]] == "US"
            and (v := _number(r["val"])) is not None
        ):
            name, year = periods[r["per_idx"]].split("-")
            out.setdefault((code["CATEGORIES"][r["cat_idx"]], code["DATA TYPES"][r["dt_idx"]]), {})[
                f"{year}-{MONTHS.index(name.lower()) + 1:02d}"
            ] = v
    return out


def _values(months: dict) -> dict:
    return {m: {"value": v} for m, v in sorted(months.items())}


def census_retail(body: bytes) -> dict:
    """Retail and food services sales, seasonally adjusted, millions of dollars."""
    return {"census_retail": _values(_census(body)["44X72", "SM"])}


def census_construction(body: bytes) -> dict:
    """Thousands of homes: permits, starts and completions at a yearly rate, and those under construction at
    the end of the month."""
    found = _census(body)
    return {
        f"census_{name}": _values(found[code, "TOTAL"])
        for name, code in (
            ("permits", "APERMITS"),
            ("starts", "ASTARTS"),
            ("under_construction", "UNDERCONST"),
            ("completions", "ACOMPLETIONS"),
        )
    }


def census_home_sales(body: bytes) -> dict:
    """New single-family homes sold, thousands at a yearly rate."""
    return {"census_home_sales": _values(_census(body)["ASOLD", "TOTAL"])}


M3 = {
    "shipments_total": ("MTM", "VS"),
    "shipments_durable": ("MDM", "VS"),
    "shipments_core_capital": ("NXA", "VS"),
    "orders_total": ("MTM", "NO"),
    "orders_durable": ("MDM", "NO"),
    "orders_durable_ex_transport": ("DXT", "NO"),
    "orders_capital": ("NDE", "NO"),
}


def census_m3(bodies: dict) -> dict:
    """Manufacturers' shipments and orders, millions of dollars. The full report covers all; the advance
    report on durable goods comes a week or more before it, with one month more and the month before revised.
    Until the full report has that month, both are taken from the advance report, so that the change is the
    one it publishes. "preliminary" marks the new month."""
    full, advance = _census(bodies["full"]), _census(bodies["advance"])
    out = {}
    for name, code in M3.items():
        months = _values(full[code])
        early = advance.get(code, {})
        last = max(months)
        if early and max(early) > last:
            months |= {
                m: {"value": v} | ({"preliminary": 1} if m > last else {})
                for m, v in sorted(early.items())
                if m >= last
            }
        out[f"census_m3_{name}"] = months
    return out


G17 = {
    "ip_total": "B50001",
    "ip_manufacturing": "B00004",
    "ip_durable_goods_manufacturing": "GMFD",
    "ip_motor_vehicles_and_parts": "G3361T3",
    "ip_nondurable_goods_manufacturing": "GMFN",
    "ip_mining": "G21",
    "ip_utilities": "G2211A2",
    "ip_consumer_goods": "B51000",
    "ip_business_equipment": "B52100",
    "ip_defense_and_space_equipment": "B52300",
    "ip_construction_supplies": "B54100",
    "ip_materials": "B53000",
}
CAPACITY = {
    "cu_total_industry": "B50001",
    "cu_manufacturing": "B00004",
    "cu_mining": "G21",
    "cu_utilities": "G2211A2",
}
G17_NAMES = {
    "Total IP": "ip_total",
    "Manufacturing": "ip_manufacturing",
    "Durable manufacturing": "ip_durable_goods_manufacturing",
    "Motor vehicles and parts": "ip_motor_vehicles_and_parts",
    "Nondurable manufacturing": "ip_nondurable_goods_manufacturing",
    "Mining": "ip_mining",
    "Utilities": "ip_utilities",
    "Consumer goods": "ip_consumer_goods",
    "Business equipment": "ip_business_equipment",
    "Defense and space equipment": "ip_defense_and_space_equipment",
    "Construction supplies": "ip_construction_supplies",
    "Materials": "ip_materials",
}


def _g17(body: bytes, codes: dict) -> dict:
    """The Board's text file: one line a year for each series, the code in quotes, the year and up to twelve
    months."""
    found: dict = {}
    for line in body.decode("latin-1").splitlines():
        m = re.match(r'^"([A-Z0-9._]+)"\s+(\d{4})\s+(.+)$', line)
        if m:
            found.setdefault(m[1], {}).update(
                {f"{m[2]}-{i + 1:02d}": {"value": float(v)} for i, v in enumerate(m[3].split())}
            )
    return {name: found[code] for name, code in codes.items()}


def g17_changes(text: str) -> dict:
    """{series: {month: published change from the month before, "yy": (month, change over 12 months)}} of the
    release's Table 1, for our check."""
    lines = text[
        text.index(
            "Industrial Production: Market and Industry Group Summary\n Percent change, seasonally adjusted"
        ) :
    ].splitlines()
    head = next(i for i, x in enumerate(lines) if x.strip().startswith("Item"))
    names = [
        x.lower() for x in re.findall(r"([A-Z][a-z]{2})[a-z]*\.?(?:\[[rp]\])", lines[head].split("|")[5])
    ]
    years = re.findall(r"\d{4}", lines[head - 1].split("|")[5])
    out: dict = {}
    for line in lines[head + 1 :]:
        cells = line.split("|")
        name = G17_NAMES.get(cells[0].strip())
        if len(cells) < 7 or not name or name in out or not cells[5].strip():
            continue
        year, months = int(years[0]), {}
        for i, (label, value) in enumerate(zip(names, cells[5].split(), strict=True)):
            if i and MONTHS.index(label) < MONTHS.index(names[i - 1]):
                year += 1
            last = f"{year}-{MONTHS.index(label) + 1:02d}"
            months[last] = float(value)
        out[name] = months | {"yy": (last, float(cells[6].split()[0]))}
    return out


def frb_g17(bodies: dict) -> dict:
    """Industrial production, 2022 = 100, and capacity utilization, percent, seasonally adjusted. The third
    file, the release, is read for the check of our changes."""
    published = {
        f"check_{name}": {m: {"value": v} for m, v in found.items() if m != "yy"}
        | {found["yy"][0]: {"value": found[found["yy"][0]], "yy": found["yy"][1]}}
        for name, found in g17_changes(bodies["release"].decode("latin-1").replace("\r", "")).items()
    }
    if set(published) != {f"check_{n}" for n in G17}:
        raise FetchError("frb_g17: the release's Table 1 lacks a series")
    return _g17(bodies["ip"], G17) | _g17(bodies["utilization"], CAPACITY) | published


def frb_g17_diffusion(body: bytes) -> dict:
    """The diffusion indexes of industrial production, as published: the percent of series that rose over 1, 3
    or 6 months, plus half of those with no change."""
    return _g17(body, {f"ip_diffusion_{n}": f"DIFFUSION_{n}" for n in (1, 3, 6)})


def fhfa_hpi(body: bytes) -> dict:
    """The purchase-only house price index of the United States, seasonally adjusted, January 1991 = 100."""
    f = _excel(body, 0)
    head = next(i for i in range(10) if str(f.iloc[i, 0]).strip() == "Month")
    column = next(i for i, x in enumerate(f.iloc[head]) if re.sub(r"\s+", " ", str(x)).strip() == "USA (SA)")
    return _series(f, head + 1, 0, {("fhfa_hpi", "value"): column})


def sf_tfp(body: bytes) -> dict:
    """Total factor productivity of the business sector, percent change at a yearly rate, as published (400
    times the change in the log)."""
    f = _excel(body, "quarterly")
    head = next(i for i in range(10) if str(f.iloc[i, 0]).strip() == "date")
    names = [str(x).strip() for x in f.iloc[head]]
    out: dict = {"tfp_unadjusted": {}, "tfp_utilization_adjusted": {}}
    for i in range(head + 1, len(f)):
        quarter = re.match(r"^(\d{4}):Q([1-4])$", str(f.iloc[i, 0]).strip())
        for series, name in (("tfp_unadjusted", "dtfp"), ("tfp_utilization_adjusted", "dtfp_util")):
            if quarter and (v := _number(f.iloc[i, names.index(name)])) is not None:
                out[series][_quarter_end(int(quarter[1]), int(quarter[2]))] = {"value": v}
    return out


def sf_weather(bodies: dict) -> dict:
    """The Bank's weather-adjusted change in payroll jobs, in thousands, no-regional-heterogeneity model.
    Its full file gives the BLS change and the effect of the weather; the adjusted change is the
    first less the second, as in the Bank's file of recent months. The two must agree over the last
    six months, those of the Bank's table; before that the file of recent months keeps older
    estimates, up to 2 thousand jobs apart on 23 December 2026."""
    f = _excel(bodies["all"], "Data")
    row = next(i for i in range(len(f)) if str(f.iloc[i, 0]).strip() == "Time")
    effect = _column(f, row, "employment change (thousands; No-Regional")
    official = _column(f, row, "Official BLS")
    out = {}
    for i in range(row + 1, len(f)):
        found = re.match(r"([A-Z][a-z]{2})[a-z]*\.? (\d{4})$", str(f.iloc[i, 0]).strip())
        a, b = _number(f.iloc[i, official]), _number(f.iloc[i, effect])
        if found and a is not None and b is not None:
            out[f"{found[2]}-{MONTHS.index(found[1].lower()) + 1:02d}"] = {"value": round(a - b, 8)}
    recent = pd.read_csv(io.BytesIO(bodies["recent"]), encoding="utf-8-sig")
    column = next(c for c in recent.columns if c.startswith("Weather-adj ("))
    for day, value in list(zip(recent["Date"], recent[column]))[-6:]:
        month, _, year = str(day).split("/")
        ours = out.get(f"{year}-{int(month):02d}")
        if ours is None or abs(ours["value"] - float(value)) > 0.0051:
            raise FetchError(f"sf_weather: the Bank's two files differ in {year}-{int(month):02d}")
    return {"sf_weather": out}


def _qpc_files(spec: dict, store: Store) -> list[Path]:
    """The survey's quarterly tables, found on its page for each year. A quarter already on disk is
    not downloaded again."""
    paths = []
    for year in range(spec["first_year"], store.today.year + 1):
        try:
            page = http("GET", spec["url"].format(year=year), headers=UA).decode("utf-8", "replace")
        except FetchError:
            if year == store.today.year:
                break  # no page before the year's first quarter is out
            raise
        for link in sorted(set(re.findall(r'href="([^"]*q[1-4]\.xlsx?)"', page))):
            quarter = re.search(r"q([1-4])\.(xlsx?)$", link)
            name = f"census_qpc_{year}Q{quarter[1]}.{quarter[2]}"
            paths.append(
                store.latest(name)
                or store.save(
                    name, http("GET", f"https:{link}" if link.startswith("//") else link, headers=UA)
                )
            )
    if not paths:
        raise FetchError("census_qpc: no table found")
    return paths


def _qpc(bodies: dict, words: tuple[str, ...]) -> dict:
    """Share of plants below full capacity that name one reason, all manufacturing; `words`: the reason's
    names. Until 2021 the reasons are rows and the first column is all manufacturing; since 2022 the reasons
    are columns. The files of 2013 give the question's number in place of its words."""
    out = {}
    for quarter, body in bodies.items():
        value = None
        for name, f in pd.read_excel(io.BytesIO(body), sheet_name=None, header=None).items():
            if name == "Checkbox":
                row = next(i for i in range(len(f)) if str(f.iloc[i, 0]).strip() in words)
                if "All Manufacturing" not in str(f.iloc[3, 1]) + str(f.iloc[4, 1]):
                    raise FetchError(f"census_qpc: {quarter}: the first column is not all manufacturing")
                value = _number(f.iloc[row, 1])
            elif name == "Table 3b":
                head = next(i for i in range(len(f)) if words[0] in [str(x).strip() for x in f.iloc[i]])
                column = [str(x).strip() for x in f.iloc[head]].index(words[0])
                row = next(i for i in range(len(f)) if str(f.iloc[i, 1]).startswith("All Manufacturing"))
                value = _number(f.iloc[row, column])
        if value is None:
            raise FetchError(f"census_qpc: {quarter}: no value")
        out[f"{quarter[:4]}-{int(quarter[5]) * 3:02d}"] = {"value": value}
    return out


def census_qpc(bodies: dict) -> dict:
    """Percent of manufacturing plants below full capacity that name a shortage of labor as a reason, from the
    Census
        Bureau's plant capacity survey."""
    return {
        "census_qpc": _qpc(
            bodies,
            ("Insufficient supply of labor", "Insufficient supply of local labor force/skills", "54", "54.0"),
        )
    }


def plant_capacity(bodies: dict) -> dict:
    """Two other reasons, from the files the Labor market monitor downloads."""
    return {
        "plant_materials": _qpc(bodies, ("Insufficient supply of materials", "52", "52.0")),
        "plant_orders": _qpc(bodies, ("Insufficient orders", "53", "53.0")),
    }


# The Atlanta Fed's Wage Growth Tracker: {sheet: {column heading: indicator of config/labor.yaml}}.
_WGT = {
    "Overall": "overall",
    "Services": "services",
    "Full-time": "full_time",
    "College degree": "college_degree",
    "Age 25-54": "age_25_54",
    "Female": "female",
    "Male": "male",
    "Job Stayer": "job_stayer",
    "Job Switcher": "job_switcher",
    "Paid Hourly": "paid_hourly",
    "Overall: Weighted": "overall_weighted",
    "Overall: Weighted 97": "overall_weighted_97",
    "Overall: Weekly Basis": "overall_weekly_basis",
    "Overall: 25/20 trimmed mean": "overall_25_20_trimmed_mean",
    "Lower 1/2 of wage distn": "lower_half_of_wages",
    "Upper 1/2 of wage distn": "upper_half_of_wages",
}
WGT = {
    "data_overall": {h: f"wgt_{k}" for h, k in _WGT.items()},
    "data_chart2": {
        "Overall: 25th percentile": "wgt_25th_percentile",
        "Overall: 75th percentile": "wgt_75th_percentile",
        "Overall: Median": "wgt_median",
        "Overall: Mean": "wgt_mean",
    },
    "Alternative WGT": {h: f"wgtalt_{k}" for h, k in _WGT.items()},
    **{
        sheet: {h: f"wgt12_{k}" for h, k in cols.items()}
        for sheet, cols in {
            "Race": {"White": "white", "Non-white": "nonwhite"},
            "Education": {
                "High school of less": "high_school_or_less",
                "Associates degree": "associate_s_degree",
                "Bachelors degree or higher": "bachelor_s_degree_or_higher",
            },
            "Age": {"16-24": "age_16_24", "25-54": "age_25_54", "55+": "age_55_and_over"},
            "Sex": {"Male": "male", "Female": "female"},
            "Occupation": {
                "Professional and management": "professional_and_management_occupations",
                "Service": "service_occupations",
                "OPTICS": "office_production_transportation_"
                "installation_construction_and_sales_occupations_optics",
            },
            "Industry": {
                "Construction and mining": "construction_and_mining",
                "Education and health": "education_and_health",
                "Finance and business services": "finance_and_business_services",
                "Leisure and hospitality and other services": "leisure_hospitality_and_other_services",
                "Manufacturing": "manufacturing",
                "Public administration": "public_administration",
                "Trade and transportation": "trade_and_transportation",
            },
            "Census Divisions": {
                n: n.lower().replace(" ", "_")
                for n in (
                    "New England",
                    "Middle Atlantic",
                    "East North Central",
                    "West North Central",
                    "South Atlantic",
                    "East South Central",
                    "West South Central",
                    "Mountain",
                    "Pacific",
                )
            },
            "Full-Time or Part-Time": {
                "Usually Full-time": "usually_full_time",
                "Usually Part-time": "usually_part_time",
            },
            "Job Switcher": {"Job Stayer": "job_stayer", "Job Switcher": "job_switcher"},
            "MSA or non-MSA": {"MSA": "metropolitan_areas", "non-MSA": "outside_metropolitan_areas"},
            "Average Wage Quartile": {
                "Lowest quartile of wage distribution": "lowest_quarter_of_wages",
                "2nd quartile of wage distribution": "second_quarter_of_wages",
                "3rd quartile of wage distribution": "third_quarter_of_wages",
                "Highest quartile of wage distribution": "highest_quarter_of_wages",
                "Lowest half of wage distribution": "lower_half_of_wages",
                "Upper half of wage distribution": "upper_half_of_wages",
            },
            "Paid Hourly": {"Paid Hourly": "paid_hourly", "Not Paid Hourly": "not_paid_hourly"},
            "Overall 12ma": {
                "Overall: Weighted": "overall_weighted",
                "Overall: Weighted 97": "overall_weighted_97",
            },
        }.items()
    },
}


def excel_number(value) -> float | None:
    """A number, also from a cell the file formats as a date: Excel counts days from 1899-12-31, so
    5.1 shows as 5 January 1900, 02:24."""
    if isinstance(value, (datetime, pd.Timestamp)):
        return round((value - datetime(1899, 12, 31)).total_seconds() / 86400, 6)
    if isinstance(value, clock):  # below one day: a time
        return round((value.hour * 3600 + value.minute * 60 + value.second) / 86400, 6)
    return _number(value)


def atlanta_wgt(body: bytes) -> dict:
    """Every cut of the tracker, by indicator. "." is a month without a value."""
    out = {}
    for sheet, f in pd.read_excel(io.BytesIO(body), sheet_name=list(WGT), header=None).items():
        head = next(i for i in range(6) if str(f.iloc[i, 1]).strip() not in ("", "nan"))
        names = [str(x).strip() for x in f.iloc[head]]
        for heading, series in WGT[sheet].items():
            if heading not in names:
                raise FetchError(f"atlanta_wgt: {sheet}: column not found: {heading}")
            column = names.index(heading)
            out[series] = {
                m: {"value": v}
                for row in f.iloc[head + 1 :].itertuples(index=False)
                if (m := _month(row[0])) and (v := excel_number(row[column])) is not None
            }
            if any(abs(x["value"]) > 50 for x in out[series].values()):
                raise FetchError(f"atlanta_wgt: {sheet}: {heading}: not a growth rate")
    return out


def indeed(bodies: dict) -> dict:
    """Posted wage growth in the United States, monthly and as a 3-month average, in percent: the
    total from the file by country, the job categories from the file by sector."""
    out: dict = {}
    for name, body in bodies.items():
        f = pd.read_csv(io.BytesIO(body))
        for row in f[f["jobcountry"] == "US"].to_dict("records"):
            key = "overall" if name == "country" else re.sub(r"[^a-z]+", "_", row["sector"].lower())
            for column, kind in (
                ("posted_wage_growth_yoy", "monthly"),
                ("posted_wage_growth_yoy_3moavg", "3_month_average"),
            ):
                if (v := _number(row[column])) is not None:
                    out.setdefault(f"indeed_{key}_{kind}", {})[_month(row["month"])] = {
                        "value": round(100 * v, 8)
                    }
    return out


def frb_cie(body: bytes) -> dict:
    """The Federal Reserve Board's Index of Common Inflation Expectations, scaled to forecasters' and to
    households' expectations."""
    return _csv_columns(body, {"cie_spf": "CIE_spf", "cie_mich": "CIE_mich"})


def frb_dkw(body: bytes) -> dict:
    """The TIPS model's daily file: the last day published in each month, as published."""
    lines = body.decode("utf-8", "replace").splitlines()
    head = next(i for i, line in enumerate(lines) if line.startswith('"date"'))
    f = pd.read_csv(io.StringIO("\n".join(lines[head:])))
    out: dict = {"dkw_5y": {}, "dkw_10y": {}}
    for d, a, b in sorted(zip(f["date"].astype(str), f["exp.inflation.5"], f["exp.inflation.10"])):
        for key, v in (("dkw_5y", _number(a)), ("dkw_10y", _number(b))):
            if v is not None:
                out[key][d[:7]] = {"value": v}
    return out


PARSERS = {
    "dallas_trimmed": dallas,
    "sf_cyclical": sf_cyclical,
    "sf_supply_demand": sf_supply_demand,
    "sf_ismi": sf_ismi,
    "ny_mct": ny_mct,
    "ny_sce": ny_sce,
    "atlanta_sticky": atlanta_sticky,
    "atlanta_bie": atlanta_bie,
    "michigan": michigan,
    "richmond": richmond,
    "cleveland_sofie": cleveland_sofie,
    "cleveland_infexp": cleveland_infexp,
    "ny_empire": ny_empire,
    "ny_leaders": ny_leaders,
    "dallas_tmos": dallas_tmos,
    "dallas_tssos": dallas_tssos,
    "philly_spf": philly_spf,
    "fomc_sep": fomc_sep,
    "fomc_unemployment": fomc_unemployment,
    "fomc_gdp": fomc_gdp,
    "gdpnow": gdpnow,
    "ny_nowcast": ny_nowcast,
    "bea_first": bea_first,
    "census_retail": census_retail,
    "sf_weather": sf_weather,
    "census_qpc": census_qpc,
    "plant_capacity": plant_capacity,
    "census_construction": census_construction,
    "census_home_sales": census_home_sales,
    "census_m3": census_m3,
    "frb_g17": frb_g17,
    "frb_g17_diffusion": frb_g17_diffusion,
    "fhfa_hpi": fhfa_hpi,
    "sf_tfp": sf_tfp,
    "atlanta_wgt": atlanta_wgt,
    "indeed": indeed,
    "frb_cie": frb_cie,
    "frb_dkw": frb_dkw,
}
KINDS = {"daily_treasury_yield_curve": "nominal", "daily_treasury_real_yield_curve": "real"}


def fetch(spec: dict, root: Path, refresh: bool = False, today: date | None = None) -> list[Path]:
    """Download one source's files (today's copy is reused unless `refresh`). Raises FetchError."""
    store = Store(root, spec.get("folder", spec["id"]), today)
    if spec.get("reuse"):  # files another monitor downloads, read from its folder
        return [p for p in sorted(store.dir.glob("*/*")) if p.suffix != ".meta"]
    if spec["format"] == "qpc":
        return _qpc_files(spec, store)
    if spec["format"] == "files":  # one source, several files: {name: {url, format}}
        paths = []
        for name, file in spec["files"].items():
            name = f"{spec['id']}_{name}.{file['format']}"
            hit = None if refresh else store.fresh(name, 0)
            paths.append(hit or store.save(name, http("GET", file["url"], headers=UA)))
        return paths
    if spec["format"] == "fomc":
        # the calendar lists the meetings with projections since 2021; earlier ones are in the
        # configuration. A page already on disk is not downloaded again, except the latest
        calendar = store.fresh("fomc_calendar.html", 0) if not refresh else None
        calendar = calendar or store.save("fomc_calendar.html", http("GET", spec["url"], headers=UA))
        found = dict(
            re.findall(
                r"(/monetarypolicy/fomcprojtable?(\d{8})\.htm)", calendar.read_text("utf-8", "replace")
            )
        )
        pages = {day: f"/monetarypolicy/fomcprojtabl{day}.htm" for day in map(str, spec["earlier"])} | {
            day: path for path, day in found.items()
        }
        paths = [calendar]
        for day, path in sorted(pages.items()):
            name = f"fomc_projections_{day}.html"
            hit = store.fresh(name, 0) if day == max(pages) else store.latest(name)
            paths.append(
                hit or store.save(name, http("GET", f"https://www.federalreserve.gov{path}", headers=UA))
            )
        return paths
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
            paths.append(
                hit or store.save(name, http("GET", spec["url"].format(year=year, type=type_), headers=UA))
            )
    return paths


def parse(spec: dict, root: Path) -> tuple[dict, str, str | None]:
    """The latest files of one source on disk: (series, retrieval date, last day of daily data
    or None). Raises on any problem."""
    store = Store(root, spec.get("folder", spec["id"]))
    if spec["format"] == "treasury":
        bodies, dates = {}, []
        for path in sorted(store.dir.glob("*/*.csv")):
            type_, year = path.stem.rsplit("_", 1)
            bodies[(KINDS[type_], year)] = path.read_bytes()  # later dates replace earlier ones
            dates.append(retrieved_on(path))
        if not bodies:
            raise FetchError(f"{spec['id']}: no file on disk")
        try:
            series, last_day = treasury(bodies), through(bodies)
        except Exception as exc:  # noqa: BLE001 - as below: a changed file never stops the run
            raise FetchError(f"{spec['id']}: the file has changed ({type(exc).__name__}: {exc})") from None
        if not all(series.values()):
            raise FetchError(f"{spec['id']}: no values found")
        return series, max(dates), last_day
    if spec["format"] == "files":
        found = {
            name: store.latest(f"{spec['id']}_{name}.{file['format']}")
            for name, file in spec["files"].items()
        }
    elif spec["format"] == "qpc":
        found = {p.stem.rsplit("_", 1)[1]: p for p in sorted(store.dir.glob("*/census_qpc_*.xls*"))}
    elif spec["format"] == "fomc":
        found = {p.stem.rsplit("_", 1)[1]: p for p in sorted(store.dir.glob("*/fomc_projections_*.html"))}
    else:
        found = {"": store.latest(f"{spec['id']}.{spec['format']}")}
    if not found or None in found.values():
        raise FetchError(f"{spec['id']}: no file on disk")
    try:
        bodies = {name: path.read_bytes() for name, path in found.items()}
        series = PARSERS[spec["id"]](bodies if spec["format"] in ("files", "fomc", "qpc") else bodies[""])
    except FetchError:
        raise
    except Exception as exc:  # noqa: BLE001 - a changed file: report it, keep the last good data
        raise FetchError(f"{spec['id']}: the file has changed ({type(exc).__name__}: {exc})") from None
    if not series or not any(series.values()):
        raise FetchError(f"{spec['id']}: no values found")
    return series, max(retrieved_on(p) for p in found.values()), None
