"""Headline and core CPI and PCE: m/m, 3m ann., 6m ann. and y/y; quarterly q/q ann. and y/y.

m/m is the percent change from the previous month, not annualized, as BLS and BEA publish it.
3m ann. and 6m ann. are compounded to a yearly rate. y/y is the change over 12 months.
A change needs only its first and last month. If either was never published the rate is
left empty. CPI uses seasonally adjusted indexes, except for y/y, as BLS does.
Quarters use the average index of their three months, and only complete quarters.
"""

from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

HORIZONS = (1, 3, 6, 12)
ANNUALIZED = (3, 6)  # m/m and y/y are plain percent changes
MEASURES = (
    ("cpi_headline", "Headline CPI", "cpi", "all_items"),
    ("cpi_core", "Core CPI", "cpi", "core"),
    ("pce_headline", "Headline PCE", "pce", "all_items"),
    ("pce_core", "Core PCE", "pce", "core"),
)


def annualized(levels: dict, month: str, horizon: int) -> float | None:
    now, then = levels.get(month), levels.get(shift(month, -horizon))
    if now is None or then is None:
        return None
    return ((now / then) ** (12 / horizon) - 1) * 100


def change(levels: dict, month: str, horizon: int) -> float | None:
    """m/m and y/y as plain changes, 3 and 6 months annualized."""
    if horizon in ANNUALIZED:
        return annualized(levels, month, horizon)
    now, then = levels.get(month), levels.get(shift(month, -horizon))
    return None if now is None or then is None else (now / then - 1) * 100


def quarter_of(month: str) -> str:
    return f"{month[:4]}Q{(int(month[5:7]) - 1) // 3 + 1}"


def quarterly(levels: dict) -> dict:
    """{"2026Q3": average index} for quarters with all three months published."""
    groups: dict = {}
    for month, value in levels.items():
        if value is not None:
            groups.setdefault(quarter_of(month), []).append(value)
    return {q: sum(v) / 3 for q, v in sorted(groups.items()) if len(v) == 3}


def previous_quarter(q: str, back: int = 1) -> str:
    n = int(q[:4]) * 4 + int(q[5]) - 1 - back
    return f"{n // 4}Q{n % 4 + 1}"


def quarters(short: dict, year: dict) -> dict:
    """{quarter: {"qq": q/q ann., "yy": y/y}} for complete quarters; a missing side is None."""
    sa, plain = quarterly(short), quarterly(year)
    if not sa:
        return {}
    # every quarter from the first to the last complete one; an incomplete quarter has no rates,
    # so a chart shows a gap there instead of joining its neighbours
    every, q = [], min(sa)
    while q <= max(sa):
        every.append(q)
        q = previous_quarter(q, -1)
    out = {}
    for q in every:
        before, last_year = sa.get(previous_quarter(q)), plain.get(previous_quarter(q, 4))
        out[q] = {"qq": None if before is None or q not in sa else ((sa[q] / before) ** 4 - 1) * 100,
                  "yy": None if last_year is None or q not in plain else (plain[q] / last_year - 1) * 100}
    first = min((q for q, r in out.items() if r["yy"] is not None), default=None)
    return {q: r for q, r in out.items() if first and q >= first}


def average(levels: dict, years: list[int]) -> float:
    """Compound yearly rate from the December before the first year to the last December."""
    first, last = years
    return ((levels[f"{last}-12"] / levels[f"{first - 1}-12"]) ** (1 / (last - first + 1)) - 1) * 100


def compute(data: RawData, categories: dict, page: dict) -> dict:
    """{id: {name, family, average, months: {month: {horizon: rate}}}}"""
    out = {}
    for key, name, family, aggregate in MEASURES:
        ids = categories[family]["aggregates"][aggregate]
        if family == "cpi":
            levels = {a: {m: r["value"] for m, r in data.bls[ids[a]].items()} for a in ("sa", "nsa")}
            short, year = levels["sa"], levels["nsa"]
        else:
            short = year = data.bea["U20404"][ids["price"]]
        months = {
            m: {h: change(year if h == 12 else short, m, h) for h in HORIZONS}
            for m in sorted(short)
        }
        # drop the first year, which has no 12-month rate yet
        first = min(m for m, r in months.items() if r[12] is not None)
        out[key] = {"name": name, "family": family, "average": average(year, page["reference_years"]),
                    "months": {m: r for m, r in months.items() if m >= first},
                    "quarters": quarters(short, year)}
    return out


def check(rates: dict, published: dict) -> dict:
    """The exported 1 and 12-month rates match the published changes, gaps included."""
    problems, compared = [], 0
    for target in published["targets"]:
        key, horizon = target["id"].rsplit("_", 1)
        horizon = int(horizon.rstrip("m"))
        for row in target["months"]:
            rate = rates[key]["months"].get(row["month"], {}).get(horizon)
            if rate is None or row["published"] is None:
                if rate is not None or row["published"] is not None:
                    problems.append(f"{target['id']} {row['month']}: only one side has a value")
                continue
            # m/m and y/y are exported as plain changes; others would be de-annualized here
            change = rate if horizon not in ANNUALIZED else ((1 + rate / 100) ** (horizon / 12) - 1) * 100
            compared += 1
            if abs(change - row["published"]) > published["tolerance_pp"]:
                problems.append(f"{target['id']} {row['month']}: {change:.3f}, published {row['published']}")
    if not compared:
        problems.append("nothing to compare")
    return {"check": "rates", "status": "fail" if problems else "pass", "problems": problems, "compared": compared}
