"""What moved headline and core this month, by component. Definitions: docs/METHODS.md.

A contribution is a component's weight times its one-month price change, in percentage
points of the monthly (not annualized) change in the index. It is compared with the same
component's average contribution over the prior 12 months, and with its range over them.
"""

from statistics import fmean

from pipeline.months import shift
from pipeline.validate.raw import RawData

WINDOW = 12
MEASURES = ("core", "headline")
GROUPS = {
    "core": ("core_goods", "shelter", "services_ex_shelter"),
    "headline": ("food", "energy", "core_goods", "shelter", "services_ex_shelter"),
}


class Cpi:
    """Last month's relative importance times the seasonally adjusted change.

    BLS publishes importance for unadjusted indexes. The effects it publishes use adjusted
    weights, which are the same weights times each index's adjusted-to-unadjusted ratio.
    """

    def __init__(self, data: RawData, index: dict):
        self.rows, self.aspect = data.bls, index["weights"]["aspect"]

    def months(self, item):
        """The months BLS has published for an item."""
        return sorted(self.rows[item["sa"]])

    def change(self, item, month):
        """The item's percent change from the month before, seasonally adjusted where BLS adjusts it."""
        rows = self.rows[item["sa"] or item["nsa"]]
        now, then = (rows.get(m, {}).get("value") for m in (month, shift(month, -1)))
        return None if now is None or then is None else (now / then - 1) * 100

    def share(self, item, whole, month):
        """The item's weight as a fraction of the aggregate's."""
        part, all_ = self.weight(item, month), self.weight(whole, month)
        return None if part is None or all_ is None else part / all_

    def weight(self, item, month):
        """Relative importance for the change into `month`. BLS prints it for unadjusted indexes, so it is
        multiplied by the
                ratio of the adjusted to the unadjusted index a month earlier."""
        text = self.rows[item["nsa"]].get(month, {}).get("aspects", {}).get(self.aspect)
        if text in (None, "-"):
            return None
        if not item["sa"]:
            return float(text)
        before = shift(month, -1)
        adjusted, plain = (self.rows[item[k]].get(before, {}).get("value") for k in ("sa", "nsa"))
        return None if adjusted is None or plain is None else float(text) * adjusted / plain


class Pce:
    """Mean of two spending shares at last month's prices, as for our trimmed mean."""

    def __init__(self, data: RawData, index: dict):
        self.price, self.spending = data.bea["U20404"], data.bea[index["weights"]["table"]]

    def months(self, item):
        """The months BEA has published for a category."""
        return sorted(self.price[item["price"]])

    def change(self, item, month):
        """The percent change of the category's price from the month before."""
        now, then = (self.price[item["price"]].get(m) for m in (month, shift(month, -1)))
        return None if now is None or then is None else (now / then - 1) * 100

    def share(self, item, whole, month):
        """The category's share of spending, as the average of two: with last month's quantities and with this
        month's, both
                at last month's prices. It approximates the Fisher formula BEA uses."""
        before, cells = shift(month, -1), []
        for i in (item, whole):
            p, n = self.price[i["price"]], self.spending[i["spending"]]
            cells.append((p.get(before), p.get(month), n.get(before), n.get(month)))
        if any(None in c for c in cells):
            return None
        (p0, p1, n0, n1), (q0, q1, t0, t1) = cells
        return (n0 / t0 + (n1 * p0 / p1) / (t1 * q0 / q1)) / 2


def contribution(source, item, whole, month):
    """Percentage points an item adds to the aggregate's monthly change: its own change times its share."""
    change, share = source.change(item, month), source.share(item, whole, month)
    return None if change is None or share is None else change * share * item.get("sign", 1)


def describe(history: dict[str, float], month: str) -> dict | None:
    """This month against the prior 12. Months that were never published are left out."""
    if month not in history:
        return None
    prior = [history[m] for m in (shift(month, -k) for k in range(1, WINDOW + 1)) if m in history]
    if not prior:
        return None
    now, usual = history[month], fmean(prior)
    return {
        "now": now,
        "usual": usual,
        "gap": now - usual,
        "low": min(prior),
        "high": max(prior),
        "months": len(prior),
    }


def family(source, index: dict, measure: str) -> dict:
    """Contribution histories for the total, its groups, its components and the remainder."""
    whole = index["aggregates"]["core" if measure == "core" else "all_items"]
    total = {m: c for m in source.months(whole) if (c := contribution(source, whole, whole, m)) is not None}

    def line(item):
        return {m: c for m in total if (c := contribution(source, item, whole, m)) is not None}

    groups, components = {}, []
    for key in GROUPS[measure]:
        spec = index["groups"][key]
        parts = [(line(index["aggregates"][a]), 1) for a in spec["aggregate"]["plus"]]
        parts += [(line(index["aggregates"][a]), -1) for a in spec["aggregate"].get("minus", [])]
        groups[key] = {
            m: sum(sign * p[m] for p, sign in parts) for m in total if all(m in p for p, _ in parts)
        }
        components += [(c, key, line(c)) for c in spec["components"]]
    return {"total": total, "groups": groups, "components": components}


def compute(data: RawData, categories: dict) -> dict:
    """{"cpi_core": {"family", "measure", "total", "groups", "components", "other"}, ...}"""
    out = {}
    for name, source in (("cpi", Cpi), ("pce", Pce)):
        index = categories[name]
        for measure in MEASURES:
            result = family(source(data, index), index, measure)
            # What the listed components leave over: unpublished items and rounding.
            result["other"] = {
                m: value - sum(h.get(m, 0.0) for _, _, h in result["components"])
                for m, value in result["total"].items()
            }
            out[f"{name}_{measure}"] = {"family": name, "measure": measure, **result}
    return out


def marked(stats: dict, points: float) -> bool:
    """Solid dot: outside the prior range, and further than `points` from the average."""
    outside = stats["now"] < stats["low"] or stats["now"] > stats["high"]
    return outside and abs(stats["gap"]) > points


def summary(result: dict, index: dict, points: float, month: str | None = None) -> dict | None:
    """One month of one measure (the latest by default), ready for the page. Gaps add up to the total's
    gap."""
    month = month or max(result["total"])
    total = describe(result["total"], month)
    if total is None:
        return None
    groups = [
        {
            "name": index["groups"][k]["name"],
            "tag": index["groups"][k]["tag"],
            "marked": marked(stats, points),
            **stats,
        }
        for k, h in result["groups"].items()
        if (stats := describe(h, month))
    ]
    components = [
        {
            "name": item.get("short", item["name"]),
            "full_name": item["name"],
            "tag": index["groups"][key]["tag"],
            "marked": marked(stats, points),
            **stats,
        }
        for item, key, h in result["components"]
        if (stats := describe(h, month))
    ]
    # An item with a gap of its own is averaged over fewer months, so the remainder is taken
    # from the sums rather than from its own history. Only its range comes from history.
    other = describe(result["other"], month) or {"now": 0.0, "usual": 0.0, "gap": 0.0, "months": 0}
    for field in ("now", "usual", "gap"):
        other[field] = total[field] - sum(c[field] for c in components)
    return {
        "as_of": month,
        "total": {**total, "marked": marked(total, points)},
        "groups": groups,
        "components": components,
        "other": other,
    }


def check(data: RawData, sources: dict, categories: dict, computed: dict) -> dict:
    """Compare with the contributions BLS and BEA publish, and bound what is left over."""
    spec, problems, compared, worst = sources["checks"]["contributions"], [], {}, {}

    def compare(family, label, month, ours, theirs):
        if ours is None or theirs is None:
            return
        compared[family] = compared.get(family, 0) + 1
        worst[family] = max(worst.get(family, 0.0), abs(ours - theirs))
        if abs(ours - theirs) > spec["published_tolerance_pp"][family]:
            problems.append(f"{family} {label} {month}: {ours:.4f}, published {theirs}")

    index, result = categories["cpi"], computed["cpi_headline"]
    source, whole = Cpi(data, index), index["aggregates"]["all_items"]
    items = list(index["aggregates"].values()) + [c for c, _, _ in result["components"]]
    latest = max(result["total"])
    for item in items:
        for month, row in data.bls[item["sa"]].items() if item["sa"] else ():
            # BLS does not restate effects when it revises seasonal factors each January.
            if month[:4] == latest[:4]:
                text = row["aspects"].get(spec["bls_aspect"])
                theirs = None if text in (None, "-") else float(text)
                compare("cpi", item["name"], month, contribution(source, item, whole, month), theirs)

    index, result = categories["pce"], computed["pce_headline"]
    source, whole = Pce(data, index), index["aggregates"]["all_items"]
    table, latest = data.bea[spec["bea_table"]], max(result["total"])
    for item in spec["bea_lines"]:
        for back in range(spec["bea_months"]):
            month = shift(latest, -back)
            compare(
                "pce",
                item["price"],
                month,
                contribution(source, item, whole, month),
                table.get(item["published"], {}).get(month),
            )

    for family in ("cpi", "pce"):
        if not compared.get(family):
            problems.append(f"{family}: nothing to compare")
    left_over = {}
    for key, result in computed.items():
        limit = spec["other_limit_pp"][result["family"]]
        left_over[key] = max(abs(v) for v in result["other"].values())
        problems += [
            f"{key} {m}: {v:.3f} points unexplained" for m, v in result["other"].items() if abs(v) > limit
        ]
        for m, value in result["total"].items():
            parts = [h.get(m) for h in result["groups"].values()]
            if None not in parts and abs(value - sum(parts)) > spec["group_limit_pp"]:
                problems.append(f"{key} {m}: groups miss the total by {value - sum(parts):.3f}")
    return {
        "check": "contributions",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "compared": compared,
        "largest_difference": worst,
        "largest_left_over": left_over,
    }
