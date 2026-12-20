"""Headline and core CPI and PCE: annualized change over 1, 3, 6 and 12 months.

A change needs only its first and last month. If either was never published the rate is
left empty. CPI uses seasonally adjusted indexes, except over 12 months, as BLS does.
"""

from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

HORIZONS = (1, 3, 6, 12)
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
            m: {h: annualized(year if h == 12 else short, m, h) for h in HORIZONS}
            for m in sorted(short)
        }
        # drop the first year, which has no 12-month rate yet
        first = min(m for m, r in months.items() if r[12] is not None)
        out[key] = {"name": name, "family": family, "average": average(year, page["reference_years"]),
                    "months": {m: r for m, r in months.items() if m >= first}}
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
            change = ((1 + rate / 100) ** (horizon / 12) - 1) * 100
            compared += 1
            if abs(change - row["published"]) > published["tolerance_pp"]:
                problems.append(f"{target['id']} {row['month']}: {change:.3f}, published {row['published']}")
    if not compared:
        problems.append("nothing to compare")
    return {"check": "rates", "status": "fail" if problems else "pass", "problems": problems, "compared": compared}
