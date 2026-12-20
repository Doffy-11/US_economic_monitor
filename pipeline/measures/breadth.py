"""Breadth and acceleration of core inflation. Definitions: docs/METHODS.md.

Uses the core components of "What moved this month". Each month, spending is split by the
component's 12-month inflation rate, and separately by whether its 3-month annualized rate is
above its 12-month rate.
"""

from bisect import bisect_right

from pipeline.measures.contributions import GROUPS
from pipeline.measures.rates import annualized
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData


def cpi_source(data: RawData, index: dict):
    aspect = index["weights"]["aspect"]
    level = {s: {m: r["value"] for m, r in rows.items()} for s, rows in data.bls.items()}

    def weight(item, month):
        # One month has no weight on its own row (its base was never published): use the next.
        for m in (month, shift(month, 1)):
            text = data.bls[item["nsa"]].get(m, {}).get("aspects", {}).get(aspect)
            if text not in (None, "-"):
                return float(text)
        return None

    def rate(item, month, horizon):
        return annualized(level[item["nsa"] if horizon == 12 else item["sa"] or item["nsa"]], month, horizon)

    return weight, rate


def pce_source(data: RawData, index: dict):
    prices, spending = data.bea["U20404"], data.bea[index["weights"]["table"]]
    return (lambda item, month: spending[item["spending"]].get(month),
            lambda item, month, horizon: annualized(prices[item["price"]], month, horizon))


def split(weight, rate, items: list[dict], whole: dict, month: str, limits: list[float]) -> dict | None:
    """Shares in percent of the spending covered; None if the index has no 12-month rate."""
    total = weight(whole, month)
    if rate(whole, month, 12) is None or total is None:
        return None
    rows, missing, absent = [], [], 0.0
    for item in items:
        w, year = weight(item, month), rate(item, month, 12)
        if w is None or year is None:
            missing.append(item)
            absent += w or 0.0
        else:
            rows.append((item, w, year, rate(item, month, 3)))
    if not rows:
        return None
    covered = sum(w for _, w, _, _ in rows)
    buckets = [0.0] * (len(limits) + 1)
    for _, w, year, _ in rows:
        buckets[bisect_right(limits, year)] += 100 * w / covered
    paired = [(w, year, short) for _, w, year, short in rows if short is not None]
    above = None
    if rate(whole, month, 3) is not None and paired:
        above = 100 * sum(w for w, year, short in paired if short > year) / sum(w for w, _, _ in paired)
    return {
        "buckets": buckets, "above": above, "coverage": 100 * covered / total,
        "missing": missing, "missing_share": 100 * absent / total,
        "unpaired": [item for item, _, _, short in rows if short is None],
        "components": [{"item": item, "share": 100 * w / covered, "year": year, "short": short,
                        "bucket": bisect_right(limits, year)} for item, w, year, short in rows],
    }


def compute(data: RawData, categories: dict, page: dict) -> dict:
    """{"cpi_core": {"family", "months": {month: split or None}}, ...}"""
    out, limits = {}, page["breadth"]["limits_percent"]
    for family, source in (("cpi", cpi_source), ("pce", pce_source)):
        index = categories[family]
        weight, rate = source(data, index)
        # Lines BEA subtracts are not spending on a component, so they have no share.
        items = [{**c, "tag": index["groups"][g]["tag"]} for g in GROUPS["core"]
                 for c in index["groups"][g]["components"] if c.get("sign", 1) > 0]
        whole = index["aggregates"]["core"]
        levels = data.bls[whole["nsa"]] if family == "cpi" else data.bea["U20404"][whole["price"]]
        months = {m: split(weight, rate, items, whole, m, limits) for m in sorted(levels)}
        first = min(m for m, s in months.items() if s)
        out[f"{family}_core"] = {"family": family, "months": {m: s for m, s in months.items() if m >= first}}
    return out


def check(result: dict, sources: dict) -> dict:
    """Shares add up to 100, spending covered stays within limits, gaps are documented."""
    spec, problems, summary = sources["checks"]["breadth"], [], {}
    listed = {(s, m) for gap in sources["known_item_gaps"] for s in gap["series"] for m in gap["months"]}
    for key, measure in result.items():
        low, high = spec["coverage_percent"][measure["family"]]
        gaps = sources["known_gaps"][measure["family"]] or {}
        done = {m: s for m, s in measure["months"].items() if s}
        for month, s in measure["months"].items():
            if s is None:
                if month not in gaps and shift(month, -12) not in gaps:
                    problems.append(f"{key} {month}: no split, and no documented gap explains it")
                continue
            if abs(sum(s["buckets"]) - 100) > spec["sum_tolerance"]:
                problems.append(f"{key} {month}: shares add up to {sum(s['buckets']):.4f}")
            # Items missing for a documented reason count here; any other one fails below.
            known = s["coverage"] + s["missing_share"]
            if not low <= known <= high:
                problems.append(f"{key} {month}: components cover {known:.1f}% of core")
            for item in s["missing"]:
                series = item.get("nsa") or item.get("price")
                if not {(series, month), (series, shift(month, -12))} & listed:
                    problems.append(f"{key} {month}: {item['name']} has no rate or weight")
        cover = [s["coverage"] for s in done.values()]
        summary[key] = {"from": min(done), "as_of": max(done), "coverage": [round(min(cover), 2), round(max(cover), 2)]}
    return {"check": "breadth", "status": "fail" if problems else "pass", "problems": problems, "summary": summary}
