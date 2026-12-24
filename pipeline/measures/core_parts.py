"""Inflation by parts: what each part adds to core, and to headline, inflation (docs/METHODS.md).

The arithmetic of the two breakdowns with core as the whole (three parts) or the total (four parts: the same
three after food and energy). {split: {family: {key: {month: {"whole", "contribution", "rate", "gap"}}}}}."""

from pipeline.measures import cpi_breakdown as cb
from pipeline.months import shift
from pipeline.validate.raw import RawData

KEYS = {"yy": 12, "3m": 3}
PARTS = {
    "core": ("goods", "housing", "services"),
    "headline": ("food_energy", "goods", "housing", "services"),
}
PCE = {
    "core": 374,
    "headline": 1,
    "food_energy": (73, 371),
    "goods": (375,),
    "housing": (153,),
    "services": ("xh",),
}
CPI = {
    "core": "SA0L1E",
    "headline": cb.ROOT,
    "food_energy": ("SAF1", "SA0E"),
    "goods": ("SACL1E",),
    "housing": ("SAH1",),
    "all_services": "SASLE",
}


def _yearly(change: float, h: int) -> float:
    """What a point of the change over the window is at the yearly rate of the whole, as for the CPI's
    contributions."""
    return ((1 + change) ** (12 / h) - 1) / change if abs(change) > 1e-9 else 12 / h


def _pce(breakdown: dict, split: str) -> dict:
    rows = {r["id"]: r for r in breakdown["rows"]}
    top, out = rows[PCE[split]], {}

    def point(node, key, month, start):
        """A row's share of the whole at the start of the window times its own rate."""
        row = rows[node]
        share, whole = row["share_history"].get(start), top["share_history"].get(start)
        own, all_ = (
            row.get("contribution_rate", row["history"])[key].get(month),
            top["history"][key].get(month),
        )
        if None in (share, whole, own, all_):
            return None
        if split == "headline" and key == "3m":
            # a large move of energy at a yearly rate is far from its part of the whole: the change over the
            # window is used, at the yearly rate of the whole
            plain = lambda rate: (1 + rate / 100) ** (3 / 12) - 1
            own = 100 * plain(own) * _yearly(plain(all_), 3)
        return share / whole * own

    for key, h in KEYS.items():
        out[key] = {}
        for month, rate in top["history"][key].items():
            cell = {"whole": rate, "contribution": {}, "rate": {}}
            for part in PARTS[split]:
                points = [point(n, key, month, shift(month, -h)) for n in PCE[part]]
                cell["contribution"][part] = None if None in points else sum(points)
                # food and energy together have no price index of their own
                cell["rate"][part] = (
                    rows[PCE[part][0]]["history"][key].get(month) if len(PCE[part]) == 1 else None
                )
            out[key][month] = cell
    return out


def _cpi(data: RawData, breakdown: dict, derived: dict, split: str) -> dict:
    cpi, rows = cb.Cpi(data), {r["id"]: r for r in breakdown["rows"]}
    months, top = list(cpi.index(cb.ROOT, False)), CPI[split]
    points = {
        k: [cb.contributions(cpi, n, months, top) for n in CPI[k]] for k in PARTS[split] if k != "services"
    }
    points["all_services"] = [cb.contributions(cpi, CPI["all_services"], months, top)]
    out = {}
    for key, h in KEYS.items():
        out[key] = {}
        for month, rate in rows[top]["history"][key].items():
            found = {}
            for k, items in points.items():
                values = [p[h].get(month) for p in items]
                found[k] = None if None in values else sum(values)
            services = found.pop("all_services")
            found["services"] = None if None in (found["housing"], services) else services - found["housing"]
            own = {k: rows[CPI[k][0]]["history"][key].get(month) for k in ("goods", "housing")}
            own |= {"services": (derived.get(month) or {}).get(h), "food_energy": None}
            out[key][month] = {
                "whole": rate,
                "contribution": {p: found[p] for p in PARTS[split]},
                "rate": {p: own[p] for p in PARTS[split]},
            }
    return out


def compute(data: RawData, breakdown: dict, cpi: dict, gauges: dict) -> dict:
    """What food and energy, core goods, housing and other core services add to headline inflation, and the
    last three to
        core inflation, for PCE and CPI. `gap` is their sum less the published rate."""
    out = {
        split: {
            "pce": _pce(breakdown, split),
            "cpi": _cpi(data, cpi, gauges["cpi_services_ex_shelter"], split),
        }
        for split in PARTS
    }
    for keys in (k for families in out.values() for k in families.values()):
        for key, months in keys.items():
            for cell in months.values():
                points = list(cell["contribution"].values())
                cell["gap"] = None if None in points else sum(points) - cell["whole"]
            # months from the first with every contribution
            first = min(m for m, c in months.items() if c["gap"] is not None)
            keys[key] = {m: c for m, c in sorted(months.items()) if m >= first}
    return out


def check(parts: dict, sources: dict) -> dict:
    """The parts add up to the published rate within the limit, in every month shown."""
    limits, problems, largest = sources["checks"], [], {}
    for split, families in parts.items():
        for family, keys in families.items():
            for key, months in keys.items():
                size, month = max((abs(c["gap"]), m) for m, c in months.items() if c["gap"] is not None)
                largest[f"{split}_{family}_{key}"] = {"gap": round(size, 4), "month": month}
                limit = limits[f"{split}_parts"][family][key]
                if size > limit:
                    problems.append(
                        f"{split} {family} {key} {month}: the parts miss it by {size:.3f}, limit {limit}"
                    )
    return {
        "check": "core_parts",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "largest_gap_pp": largest,
    }
