"""Breadth and acceleration of core inflation. Definitions: docs/METHODS.md.

Uses the finest published categories of core that do not overlap (config/categories.yaml,
`breadth`). Each month: the share of spending on categories whose 12-month inflation is above
each threshold, and the share whose 3-month annualized rate is above its 12-month rate. Done for
core, and for core excluding shelter.
"""

from pipeline.measures.rates import annualized
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

SCOPES = {"core": ("core_goods", "shelter", "services_ex_shelter"), "core_ex_shelter": ("core_goods", "services_ex_shelter")}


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


def stand_ins(weight, rate, items: list[dict], parents: dict, month: str) -> tuple[list[dict], list[dict]]:
    """Replace the children of a parent class by the parent in a month when a child is missing
    and the parent has a weight and a 12-month rate. Returns the items and the parents used."""
    usable = lambda i: weight(i, month) is not None and rate(i, month, 12) is not None  # noqa: E731
    swapped = {p for p in parents if any(i.get("parent") == p and not usable(i) for i in items)}
    swapped = {p for p in swapped if usable(parents[p])}
    out = [i for i in items if i.get("parent") not in swapped]
    used = [{**parents[p], "tag": next(i["tag"] for i in items if i.get("parent") == p)} for p in sorted(swapped)]
    return out + used, used


def split(weight, rate, items: list[dict], total: float | None, month: str, thresholds: list[float],
          parents: dict | None = None) -> dict | None:
    """Shares in percent of the spending covered; None without a total."""
    if total is None:
        return None
    listed = len(items)
    items, used = stand_ins(weight, rate, items, parents or {}, month)
    rows, missing = [], []
    for item in items:
        w, year = weight(item, month), rate(item, month, 12)
        if w is None or year is None:
            missing.append({**item, "weight": w})
        else:
            rows.append((item, w, year, rate(item, month, 3)))
    if not rows:
        return None
    covered = sum(w for _, w, _, _ in rows)
    shares = [100 * sum(w for _, w, year, _ in rows if year > t) / covered for t in thresholds]
    paired = [(w, year, short) for _, w, year, short in rows if short is not None]
    above = count = None
    if paired:
        above = 100 * sum(w for w, year, short in paired if short > year) / sum(w for w, _, _ in paired)
        count = 100 * sum(short > year for _, year, short in paired) / len(paired)
    return {
        "shares": shares, "above": above, "count_above": count, "coverage": 100 * covered / total, "total": total,
        "missing": missing, "parents": used, "listed": listed, "categories": len(items), "paired": len(paired),
        "unpaired": [item for item, _, _, short in rows if short is None],
        "components": [{"item": item, "share": 100 * w / covered, "year": year, "short": short}
                       for item, w, year, short in rows],
    }


def compute(data: RawData, categories: dict, page: dict) -> dict:
    """{"cpi_core": {...}, "cpi_core_ex_shelter": {...}, ...}; months without a core rate are None."""
    out, thresholds = {}, page["breadth"]["above_percent"]
    for family, source in (("cpi", cpi_source), ("pce", pce_source)):
        index = categories[family]
        weight, rate = source(data, index)
        core, shelter = index["aggregates"]["core"], index["aggregates"]["shelter" if family == "cpi" else "housing"]
        levels = data.bls[core["nsa"]] if family == "cpi" else data.bea["U20404"][core["price"]]
        for scope, groups in SCOPES.items():
            items = [{**c, "tag": index["breadth"][g]["tag"]} for g in groups for c in index["breadth"][g]["components"]]
            parents = index["breadth"].get("parents", {})

            def total(month):
                # Months with no core rate have no split: the gap is the index's own.
                if rate(core, month, 12) is None:
                    return None
                whole, roof = weight(core, month), weight(shelter, month)
                if whole is None or roof is None:
                    return None
                return whole - (roof if scope == "core_ex_shelter" else 0)

            months = {m: split(weight, rate, items, total(m), m, thresholds, parents) for m in sorted(levels)}
            first = min(m for m, s in months.items() if s)
            out[f"{family}_{scope}"] = {"family": family, "scope": scope,
                                        "months": {m: s for m, s in months.items() if m >= first}}
    return out


def check(result: dict, sources: dict) -> dict:
    """Shares lie between 0 and 100 and fall as the threshold rises, enough spending is covered,
    and months without a split are documented."""
    spec, problems, summary = sources["checks"]["breadth"], [], {}
    listed = {(s, m) for gap in sources.get("known_item_gaps", []) for s in gap["series"] for m in gap["months"]}
    for key, measure in result.items():
        low, high = spec["fine_coverage_percent"][measure["family"]]
        gaps = sources["known_gaps"][measure["family"]] or {}
        done = {m: s for m, s in measure["months"].items() if s}
        for month, s in measure["months"].items():
            if s is None:
                if month not in gaps and shift(month, -12) not in gaps:
                    problems.append(f"{key} {month}: no split, and no documented gap explains it")
                continue
            shares = s["shares"]
            if any(not 0 <= v <= 100 for v in shares) or any(a < b for a, b in zip(shares, shares[1:])):
                problems.append(f"{key} {month}: shares {[round(v, 2) for v in shares]} out of order or range")
            # A category missing for a documented reason counts toward the floor; others do not.
            documented = sum(
                i["weight"] or 0.0 for i in s["missing"]
                if {(i.get("nsa"), month), (i.get("nsa"), shift(month, -12))} & listed
            )
            known = s["coverage"] + 100 * documented / s["total"]
            if not low <= known <= high:
                problems.append(f"{key} {month}: categories cover {known:.1f}% of spending")
        cover = [s["coverage"] for s in done.values()]
        summary[key] = {"from": min(done), "as_of": max(done), "categories": done[max(done)]["categories"],
                        "coverage": [round(min(cover), 2), round(max(cover), 2)]}
    return {"check": "breadth", "status": "fail" if problems else "pass", "problems": problems, "summary": summary}
