"""CPI breakdown: every published CPI item, nested, with rates and contributions.

Arithmetic on BLS indexes and relative importance, as in docs/METHODS.md, "CPI breakdown". The
tree is in config/categories.yaml (cpi_breakdown). A contribution adds up each month's change at
that month's own weight; it is compared with the effect BLS publishes, and one that does not
match is withheld.
"""

from pipeline.measures.pce_breakdown import HORIZONS, KEYS, RECENT, as_rate, cumulative
from pipeline.months import shift, span
from pipeline.validate.raw import RawData

ROOT = "SA0"
WEIGHT = "Relative Importance"
EFFECT = {1: "1 Month Effect on All Items", 12: "12 Month Effect on All Items"}
CARRY = 6  # months a weight may be carried forward by prices, within a year of weights


def nodes(cfg: dict) -> list[dict]:
    """Rows in BLS order: {id, parent, depth}."""
    out = []

    def walk(node, parent, depth):
        out.append({"id": node, "parent": parent, "depth": depth})
        for child in cfg["children"].get(node, []):
            walk(child, node, depth + 1)

    walk(ROOT, None, 0)
    return out


def number(text) -> float | None:
    """BLS's text as a number; None where it printed none."""
    return None if text in (None, "-", "") else float(text)


class Cpi:
    """The CPI's items by their BLS code, with their indexes and weights."""

    def __init__(self, data: RawData):
        self.rows = data.bls
        self._index: dict = {}

    def series(self, node: str, adjusted: bool) -> str:
        """BLS's series ID of an item: the seasonally adjusted index if asked for and published, otherwise the
        unadjusted one."""
        return f"CUSR0000{node}" if adjusted and f"CUSR0000{node}" in self.rows else f"CUUR0000{node}"

    def index(self, node: str, adjusted: bool) -> dict:
        """{month: published index}, oldest first; months never published are left out."""
        key = self.series(node, adjusted)
        if key not in self._index:
            self._index[key] = {
                m: r["value"] for m, r in sorted(self.rows[key].items()) if r["value"] is not None
            }
        return self._index[key]

    def printed(self, node: str, month: str) -> float | None:
        """The weight printed with this month's index: that of the month before."""
        return number(self.rows[f"CUUR0000{node}"].get(month, {}).get("aspects", {}).get(WEIGHT))

    def effect(self, node: str, month: str, horizon: int) -> float | None:
        """The effect on all items that BLS publishes (adjusted for one month)."""
        keys = [f"CUSR0000{node}", f"CUUR0000{node}"] if horizon == 1 else [f"CUUR0000{node}"]
        for key in keys:
            value = number(self.rows.get(key, {}).get(month, {}).get("aspects", {}).get(EFFECT[horizon]))
            if value is not None:
                return value
        return None

    def weight(self, node: str, month: str, following: str | None = None) -> float | None:
        """Relative importance in `month`, percent of all items: printed, or else the last printed
        one carried forward by prices. `following` is the item's next published month: its printed
        weight is used if none can be carried."""
        found = self.printed(node, shift(month, 1))
        if found is not None or month[5:] == "12":
            return found
        own, whole = self.index(node, False), self.index(ROOT, False)
        if month in own and month in whole:
            for back in range(CARRY):
                at = shift(month, -back)
                before, found = shift(at, -1), self.printed(node, at)
                if found is not None and before in own and before in whole:
                    return found * (own[month] / own[before]) / (whole[month] / whole[before])
                if before[5:] == "12":
                    break
        return self.printed(node, following) if following else None

    def chain(self, node: str, adjusted: bool, part_of: str) -> dict:
        """{published month: (running sum of effects, steps so far with no weight)}. A window's
        contribution is the difference of two running sums, over the total's index at its start."""
        own, plain = self.index(node, adjusted), self.index(node, False)
        whole, whole_plain = self.index(part_of, adjusted), self.index(part_of, False)
        months = [m for m in own if m in whole]
        out, running, missing = {}, 0.0, 0
        for month, following in zip(months, [*months[1:], None]):
            out[month] = (running, missing)
            if following is None:
                break
            weight = self.weight(node, month, following)
            base = 100.0 if part_of == ROOT else self.weight(part_of, month, following)
            if weight is None or not base or month not in plain or month not in whole_plain:
                missing += 1
                continue
            share = weight / base
            if adjusted:
                share *= (own[month] / plain[month]) / (whole[month] / whole_plain[month])
            running += share * (own[following] / own[month] - 1) * whole[month]
        return out


def contributions(cpi: Cpi, node: str, months: list[str], part_of: str = ROOT) -> dict:
    """{horizon: {month: points of the total's rate}}: over the window, times the ratio of the
    total's annualized rate to its change at 3 and 6 months."""
    out = {}
    for h in HORIZONS:
        chain, whole = cpi.chain(node, h != 12, part_of), cpi.index(part_of, h != 12)
        out[h] = {}
        for month in months:
            start = shift(month, -h)
            if month not in chain or start not in chain or chain[month][1] != chain[start][1]:
                continue
            value = (chain[month][0] - chain[start][0]) / whole[start] * 100
            if h in (3, 6):
                change = whole[month] / whole[start] - 1
                value *= as_rate(change, h) / (change * 100) if abs(change) > 1e-9 else 12 / h
            out[h][month] = value
    return out


def names(sources: dict) -> dict:
    """{item code: BLS name}, from the list of series."""
    return {
        s["id"][8:]: s["name"].removeprefix("CPI-U: ")
        for s in sources["series"]
        if s["id"].startswith("CUUR0000")
    }


def compute(data: RawData, sources: dict, categories: dict) -> dict:
    """Every item of the CPI: its relative importance, its rates and its contributions to inflation, now and
    over time."""
    cpi = Cpi(data)
    limit = sources["checks"]["cpi_breakdown"]["effect_tolerance_pp"]
    months = list(cpi.index(ROOT, False))
    latest = months[-1]
    before = shift(latest, -1)
    out = {"as_of": latest, "rows": []}
    for row in nodes(categories["cpi_breakdown"]):
        node = row["id"]
        own = cpi.index(node, False)
        # every month the item itself was published, also where the all-items index was not
        rates = {
            h: {
                m: v
                for m in cpi.index(node, h != 12)
                if (v := as_rate(cumulative(cpi.index(node, h != 12), m, h), h)) is not None
            }
            for h in HORIZONS
        }
        shown, withheld = contributions(cpi, node, months), {}
        for h in (1, 12):
            off = []
            for m, value in shown[h].items():
                # BLS does not restate one-month effects when it revises seasonal factors
                theirs = cpi.effect(node, m, h) if h == 12 or m[:4] == latest[:4] else None
                if theirs is not None and abs(value - theirs) > limit:
                    off.append(m)
            shown[h] = {m: v for m, v in shown[h].items() if m not in off}
            if off:
                withheld[KEYS[h]] = off
        share = {m: w for m in own if (w := cpi.weight(node, m)) is not None}
        first, last = min(own), max(own)
        out["rows"].append(
            {
                **row,
                "sign": 1,
                "adjusted": f"CUSR0000{node}" in data.bls,
                "first": first,
                "last": last,
                "gaps": [m for m in span(first, last) if m not in own],
                "weight_from": min(share, default=None),
                "withheld": withheld,
                "share": share.get(latest),
                "share_history": share,
                "share_start": {KEYS[h]: share.get(shift(latest, -h)) for h in HORIZONS},
                "latest": {KEYS[h]: rates[h].get(latest) for h in HORIZONS},
                "contribution": {KEYS[h]: shown[h].get(latest) for h in HORIZONS},
                "change": {
                    KEYS[h]: shown[h][latest] - shown[h][before]
                    if latest in shown[h] and before in shown[h]
                    else None
                    for h in HORIZONS
                },
                "recent": {
                    KEYS[h]: [[m, rates[h].get(m)] for m in span(shift(latest, 1 - RECENT), latest)]
                    for h in HORIZONS
                },
                "history": {KEYS[h]: rates[h] for h in HORIZONS},
                "contribution_history": {KEYS[h]: shown[h] for h in HORIZONS},
            }
        )
    return out


def main_gap(result: dict, cfg: dict) -> dict:
    """{rate: {month: food + energy + core - all items}}, from the contributions shown."""
    by_id = {r["id"]: r["contribution_history"] for r in result["rows"]}
    out = {}
    for k in KEYS.values():
        parts = [by_id[c][k] for c in cfg["children"][ROOT]]
        out[k] = {
            m: sum(p[m] for p in parts) - v for m, v in by_id[ROOT][k].items() if all(m in p for p in parts)
        }
    return out


def check(data: RawData, sources: dict, categories: dict, result: dict) -> dict:
    """Weights add up, rates are the published ones, contributions are the published effects."""
    cfg, spec, cpi = categories["cpi_breakdown"], sources["checks"]["cpi_breakdown"], Cpi(data)
    problems, months, latest = [], list(cpi.index(ROOT, False)), result["as_of"]
    rows = {r["id"]: r for r in result["rows"]}
    if len(rows) != len(result["rows"]):
        problems.append("an item is listed twice")
    known = names(sources)
    problems += [f"{node}: no BLS name in sources.yaml" for node in rows if node not in known]

    weighed = 0
    for parent, kids in cfg["children"].items():
        for m in months:
            whole, parts = cpi.printed(parent, m), [cpi.printed(k, m) for k in kids]
            if whole is None or all(p is None for p in parts):
                continue
            left, tolerance = whole - sum(p or 0 for p in parts), spec["weight_tolerance"] * (len(kids) + 1)
            weighed += 1
            if left < -tolerance or (parent in cfg["exact"] and None not in parts and left > tolerance):
                problems.append(f"{parent} {m}: parts weigh {whole - left:.3f}, the row {whole:.3f}")

    recent, rates = months[-spec["rate_months"] :], 0
    for node, row in rows.items():
        for h in (1, 12):
            published = data.bls[cpi.series(node, h == 1)]
            for m in recent:
                theirs, ours = (
                    published.get(m, {}).get("pct_changes", {}).get(h),
                    row["history"][KEYS[h]].get(m),
                )
                if theirs is None or ours is None:
                    continue
                rates += 1
                if abs(theirs - ours) > spec["rate_tolerance_pp"]:
                    problems.append(f"{node} {KEYS[h]} {m}: {ours:.3f}, published {theirs}")

    compared, worst, withheld = {}, {}, []
    for h in (1, 12):
        k = KEYS[h]
        for node, row in rows.items():
            for m, value in row["contribution_history"][k].items():
                theirs = cpi.effect(node, m, h) if h == 12 or m[:4] == latest[:4] else None
                if theirs is not None:
                    compared[k] = compared.get(k, 0) + 1
                    worst[k] = max(worst.get(k, 0.0), abs(value - theirs))
            withheld += [f"{node} {k} {m}" for m in row["withheld"].get(k, [])]
            if node in (ROOT, *cfg["children"][ROOT]) and latest not in row["contribution_history"][k]:
                problems.append(f"{node} {k} {latest}: no contribution that matches the effect BLS publishes")
        if not compared.get(k):
            problems.append(f"{k}: no published effect to compare with")

    gaps, largest = main_gap(result, cfg), {}
    for k, limit in spec["main_gap_pp"].items():
        largest[k] = max((abs(v) for m, v in gaps[k].items() if m in recent), default=None)
        if largest[k] is None or largest[k] > limit:
            problems.append(f"food, energy and core miss {k} of all items by {largest[k]}, limit {limit}")
    return {
        "check": "cpi_breakdown",
        "status": "fail" if problems else "pass",
        "problems": problems[:20],
        "rows": len(rows),
        "weights_compared": weighed,
        "rates_compared": rates,
        "effects_compared": compared,
        "largest_effect_gap": worst,
        "withheld": withheld,
        "largest_main_gap": largest,
    }
