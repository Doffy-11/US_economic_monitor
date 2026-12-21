"""Our own median and trimmed-mean CPI and PCE. Definitions and sources: docs/METHODS.md.

Each month, component price changes are sorted and weighted. The median is the change of
the component at the middle of total weight; a trimmed mean drops a share of weight from
each tail and averages the rest.
"""

import numpy as np

from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

Pairs = list[tuple[float, float]]  # (change, weight)


def weighted_median(pairs: Pairs) -> float:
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


def summarise(pairs: Pairs, trims: dict) -> dict[str, float]:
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


def cpi(data: RawData, index: dict, gaps: dict, item_gaps: list[dict]) -> tuple[dict, dict]:
    """Monthly changes in percent: {series: {month: value}}, plus diagnostics."""
    spec, aspect = index["underlying"], index["weights"]["aspect"]
    level = {s: {m: r["value"] for m, r in rows.items()} for s, rows in data.bls.items()}
    everything = index["aggregates"]["all_items"]["nsa"]
    national = spec["split"]["national"]
    regions = [r["nsa"] for r in spec["split"]["regions"]]
    shares, error = region_shares(level[national], [level[r] for r in regions])

    def importance(series, month):
        """Weight as of `month`. BLS prints it on the next month's row; if that month was
        never published, update the previous weight by the item's relative price change."""
        row = data.bls[series].get(shift(month, 1))
        text = row["aspects"].get(aspect) if row else None
        if text not in (None, "-"):
            return float(text)
        row, before = data.bls[series].get(month), shift(month, -1)
        text = row["aspects"].get(aspect) if row else None
        if text in (None, "-") or not (level[series].get(before) and level[everything].get(before)):
            return None
        own = level[series][month] / level[series][before]
        return float(text) * own / (level[everything][month] / level[everything][before])

    out: dict[str, dict[str, float]] = {name: {} for name in spec["trims"]}
    coverage, notes = {}, {}
    absent = {(s, g["month"]): g["name"] for g in item_gaps for s in g["series"]}
    months = sorted(level[everything])
    for month in months:
        if level[everything][month] is None:
            continue
        base, span = shift(month, -1), [month]
        while level[everything].get(base) is None and base in gaps:
            span.append(base)
            base = shift(base, -1)
        if level[everything].get(base) is None:
            continue

        def change(series):
            now, then = level[series].get(month), level[series].get(base)
            return None if now is None or then is None else (now / then) ** (1 / len(span)) - 1

        pairs, left_out, unpublished = [], [], 0.0
        for item in spec["components"]:
            series, weight = item["sa"] or item["nsa"], importance(item["nsa"], base)
            moved = change(series)
            gap = absent.get((series, month)) or absent.get((series, base))
            if moved is None and gap and weight is not None:
                left_out.append(gap)
                unpublished += weight
            pairs.append((moved, weight))
        year = int(month[:4])
        known = [y for y in shares if y <= year]
        if not known:
            continue
        pivot, share = shares[max(known)]
        parts = np.array([s * level[r][base] / level[r][pivot] for s, r in zip(share, regions)])
        total = importance(national, base)
        pairs += [(change(r), None if total is None else total * p) for r, p in zip(regions, parts / parts.sum())]

        pairs = [(c, w) for c, w in pairs if c is not None and w is not None]
        if not pairs:
            continue  # BLS serves weights only from 2012
        values = summarise(pairs, spec["trims"])
        for m in span:
            coverage[m] = sum(w for _, w in pairs) + unpublished
            note = [f"average of {len(span)} months"] if len(span) > 1 else []
            note += [f"excludes {name}, not published" for name in left_out]
            if note:
                notes[m] = "; ".join(note)
            for name, value in values.items():
                out[name][m] = value * 100
    return out, {"coverage": coverage, "notes": notes, "split_error": error}


def pce(data: RawData, index: dict) -> tuple[dict, dict]:
    """Weights are the mean of two shares at last month's prices: one with last month's
    quantities, one with this month's. Quantity is spending divided by price."""
    spec = index["underlying"]
    prices, spending = data.bea["U20404"], data.bea[index["weights"]["table"]]
    total = index["aggregates"]["all_items"]
    out: dict[str, dict[str, float]] = {name: {} for name in spec["trims"]}
    coverage = {}
    for month in sorted(prices[total["price"]]):
        base = shift(month, -1)

        def cells(item):
            p, n = prices[item["price"]], spending[item["spending"]]
            return p.get(base), p.get(month), n.get(base), n.get(month)

        if None in cells(total):
            continue
        rows = [c for c in map(cells, spec["components"]) if None not in c]
        before = sum(n0 for _, _, n0, _ in rows)
        after = sum(n1 * p0 / p1 for p0, p1, _, n1 in rows)
        pairs = [(p1 / p0 - 1, (n0 / before + n1 * p0 / p1 / after) / 2) for p0, p1, n0, n1 in rows]
        coverage[month] = before / cells(total)[2] * 100
        for name, value in summarise(pairs, spec["trims"]).items():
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
    result = {}
    for family, (series, info) in {
        "cpi": cpi(data, categories["cpi"], sources["known_gaps"]["cpi"] or {}, sources["known_item_gaps"]),
        "pce": pce(data, categories["pce"]),
    }.items():
        result[family] = {"series": {f"{family}_{k}": v for k, v in series.items()}, **info}
    return result


def check(result: dict, sources: dict) -> dict:
    spec, problems, summary = sources["checks"]["underlying"], [], {}
    for family, r in result.items():
        low, high = spec["coverage_percent"][family]
        months = sorted(r["coverage"])
        if not months:
            problems.append(f"{family}: nothing computed")
            continue
        problems += [f"{family} {m}: components cover {v:.2f}% of the index"
                     for m, v in r["coverage"].items() if not low <= v <= high]
        n = (int(months[-1][:4]) - int(months[0][:4])) * 12 + int(months[-1][5:]) - int(months[0][5:]) + 1
        if n != len(months):
            problems.append(f"{family}: {n - len(months)} months missing between {months[0]} and {months[-1]}")
        if r["split_error"] > spec["split_error"]:
            problems.append(f"{family}: regional shares miss the national index by {r['split_error']:.1e}")
        summary[family] = {"from": months[0], "as_of": months[-1], "split_error": r["split_error"],
                           "coverage": [round(min(r["coverage"].values()), 3), round(max(r["coverage"].values()), 3)]}
    return {"check": "underlying", "status": "fail" if problems else "pass", "problems": problems, "summary": summary}
