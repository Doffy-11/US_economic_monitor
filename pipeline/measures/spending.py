"""What moved in consumer spending this month (docs/METHODS.md, "What moved in consumer spending"): the
contribution of each category to the m/m of real consumer spending, with BEA's own formula for contributions
to a chained total.

The categories are those of What moved in prices, headline PCE (config/categories.yaml, `pce`), so that a
month can be read on both pages. Each has its quantity index (Table 2.4.3U), price index (2.4.4U) and spending
(2.4.5U)."""

from pipeline.measures import contributions
from pipeline.measures.activity import PRECISION, by_month
from pipeline.measures.labor import changes
from pipeline.months import shift

TABLES = {"quantity": "U20403", "price": "U20404", "spending": "U20405"}
GROUPS = contributions.GROUPS["headline"]


def series(index: dict, bea: dict) -> dict[str, dict]:
    """{price code: {"quantity", "price", "spending"}} of every category and published group, by month. The
    three tables have the same lines in the same order; coverage() checks their names."""
    data = {k: bea[t] for k, t in TABLES.items()}
    line = {code: n for n, (code, _) in data["price"]["lines"].items()}
    out = {}
    for item in [
        *index["aggregates"].values(),
        *(c for g in index["groups"].values() for c in g["components"]),
    ]:
        n = line[item["price"]]
        out[item["price"]] = {k: by_month(d["data"][d["lines"][n][0]]) for k, d in data.items()} | {
            "code": data["quantity"]["lines"][n][0],
            "line": n,
        }
    return out


def rate(values: dict, month: str) -> float | None:
    """Percent change from the month before."""
    now, then = values.get(month), values.get(shift(month, -1))
    return None if now is None or then is None else (now / then - 1) * 100


def compute(cfg: dict, index: dict, bea: dict) -> dict:
    """{"total", "groups", "components", "other"}: contributions by month, as contributions.family() gives
    them; "own": {name: {"real": m/m of the quantity, "price": m/m of the price}} of each, by month; "levels":
    the quantity indexes."""
    found, first = series(index, bea), cfg["first_month"]
    top = found[index["aggregates"]["all_items"]["price"]]
    items = [(c, key) for key in GROUPS for c in index["groups"][key]["components"]]
    months = [m for m in top["spending"] if shift(m, -1) in top["spending"]]

    def point(item: dict, month: str) -> tuple[float, float] | None:
        """(weight, change of the quantity). The weight is spending a month earlier at the average of that
        month's prices and this month's, with the change of the overall price taken out: with every category
        in it, BEA's index is reproduced."""
        s, before = found[item["price"]], shift(month, -1)
        q, p, prices = rate(s["quantity"], month), rate(s["price"], month), rate(top["price"], month)
        if None in (q, p, prices) or before not in s["spending"]:
            return None
        return item.get("sign", 1) * s["spending"][before] * ((1 + p / 100) / (1 + prices / 100) + 1), q

    total, whole = {}, {}
    for m in months:
        points = [point(c, m) for c, _ in items]
        if None not in points and (change := rate(top["quantity"], m)) is not None:
            total[m], whole[m] = change, sum(w for w, _ in points)
    line = lambda item: {m: p[0] / whole[m] * p[1] for m in total if (p := point(item, m))}
    groups = {}
    for key in GROUPS:
        spec = index["groups"][key]["aggregate"]
        parts = [
            (line(index["aggregates"][a]), sign)
            for sign, side in ((1, "plus"), (-1, "minus"))
            for a in spec.get(side, [])
        ]
        groups[key] = {m: sum(sign * p[m] for p, sign in parts) for m in total}
    components = [(c, key, line(c)) for c, key in items]

    def own(quantity: dict, price: dict) -> dict:
        return {
            "real": {m: v for m in total if (v := rate(quantity, m)) is not None},
            "price": {m: v for m in total if (v := rate(price, m)) is not None},
        }

    # services excluding energy and housing: a group made of two others, for which BEA publishes both indexes
    rest = {
        k: by_month(bea[t]["data"][bea[t]["lines"][cfg["spending"]["services_line"]][0]])
        for k, t in (("quantity", "T20803"), ("price", "T20804"))
    }
    each = {"total": own(top["quantity"], top["price"])}
    for key in GROUPS:
        spec = index["groups"][key]["aggregate"]
        s = rest if spec.get("minus") else found[index["aggregates"][spec["plus"][0]]["price"]]
        each[key] = own(s["quantity"], s["price"])
    each |= {c["name"]: own(found[c["price"]]["quantity"], found[c["price"]]["price"]) for c, _ in items}
    levels = {
        c["price"]: {
            k: {m: round(v, PRECISION) for m, v in sorted(x.items()) if m >= first}
            for k, x in changes(found[c["price"]]["quantity"], "index").items()
        }
        for c, _ in items
    }
    return {
        "family": "spending",
        "measure": "real",
        "total": total,
        "groups": groups,
        "components": components,
        "own": each,
        "levels": levels,
        "series": {c["price"]: found[c["price"]] for c, _ in items},
        "other": {m: v - sum(h[m] for _, _, h in components) for m, v in total.items()},
    }


def month_of(result: dict, index: dict, points: float, month: str | None = None) -> dict | None:
    """One month, as contributions.summary() gives it, with each row's own m/m in real spending and in
    prices."""
    out = contributions.summary(result, index, points, month)
    if out is None:
        return None
    at = lambda key: {k: v.get(out["as_of"]) for k, v in result["own"][key].items()}
    out["total"] |= at("total")
    by_tag = {index["groups"][k]["tag"]: k for k in GROUPS}
    for g in out["groups"]:
        g |= at(by_tag[g["tag"]])
    for c in out["components"]:
        c |= at(c["full_name"])
    return out


def coverage(cfg: dict, index: dict, bea: dict) -> list[str]:
    """The three tables name the same lines, and every category has the months of the total."""
    problems, tables = [], {k: bea.get(t) for k, t in TABLES.items()}
    if None in tables.values():
        return [f"spending: Table {TABLES[k]} is missing" for k, t in tables.items() if t is None]
    for n, (_, name) in tables["price"]["lines"].items():
        for k in ("quantity", "spending"):
            other = tables[k]["lines"].get(n, (None, None))[1]
            if other != name:
                problems.append(
                    f"spending: line {n} is {name!r} in {TABLES['price']}, {other!r} in {TABLES[k]}"
                )
    if problems:
        return problems
    names = [
        bea[t]["lines"].get(cfg["spending"]["services_line"], (None, ""))[1] for t in ("T20803", "T20804")
    ]
    if names != ["PCE services excluding energy and housing"] * 2:
        problems.append(f"spending: line {cfg['spending']['services_line']} is {names}")
    found = series(index, bea)
    top = found[index["aggregates"]["all_items"]["price"]]
    for code, s in found.items():
        for k in TABLES:
            if missing := sorted(set(top[k]) - set(s[k])):
                problems.append(
                    f"spending: {code} has no {k} in {missing[0]}"
                    + (f" and {len(missing) - 1} more months" if len(missing) > 1 else "")
                )
            if max(top[k]) != max(top["quantity"]):
                problems.append(
                    f"spending: {TABLES[k]} ends in {max(top[k])}, {TABLES['quantity']} in "
                    f"{max(top['quantity'])}"
                )
    return problems


def check(cfg: dict, index: dict, bea: dict, found: dict, limits: dict) -> tuple[list[str], int, dict]:
    """The contributions add up to the m/m of BEA's own index; that m/m, and each contribution BEA publishes
    too (Tables 2.8.1 and 2.8.2), are reproduced within its rounding. (problems, numbers compared, largest
    gaps)"""
    problems, compared = [], 0
    size, month = max((abs(v), m) for m, v in found["other"].items())
    gaps = {"sum": size}
    if size > limits["sum"]:
        problems.append(
            f"the categories miss the m/m of real consumer spending by {size:.4f} points in {month}, "
            f"limit {limits['sum']}"
        )
    for m, v in found["total"].items():
        gap = abs(sum(g[m] for g in found["groups"].values()) - v)
        gaps["groups"] = max(gaps.get("groups", 0.0), gap)
        if gap > limits["groups"]:
            problems.append(
                f"the groups miss the m/m of real consumer spending by {gap:.4f} points in {m}, limit "
                f"{limits['groups']}"
            )
    last = sorted(found["total"])[-limits["window_months"] :]

    def compare(kind: str, name: str, ours: dict, table: str, line: int) -> None:
        nonlocal compared
        theirs = by_month(bea[table]["data"][bea[table]["lines"][line][0]])
        for m in last:
            gap = abs(ours[m] - theirs[m]) if m in theirs else 99
            compared, gaps[kind] = compared + 1, max(gaps.get(kind, 0.0), gap)
            if gap > limits[kind]:
                problems.append(f"{name} {m}: ours {ours[m]:.4f}, BEA's {theirs.get(m)}")

    compare("published_change", "real consumer spending, m/m", found["total"], "T20801", 1)
    line = {code: n for n, (code, _) in bea["T20803"]["lines"].items()}  # Table 2.8.2 has the lines of 2.8.3
    for item, _, history in found["components"]:
        code = found["series"][item["price"]]["code"]
        if code in line:
            compare("published_contribution", item["name"], history, "T20802", line[code])
    for key in GROUPS:
        spec = index["groups"][key]["aggregate"]
        price = index["aggregates"][spec["plus"][0]]["price"]
        code = bea[TABLES["quantity"]]["lines"][
            next(n for n, (c, _) in bea[TABLES["price"]]["lines"].items() if c == price)
        ][0]
        n = cfg["spending"]["services_line"] if spec.get("minus") else line.get(code)
        if n:
            compare("published_contribution", index["groups"][key]["name"], found["groups"][key], "T20802", n)
    return problems, compared, gaps
