"""Our own median and trimmed-mean CPI and PCE. Definitions and sources: docs/METHODS.md.

Each month, component price changes are sorted and weighted. The median is the change of
the component at the middle of total weight; a trimmed mean drops a share of weight from
each tail and averages the rest.
"""

import numpy as np

from pipeline.months import shift
from pipeline.validate.raw import RawData

Pairs = list[tuple[float, float]]  # (change, weight)


def weighted_median(pairs: Pairs) -> float:
    """The change at the middle of total weight, when changes are sorted from lowest to highest."""
    half, running = sum(w for _, w in pairs) / 2, 0.0
    for change, weight in sorted(pairs):
        running += weight
        if running >= half:
            return change
    raise ValueError("no components")


def trimmed_mean(pairs: Pairs, lower: float, upper: float) -> float:
    """Trims are percent of weight. A component on a cut point keeps the part inside."""
    total = sum(w for _, w in pairs)
    low, high = lower / 100 * total, (1 - upper / 100) * total
    running = kept = weighted = 0.0
    for change, weight in sorted(pairs):
        inside = max(0.0, min(running + weight, high) - max(running, low))
        running += weight
        kept += inside
        weighted += inside * change
    return weighted / kept


def summarize(pairs: Pairs, trims: dict) -> dict[str, float]:
    """The median and each trimmed mean of one month."""
    return {
        name: weighted_median(pairs) if cut is None else trimmed_mean(pairs, *cut)
        for name, cut in trims.items()
    }


def region_shares(national: dict, regions: list[dict], min_months: int = 4):
    """Recover regional shares of a national index from the published indexes alone.

    Within a calendar year the national index is a fixed-weight average of the regional ones
    (all relative to December), so the shares solve an overdetermined linear system exactly,
    up to index rounding. Returns {year: (December, shares)} and the largest error.
    Years with too few months are left out; the caller carries the previous year forward.
    """
    out, worst = {}, 0.0
    for year in sorted({int(m[:4]) for m in national}):
        base = f"{year - 1}-12"
        series = [national, *regions]
        if any(s.get(base) is None for s in series):
            continue
        months = [f"{year}-{n:02d}" for n in range(1, 13)]
        months = [m for m in months if all(s.get(m) is not None for s in series)]
        if len(months) < min_months:
            continue
        x = np.array([[r[m] / r[base] for r in regions] for m in months])
        y = np.array([national[m] / national[base] for m in months])
        free = np.linalg.lstsq(x[:, :-1] - x[:, -1:], y - x[:, -1], rcond=None)[0]
        shares = np.append(free, 1 - free.sum())
        worst = max(worst, float(np.abs(x @ shares - y).max()))
        out[year] = (base, shares)
    return out, worst


class CpiMonth:
    """The changes and weights our median and trimmed-mean CPI sort: one for each component of the CPI."""

    def __init__(self, data: RawData, index: dict):
        self.rows, self.aspect = data.bls, index["weights"]["aspect"]
        self.spec = index["underlying"]
        self.level = {s: {m: r["value"] for m, r in rows.items()} for s, rows in data.bls.items()}
        self.all_items = self.level[index["aggregates"]["all_items"]["nsa"]]
        self.national = self.spec["split"]["national"]
        self.regions = [r["nsa"] for r in self.spec["split"]["regions"]]
        self.shares, self.split_error = region_shares(
            self.level[self.national], [self.level[r] for r in self.regions]
        )

    def change(self, series: str, base: str, month: str, months: int) -> float | None:
        """Average monthly change (a fraction) from `base` to `month`, `months` later."""
        now, then = self.level[series].get(month), self.level[series].get(base)
        return None if now is None or then is None else (now / then) ** (1 / months) - 1

    def importance(self, series: str, month: str) -> float | None:
        """Weight as of `month`. BLS prints it on the next month's row; if that month was
        never published, update the previous weight by the item's relative price change."""
        row = self.rows[series].get(shift(month, 1))
        text = row["aspects"].get(self.aspect) if row else None
        if text not in (None, "-"):
            return float(text)
        row, before = self.rows[series].get(month), shift(month, -1)
        text = row["aspects"].get(self.aspect) if row else None
        if text in (None, "-") or not (self.level[series].get(before) and self.all_items.get(before)):
            return None
        own = self.level[series][month] / self.level[series][before]
        return float(text) * own / (self.all_items[month] / self.all_items[before])

    def rents(self, base: str, month: str, months: int) -> Pairs | None:
        """Owners' equivalent rent as its four regions, whose weights follow their relative prices since the
        December their shares were solved for. None before the first year with shares."""
        known = [y for y in self.shares if y <= int(month[:4])]
        if not known:
            return None
        pivot, share = self.shares[max(known)]
        parts = np.array(
            [s * self.level[r][base] / self.level[r][pivot] for s, r in zip(share, self.regions)]
        )
        total = self.importance(self.national, base)
        return [
            (self.change(r, base, month, months), None if total is None else total * p)
            for r, p in zip(self.regions, parts / parts.sum())
        ]


def previous(index: dict, month: str, gaps: dict) -> tuple[str, list[str]]:
    """The last published month before `month`, and the months the change covers: two after a month in
    `gaps`."""
    base, covered = shift(month, -1), [month]
    while index.get(base) is None and base in gaps:
        covered.append(base)
        base = shift(base, -1)
    return base, covered


def cpi(data: RawData, index: dict, gaps: dict, item_gaps: list[dict]) -> tuple[dict, dict]:
    """Monthly changes in percent: {series: {month: value}}, plus diagnostics."""
    source = CpiMonth(data, index)
    trims = source.spec["trims"]
    out: dict[str, dict[str, float]] = {name: {} for name in trims}
    coverage, notes = {}, {}
    absent = {(s, m): g["name"] for g in item_gaps for s in g["series"] for m in g["months"]}
    for month in sorted(source.all_items):
        base, covered = previous(source.all_items, month, gaps)
        if source.all_items[month] is None or source.all_items.get(base) is None:
            continue
        pairs, left_out, unpublished = [], [], 0.0
        for item in source.spec["components"]:
            series, weight = item["sa"] or item["nsa"], source.importance(item["nsa"], base)
            moved = source.change(series, base, month, len(covered))
            gap = absent.get((series, month)) or absent.get((series, base))
            if moved is None and gap:
                left_out.append(gap)
                unpublished += weight or 0.0
            pairs.append((moved, weight))
        rents = source.rents(base, month, len(covered))
        if rents is None:
            continue
        pairs = [(c, w) for c, w in pairs + rents if c is not None and w is not None]
        if not pairs:
            continue  # BLS serves weights only from 2012
        values = summarize(pairs, trims)
        note = [f"average of {len(covered)} months"] if len(covered) > 1 else []
        note += [f"excludes {name}, not published" for name in left_out]
        for m in covered:
            coverage[m] = sum(w for _, w in pairs) + unpublished
            if note:
                notes[m] = "; ".join(note)
            for name, value in values.items():
                out[name][m] = value * 100
    return out, {"coverage": coverage, "notes": notes, "split_error": source.split_error}


def pce(data: RawData, index: dict) -> tuple[dict, dict]:
    """Weights are the mean of two shares at last month's prices: one with last month's
    quantities, one with this month's. Quantity is spending divided by price."""
    spec = index["underlying"]
    prices, spending = data.bea["U20404"], data.bea[index["weights"]["table"]]
    total = index["aggregates"]["all_items"]
    out: dict[str, dict[str, float]] = {name: {} for name in spec["trims"]}
    coverage = {}

    def cells(item, base, month):
        """(price last month, price this month, spending last month, spending this month)"""
        p, n = prices[item["price"]], spending[item["spending"]]
        return p.get(base), p.get(month), n.get(base), n.get(month)

    for month in sorted(prices[total["price"]]):
        base = shift(month, -1)
        whole = cells(total, base, month)
        if None in whole:
            continue
        rows = [c for c in (cells(item, base, month) for item in spec["components"]) if None not in c]
        before = sum(n0 for _, _, n0, _ in rows)
        after = sum(n1 * p0 / p1 for p0, p1, _, n1 in rows)
        pairs = [(p1 / p0 - 1, (n0 / before + n1 * p0 / p1 / after) / 2) for p0, p1, n0, n1 in rows]
        coverage[month] = before / whole[2] * 100
        for name, value in summarize(pairs, spec["trims"]).items():
            out[name][month] = value * 100
    return out, {"coverage": coverage, "notes": {}, "split_error": 0.0}


def horizons(monthly: dict[str, float]) -> dict[str, dict[int, float | None]]:
    """Compound annualized change over 1, 3, 6 and 12 months; None if a month is missing."""
    out = {}
    for month in sorted(monthly):
        row = {}
        for n in (1, 3, 6, 12):
            window = [monthly.get(shift(month, -k)) for k in range(n)]
            full = None not in window
            growth = np.prod([1 + v / 100 for v in window]) if full else None
            row[n] = float((growth ** (12 / n) - 1) * 100) if full else None
        out[month] = row
    return out


def compute(data: RawData, sources: dict, categories: dict) -> dict:
    """Our median and trimmed-mean CPI and PCE: monthly changes, the share of spending covered and notes on
    missing items."""
    result = {}
    for family, (series, info) in {
        "cpi": cpi(data, categories["cpi"], sources["known_gaps"]["cpi"] or {}, sources["known_item_gaps"]),
        "pce": pce(data, categories["pce"]),
    }.items():
        result[family] = {"series": {f"{family}_{k}": v for k, v in series.items()}, **info}
    return result


def check(result: dict, sources: dict) -> dict:
    """The components cover the whole index within the limits, no month is missing, and the regional rents
    reproduce the
        national index."""
    spec, problems, summary = sources["checks"]["underlying"], [], {}
    for family, r in result.items():
        low, high = spec["coverage_percent"][family]
        months = sorted(r["coverage"])
        if not months:
            problems.append(f"{family}: nothing computed")
            continue
        problems += [
            f"{family} {m}: components cover {v:.2f}% of the index"
            for m, v in r["coverage"].items()
            if not low <= v <= high
        ]
        n = (int(months[-1][:4]) - int(months[0][:4])) * 12 + int(months[-1][5:]) - int(months[0][5:]) + 1
        if n != len(months):
            problems.append(
                f"{family}: {n - len(months)} months missing between {months[0]} and {months[-1]}"
            )
        if r["split_error"] > spec["split_error"]:
            problems.append(f"{family}: regional shares miss the national index by {r['split_error']:.1e}")
        summary[family] = {
            "from": months[0],
            "as_of": months[-1],
            "split_error": r["split_error"],
            "coverage": [round(min(r["coverage"].values()), 3), round(max(r["coverage"].values()), 3)],
        }
    return {
        "check": "underlying",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "summary": summary,
    }
