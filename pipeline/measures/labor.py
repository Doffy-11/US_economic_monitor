"""The Labor market monitor's measures (config/labor.yaml), from BLS series and outside files
(docs/METHODS.md, "Labor market").

compute() gives, for each live indicator, {"lv": level, "d1", "d3", "d6", "d12": changes} by month. What the
changes are depends on the unit: thousands of jobs, percentage points, or percent. A month that
was never published is left out, and so is every value that needs it.
"""

from pipeline.months import shift

CHANGES = {"d1": 1, "d3": 3, "d6": 6, "d12": 12}
PERCENT = ("index", "wage")  # hours, and pay and labor costs: percent changes of the published level
QUARTERLY = ("productivity", "plant", "eci", "weekly")  # releases whose series have a value a quarter
BLS = ("CES", "LNS", "JTS", "PRS", "CIS", "CIU", "LES", "LEU")
PRECISION = 8


def live(cfg: dict) -> list[dict]:
    """The indicators shown on the site."""
    return [r for r in cfg["indicators"] if r["status"] == "live"]


def series_ids(cfg: dict) -> list[str]:
    """Every BLS series to download: those shown, those our calculations use and those for the checks."""
    ids = set(cfg["check_series"]) | {s for pair in cfg["check_changes"].values() for s in pair}
    for r in live(cfg):
        ids |= set(series_of(r))
    return sorted(ids)


def series_of(r: dict) -> list[str]:
    """The BLS series of one indicator."""
    return [s for s in [r.get("series"), r.get("series_yy"), *r.get("from", [])] if s and s[:3] in BLS]


def levels(bls: dict, series: str) -> dict[str, float]:
    """The published values of a series by month, without the empty ones."""
    return {m: r["value"] for m, r in sorted(bls[series].items()) if r["value"] is not None}


def sahm(rate: dict[str, float]) -> dict[str, float]:
    """Three-month average of the unemployment rate less its lowest three-month average of the 12
    months before (Claudia Sahm's rule, on current data). An average needs its three months: with
    October 2025 missing, October to December 2025 have none, no value, and are not among the 12."""
    mean = {
        m: (v + rate[shift(m, -1)] + rate[shift(m, -2)]) / 3
        for m, v in rate.items()
        if shift(m, -1) in rate and shift(m, -2) in rate
    }
    first = min(mean)
    out = {}
    for m, v in mean.items():
        if shift(m, -12) >= first:
            out[m] = v - min(mean[b] for i in range(1, 13) if (b := shift(m, -i)) in mean)
    return out


def own(r: dict, bls: dict) -> dict[str, float]:
    """The level of an indicator we calculate, by its `from` series."""
    parts = [levels(bls, s) for s in r["from"]]
    if r["id"].startswith("own_sahm"):
        return sahm(parts[0])
    if r["survey"] == "flows":  # one flow over the three that leave the same state
        return {
            m: 100 * v / sum(p[m] for p in parts) for m, v in parts[0].items() if all(m in p for p in parts)
        }
    return {
        m: v / parts[1][m] for m, v in parts[0].items() if m in parts[1]
    }  # openings per unemployed person


def changes(level: dict[str, float], unit: str, quarterly: bool = False) -> dict[str, dict]:
    """{"lv", "d1", "d3", "d6", "d12"} by month. Jobs: the change in thousands over one month, and the
    average monthly change over 3 and 12. Percentages and ratios: the difference. Hours, pay and labor
    costs: percent changes, those over 3 months (a quarter) and 6 at a yearly rate; the others have no
    6-month change. A quarterly series has no 1- and no 6-month change."""
    out: dict = {"lv": {}, **{k: {} for k in CHANGES}}
    if unit == "change":  # the publisher gives a monthly change and no level
        return {**out, "d1": dict(level)}
    out["lv"] = dict(level)
    for key, back in CHANGES.items():
        if (quarterly and back in (1, 6)) or (back == 6 and unit not in PERCENT):
            continue
        for m, v in level.items():
            before = level.get(shift(m, -back))
            if before is None:
                continue
            if unit == "jobs":
                out[key][m] = (v - before) / back
            elif unit in PERCENT:
                out[key][m] = 100 * ((v / before) ** (12 / back if back in (3, 6) else 1) - 1)
            else:
                out[key][m] = v - before
    return out


def compute(cfg: dict, bls: dict, outside: dict) -> dict[str, dict]:
    """{indicator: {"lv", "d1", "d3", "d6", "d12"}}, rounded and from the first month shown. An outside source
    that has never been read leaves its indicator out."""
    first, out = cfg["first_month"], {}
    for r in live(cfg):
        source = r.get("from", [None])[0]
        if r.get("series") or r.get("series_yy"):
            level = levels(bls, r.get("series") or r["series_yy"])
        elif source in outside["series"]:
            level = {m: v["value"] for m, v in outside["series"][source]["months"].items()}
        elif source in bls:
            level = own(r, bls)
        else:
            continue
        values = changes(level, r["unit"], r["release"] in QUARTERLY)
        if r.get("series_yy"):  # BLS bases the 12-month change on the series not seasonally adjusted
            values["d12"] = changes(levels(bls, r["series_yy"]), r["unit"], True)["d12"]
            if not r.get("series"):  # no adjusted series: a change over a quarter would mix in the season
                values["d3"] = {}
        out[r["id"]] = {
            k: {m: round(v, PRECISION) for m, v in sorted(months.items()) if m >= first}
            for k, months in values.items()
        }
    return out
