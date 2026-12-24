"""Breadth and acceleration of core inflation. Definitions: docs/METHODS.md.

Uses the finest published categories of core that do not overlap (config/categories.yaml,
`breadth`). Each month: the share of spending on categories whose 12-month inflation is at or
above each threshold, and the share whose 3-month annualized rate is above its 12-month rate. Done for
core, and for core excluding shelter.
"""

from pipeline.measures.rates import annualized
from pipeline.measures.trimmed import region_shares
from pipeline.months import shift
from pipeline.validate.raw import RawData

SCOPES = {
    "core": ("core_goods", "shelter", "services_ex_shelter"),
    "core_ex_shelter": ("core_goods", "services_ex_shelter"),
    # all items, for Compare inflation measures: core plus food and energy
    "all": ("core_goods", "shelter", "services_ex_shelter", "food", "energy"),
}


def cpi_source(data: RawData, index: dict):
    """(weight, rate) of a CPI item: its relative importance, and its change over a number of months at an
    annual rate.
        Changes over 12 months use unadjusted indexes, shorter ones adjusted indexes where BLS publishes
        them."""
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


def split_rent(data: RawData, index: dict, items: list[dict], weight):
    """Replace owners' equivalent rent by its four published regions, as our median CPI does.

    Each region's weight is the national weight times its share, solved from the published
    indexes and moved with relative prices (docs/METHODS.md). Regional indexes are not
    seasonally adjusted, so their 3-month rates are unadjusted too.
    """
    spec = index["underlying"]["split"]
    level = {
        s: {m: r["value"] for m, r in data.bls[s].items()}
        for s in [spec["national"], *(r["nsa"] for r in spec["regions"])]
    }
    regions = [r["nsa"] for r in spec["regions"]]
    shares, _ = region_shares(level[spec["national"]], [level[r] for r in regions])
    national = next((i for i in items if i["nsa"] == spec["national"]), None)
    if national is None:
        return items, weight

    def part(region, month):
        known = [y for y in shares if y <= int(month[:4])]
        if not known:
            return None
        pivot, share = shares[max(known)]
        moved = [
            s * level[r][month] / level[r][pivot] if level[r].get(month) else None
            for s, r in zip(share, regions)
        ]
        if None in moved:
            return None
        return moved[regions.index(region)] / sum(moved)

    def regional_weight(item, month):
        if "region" not in item:
            return weight(item, month)
        whole, share = weight(national, month), part(item["nsa"], month)
        return None if whole is None or share is None else whole * share

    out = [i for i in items if i is not national]
    out += [
        {"name": r["name"], "nsa": r["nsa"], "sa": None, "region": True, "tag": national["tag"]}
        for r in spec["regions"]
    ]
    return out, regional_weight


def moves(months: dict, thresholds: list[float], limit: float) -> list[list]:
    """Month-to-month moves larger than `limit` points, with the category behind each when one
    category crossing the threshold accounts for more than half of it: facts for a note."""
    out, before = [], None
    for month in sorted(months):
        now = months[month]
        if now is None:
            continue
        if before is not None:
            last = {c["item"]["name"]: c for c in before[1]["components"]}
            for i, t in enumerate(thresholds):
                move = now["shares"][i] - before[1]["shares"][i]
                if abs(move) <= limit:
                    continue
                crossed = [
                    c
                    for c in now["components"]
                    if c["item"]["name"] in last
                    and (c["year"] >= t) != (last[c["item"]["name"]]["year"] >= t)
                ]
                top = max(crossed, key=lambda c: c["share"], default=None)
                name = top["item"]["name"] if top and top["share"] > abs(move) / 2 else None
                out.append([month, before[0], t, move, name])  # rounded once, on the page
        before = (month, now)
    return out


def pce_source(data: RawData, index: dict):
    """(weight, rate) of a PCE category: its nominal spending, and the change of its price at an annual
    rate."""
    prices, spending = data.bea["U20404"], data.bea[index["weights"]["table"]]
    return (
        lambda item, month: spending[item["spending"]].get(month),
        lambda item, month, horizon: annualized(prices[item["price"]], month, horizon),
    )


def stand_ins(weight, rate, items: list[dict], parents: dict, month: str) -> tuple[list[dict], list[dict]]:
    """Replace the children of a parent class by the parent in a month when a child is missing
    and the parent has a weight and a 12-month rate. Returns the items and the parents used."""
    usable = lambda i: weight(i, month) is not None and rate(i, month, 12) is not None
    swapped = {p for p in parents if any(i.get("parent") == p and not usable(i) for i in items)}
    swapped = {p for p in swapped if usable(parents[p])}
    out = [i for i in items if i.get("parent") not in swapped]
    used = [
        {**parents[p], "tag": next(i["tag"] for i in items if i.get("parent") == p)} for p in sorted(swapped)
    ]
    return out + used, used


def bands(rows: list, covered: float, cuts: dict) -> dict:
    """Shares for Compare inflation measures: y/y at or above each `at_or_above` value, and below each `below`
    value, by spending (percent of the spending covered) and counting categories equally.
    {"ge3": {"spending": s, "count": c}, "lt0": {...}}"""
    tests = {
        **{f"ge{t:g}": (lambda y, t=t: y >= t) for t in cuts.get("at_or_above", [])},
        **{f"lt{t:g}": (lambda y, t=t: y < t) for t in cuts.get("below", [])},
    }
    return {
        k: {
            "spending": 100 * sum(w for _, w, year, _ in rows if test(year)) / covered,
            "count": 100 * sum(test(year) for _, _, year, _ in rows) / len(rows),
        }
        for k, test in tests.items()
    }


def split(
    weight,
    rate,
    items: list[dict],
    total: float | None,
    month: str,
    thresholds: list[float],
    parents: dict | None = None,
    cuts: dict | None = None,
) -> dict | None:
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
    shares = [100 * sum(w for _, w, year, _ in rows if year >= t) / covered for t in thresholds]
    # The same, counting each category once; and the categories' contribution to the covered
    # spending's y/y, in percentage points (weighted by spending only).
    counts = [100 * sum(year >= t for _, _, year, _ in rows) / len(rows) for t in thresholds]
    contrib = [sum(w * year for _, w, year, _ in rows if year >= t) / covered for t in thresholds]
    paired = [(w, year, short) for _, w, year, short in rows if short is not None]
    above = count = None
    if paired:
        above = 100 * sum(w for w, year, short in paired if short > year) / sum(w for w, _, _ in paired)
        count = 100 * sum(short > year for _, year, short in paired) / len(paired)
    return {
        "shares": shares,
        "counts": counts,
        "contrib": contrib,
        "bands": bands(rows, covered, cuts or {}),
        "above": above,
        "count_above": count,
        "coverage": 100 * covered / total,
        "total": total,
        "missing": missing,
        "parents": used,
        "listed": listed,
        "categories": len(items),
        "paired": len(paired),
        "unpaired": [item for item, _, _, short in rows if short is None],
        "components": [
            {"item": item, "share": 100 * w / covered, "year": year, "short": short}
            for item, w, year, short in rows
        ],
    }


# Each kind of share and where its values for a reader's own threshold are kept.
KINDS = {"shares": "custom", "counts": "custom_counts", "contrib": "custom_contrib"}


def spending_in(scope: str, index: dict, shelter: str, weight, rate, month: str) -> float | None:
    """The spending weight of a scope in a month. None in a month with no core rate: the gap is the index's
    own."""
    aggregates = index["aggregates"]
    if rate(aggregates["core"], month, 12) is None:
        return None
    if scope == "all":
        return weight(aggregates["all_items"], month)
    whole, roof = weight(aggregates["core"], month), weight(aggregates[shelter], month)
    if whole is None or roof is None:
        return None
    return whole - (roof if scope == "core_ex_shelter" else 0)


def sort_thresholds(months: dict, thresholds: list[float], fixed: list[float], custom: list[float]) -> None:
    """Puts apart the shares at the page's thresholds and those kept for a reader's own."""
    for s in filter(None, months.values()):
        for kind, own in KINDS.items():
            s[own] = {t: s[kind][thresholds.index(t)] for t in custom}
            s[kind] = [s[kind][thresholds.index(t)] for t in fixed]
        s["fixed"] = fixed


def compute(data: RawData, categories: dict, page: dict) -> dict:
    """{"cpi_core": {...}, "cpi_core_ex_shelter": {...}, ...}; months without a core rate are None."""
    fixed, cuts = page["breadth"]["above_percent"], page["breadth"].get("measures")
    low, high, step = page["breadth"]["custom_percent"]
    custom = [round(low + i * step, 2) for i in range(int(round((high - low) / step)) + 1)]
    # Every share is computed in one pass, fixed and custom thresholds together.
    out, thresholds = {}, sorted(set(fixed) | set(custom))
    for family, source, shelter in (("cpi", cpi_source, "shelter"), ("pce", pce_source, "housing")):
        index = categories[family]
        core, parents = index["aggregates"]["core"], index["breadth"].get("parents", {})
        base_weight, rate = source(data, index)
        levels = data.bls[core["nsa"]] if family == "cpi" else data.bea["U20404"][core["price"]]
        for scope, groups in SCOPES.items():
            items = [
                {**c, "tag": index["breadth"][g]["tag"]}
                for g in groups
                for c in index["breadth"][g]["components"]
            ]
            weight = base_weight
            if family == "cpi":
                items, weight = split_rent(data, index, items, base_weight)
            months = {}
            for m in sorted(levels):
                total = spending_in(scope, index, shelter, base_weight, rate, m)
                months[m] = split(weight, rate, items, total, m, thresholds, parents, cuts)
            first = min(m for m, s in months.items() if s)
            kept = {m: s for m, s in months.items() if m >= first}
            sort_thresholds(kept, thresholds, fixed, custom)
            out[f"{family}_{scope}"] = {
                "family": family,
                "scope": scope,
                "months": kept,
                "custom": custom,
                "moves": moves(kept, fixed, page["breadth"]["move_note_points"]),
            }
    return out


def check(result: dict, sources: dict) -> dict:
    """Shares lie between 0 and 100 and fall as the threshold rises, enough spending is covered,
    and months without a split are documented."""
    spec, problems, summary = sources["checks"]["breadth"], [], {}
    listed = {
        (s, m) for gap in sources.get("known_item_gaps", []) for s in gap["series"] for m in gap["months"]
    }
    for key, measure in result.items():
        low, high = spec["fine_coverage_percent"][measure["family"]]
        gaps = sources["known_gaps"][measure["family"]] or {}
        done = {m: s for m, s in measure["months"].items() if s}
        for month, s in measure["months"].items():
            if s is None:
                if month not in gaps and shift(month, -12) not in gaps:
                    problems.append(f"{key} {month}: no split, and no documented gap explains it")
                continue
            # fixed and custom thresholds together, in order: each share must be no larger, and so
            # must each contribution, as every threshold is above zero
            for kind, own in KINDS.items():
                shares = [
                    v for _, v in sorted({**dict(zip(s.get("fixed", []), s[kind])), **s.get(own, {})}.items())
                ] or s[kind]
                top = (
                    100 if kind in ("shares", "counts") else max(0.0, max(c["year"] for c in s["components"]))
                )
                if any(not -1e-9 <= v <= top + 1e-9 for v in shares) or any(
                    a < b - 1e-9 for a, b in zip(shares, shares[1:])
                ):
                    problems.append(
                        f"{key} {month}: {kind} {[round(v, 2) for v in shares]} out of order or range"
                    )
            # A category missing for a documented reason counts toward the floor; others do not.
            documented = sum(
                i["weight"] or 0.0
                for i in s["missing"]
                if {(i.get("nsa"), month), (i.get("nsa"), shift(month, -12))} & listed
            )
            known = s["coverage"] + 100 * documented / s["total"]
            if not low <= known <= high:
                problems.append(f"{key} {month}: categories cover {known:.1f}% of spending")
        cover = [s["coverage"] for s in done.values()]
        summary[key] = {
            "from": min(done),
            "as_of": max(done),
            "categories": done[max(done)]["categories"],
            "coverage": [round(min(cover), 2), round(max(cover), 2)],
        }
    return {
        "check": "breadth",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "summary": summary,
    }
