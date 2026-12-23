"""Inflation by goods, housing and services: what each adds to core inflation (docs/METHODS.md).

The arithmetic of the two breakdowns with core as the whole. {family: {key: {month: {...}}}}."""

from pipeline.measures import cpi_breakdown as cb
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

KEYS = {"yy": 12, "3m": 3}
PARTS = ("goods", "housing", "services")
PCE = {"core": 374, "goods": 375, "housing": 153, "services": "xh"}
CPI = {"core": "SA0L1E", "goods": "SACL1E", "housing": "SAH1", "all_services": "SASLE"}


def _pce(breakdown: dict) -> dict:
    rows = {r["id"]: r for r in breakdown["rows"]}
    out = {}
    for key, h in KEYS.items():
        core = rows[PCE["core"]]
        out[key] = {}
        for month, rate in core["history"][key].items():
            start, cell = shift(month, -h), {"core": rate, "contribution": {}, "rate": {}}
            for part in PARTS:
                row = rows[PCE[part]]
                share, whole = row["share_history"].get(start), core["share_history"].get(start)
                own = row.get("contribution_rate", row["history"])[key].get(month)
                cell["contribution"][part] = None if None in (share, whole, own) else share / whole * own
                cell["rate"][part] = row["history"][key].get(month)
            out[key][month] = cell
    return out


def _cpi(data: RawData, breakdown: dict, derived: dict) -> dict:
    cpi, rows = cb.Cpi(data), {r["id"]: r for r in breakdown["rows"]}
    months = list(cpi.index(cb.ROOT, False))
    points = {k: cb.contributions(cpi, CPI[k], months, CPI["core"]) for k in ("goods", "housing", "all_services")}
    out = {}
    for key, h in KEYS.items():
        out[key] = {}
        for month, rate in rows[CPI["core"]]["history"][key].items():
            goods, housing, services = (points[k][h].get(month) for k in ("goods", "housing", "all_services"))
            out[key][month] = {"core": rate, "contribution": {
                "goods": goods, "housing": housing, "services": None if None in (housing, services) else services - housing,
            }, "rate": {"goods": rows[CPI["goods"]]["history"][key].get(month), "housing": rows[CPI["housing"]]["history"][key].get(month),
                        "services": (derived.get(month) or {}).get(h)}}
    return out


def compute(data: RawData, breakdown: dict, cpi: dict, gauges: dict) -> dict:
    out = {"pce": _pce(breakdown), "cpi": _cpi(data, cpi, gauges["cpi_services_ex_shelter"])}
    for keys in out.values():
        for key, months in keys.items():
            for cell in months.values():
                points = list(cell["contribution"].values())
                cell["gap"] = None if None in points else sum(points) - cell["core"]
            # months from the first with all three contributions
            first = min(m for m, c in months.items() if c["gap"] is not None)
            keys[key] = {m: c for m, c in sorted(months.items()) if m >= first}
    return out


def check(parts: dict, sources: dict) -> dict:
    """The three parts add up to the core rate within the limit, in every month shown."""
    limits, problems, largest = sources["checks"]["core_parts"], [], {}
    for family, keys in parts.items():
        for key, months in keys.items():
            size, month = max((abs(c["gap"]), m) for m, c in months.items() if c["gap"] is not None)
            largest[f"{family}_{key}"] = {"gap": round(size, 4), "month": month}
            if size > limits[family][key]:
                problems.append(f"{family} {key} {month}: the parts miss core by {size:.3f}, limit {limits[family][key]}")
    return {"check": "core_parts", "status": "fail" if problems else "pass", "problems": problems, "largest_gap_pp": largest}
