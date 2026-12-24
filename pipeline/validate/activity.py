"""Checks of the Real activity monitor: licences, missing months, our growth rates of real GDP and its components
against BEA's, and the sums of the contributions (limits in config/sources.yaml, `checks.activity`)."""

from pipeline.measures.activity import QUARTERLY, by_month
from pipeline.measures.labor import live
from pipeline.validate.labor import lacking, result

LINES = {"T10102": "T10101", "T10103": "T10101"}  # the same lines in the same order


def licences(sources: dict) -> dict:
    needed = {"bea": "bea", "bls": "bls"} | {s["id"]: s["licence"] for s in sources["activity_external"]}
    bad = [name for name, key in needed.items() if not (entry := sources["licences"].get(key) or {}).get("status") == "confirmed" or not all(entry.get(k) for k in ("attribution", "url", "checked"))]
    return result("activity licences", [f"{n}: licence not confirmed, or no attribution, terms or date" for n in bad])


def coverage(cfg: dict, bea: dict, cpi: dict) -> dict:
    """Every line is where the configuration says, ends with the others of its release and lacks no month."""
    problems, ends = [], {}
    for r in live(cfg):
        if not r.get("table"):
            continue
        code, _ = bea.get(r["table"], {"lines": {}})["lines"].get(r["line"], (None, None))
        if code != r["series"]:
            problems.append(f"{r['id']}: {r['table']} line {r['line']} is {code}, not {r['series']}")
            continue
        months = by_month(bea[r["table"]]["data"][code])
        ends.setdefault(r["release"], {})[r["id"]] = max(months, default="")
        problems += lacking(r["id"], months, 3 if r["release"] in QUARTERLY else 1, {}) if months else [f"{r['id']}: no data"]
    for found in ends.values():
        newest = max(found.values())
        problems += [f"{i}: ends in {m}, others in {newest}" for i, m in found.items() if m < newest]
    for table, other in LINES.items():
        for c in cfg["components"]:
            pair = [bea[t]["lines"].get(c["line"], (None, None))[1] for t in (table, other)]
            if pair[0] != pair[1] and not c.get("signs"):  # those have a contribution and no growth rate
                problems.append(f"line {c['line']} is {pair[0]!r} in {table}, {pair[1]!r} in {other}")
    problems += lacking("CPI", cpi, 1, cfg["known_gaps"]["cpi"]) if cpi else ["CPI: no data"]
    return result("activity coverage", problems)


def growth(cfg: dict, bea: dict, found: dict, limits: dict) -> dict:
    """Our q/q ann. of real GDP and its components against BEA's Table 1.1.1, over the last quarters."""
    problems, compared, largest = [], 0, 0.0
    for c in cfg["components"]:
        if c.get("signs"):
            continue
        theirs = by_month(bea["T10101"]["data"][bea["T10101"]["lines"][c["line"]][0]])
        ours = found["rows"][c["line"]]["q"]
        for m in sorted(theirs)[-limits["window_quarters"]:]:
            gap = abs(ours[m] - theirs[m]) if m in ours else 99
            compared, largest = compared + 1, max(largest, gap)
            if gap > limits["percent"]:
                problems.append(f"{c.get('long', c['name'])} {m}: ours {ours.get(m)}, BEA's {theirs[m]}")
    return result("activity growth rates", problems, compared=compared, gaps={"growth rate": round(largest, 4)})


def sums(cfg: dict, bea: dict, found: dict, limits: dict) -> dict:
    """The contributions of each split add up to the growth of real GDP, within the rounding of what BEA publishes."""
    problems, gaps = [], {}
    for key, parts in cfg["splits"].items():
        limit = limits["growth_rounding"] + limits["contribution_rounding"] * sum(len(p["lines"]) for p in parts) + 1e-6
        gap, m = max((abs(sum(p[m] for p in found["splits"][key]) - v), m) for m, v in found["growth"].items())
        gaps[" + ".join(p["name"] for p in parts)] = round(gap, 4)
        if gap > limit:
            problems.append(f"{key}: the parts miss real GDP growth by {gap:.3f} points in {m}, limit {limit:.3f}")
    return result("activity contributions add up", problems, compared=len(found["growth"]) * len(cfg["splits"]), gaps=gaps)


def outside_months(cfg: dict, outside: dict) -> dict:
    """Retail sales, and the quarters of BEA's first estimates, lack no month."""
    problems = []
    for key, step in (("census_retail", 1), ("bea_first", 3)):
        if months := outside["series"].get(key, {}).get("months"):
            problems += lacking(key, months, step, {})
    return result("activity outside series", problems)


def run(cfg: dict, sources: dict, bea: dict, found: dict, outside: dict) -> list[dict]:
    limits = sources["checks"]["activity"]
    return [growth(cfg, bea, found, limits), sums(cfg, bea, found, limits), outside_months(cfg, outside)]
