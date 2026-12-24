"""Checks of the Real activity monitor: licences, missing months, our growth rates of real GDP and its
components against BEA's, and the sums of the contributions (limits in config/sources.yaml,
`checks.activity`)."""

from pipeline.measures import spending
from pipeline.measures.activity import QUARTERLY, by_month
from pipeline.measures.labor import live
from pipeline.validate.labor import lacking, result

LINES = {"T10102": "T10101", "T10103": "T10101"}  # the same lines in the same order


def licences(sources: dict) -> dict:
    """Every source of the monitor has a confirmed licence, with its credit, its terms and the date they were
    read."""
    needed = {"bea": "bea", "bls": "bls"} | {s["id"]: s["licence"] for s in sources["activity_external"]}
    bad = [
        name
        for name, key in needed.items()
        if not (entry := sources["licences"].get(key) or {}).get("status") == "confirmed"
        or not all(entry.get(k) for k in ("attribution", "url", "checked"))
    ]
    return result(
        "activity licences", [f"{n}: licence not confirmed, or no attribution, terms or date" for n in bad]
    )


def coverage(cfg: dict, index: dict, bea: dict, bls: dict) -> dict:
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
        problems += (
            lacking(r["id"], months, 3 if r["release"] in QUARTERLY else 1, {})
            if months
            else [f"{r['id']}: no data"]
        )
    for found in ends.values():
        newest = max(found.values())
        problems += [f"{i}: ends in {m}, others in {newest}" for i, m in found.items() if m < newest]
    for table, other in LINES.items():
        for c in cfg["components"]:
            pair = [bea[t]["lines"].get(c["line"], (None, None))[1] for t in (table, other)]
            if pair[0] != pair[1] and not c.get("signs"):  # those have a contribution and no growth rate
                problems.append(f"line {c['line']} is {pair[0]!r} in {table}, {pair[1]!r} in {other}")
    for name, step, gaps in [
        (cfg["bls"]["series"], 1, cfg["known_gaps"]["cpi"]),
        *((s, 1, {}) for s in cfg["bls"]["prices"]),
        *((s, 3, {}) for s in cfg["bls"]["productivity"]),
    ]:
        problems += lacking(name, bls[name], step, gaps) if bls.get(name) else [f"{name}: no data"]
    return result("activity coverage", problems + spending.coverage(cfg, index, bea))


def spending_sums(cfg: dict, sources: dict, index: dict, bea: dict, found: dict) -> dict:
    """The contributions of the categories add up to the m/m of real consumer spending, and match those BEA
    publishes."""
    problems, compared, gaps = spending.check(
        cfg, index, bea, found, sources["checks"]["activity"]["spending"]
    )
    return result(
        "consumer spending contributions",
        problems,
        compared=compared,
        gaps={k: round(v, 4) for k, v in gaps.items()},
    )


def growth(cfg: dict, bea: dict, found: dict, limits: dict) -> dict:
    """Our q/q ann. of real GDP and its components against BEA's Table 1.1.1, over the last quarters."""
    problems, compared, largest = [], 0, 0.0
    for c in cfg["components"]:
        if c.get("signs"):
            continue
        theirs = by_month(bea["T10101"]["data"][bea["T10101"]["lines"][c["line"]][0]])
        ours = found["rows"][c["line"]]["q"]
        for m in sorted(theirs)[-limits["window_quarters"] :]:
            gap = abs(ours[m] - theirs[m]) if m in ours else 99
            compared, largest = compared + 1, max(largest, gap)
            if gap > limits["percent"]:
                problems.append(f"{c.get('long', c['name'])} {m}: ours {ours.get(m)}, BEA's {theirs[m]}")
    return result(
        "activity growth rates", problems, compared=compared, gaps={"growth rate": round(largest, 4)}
    )


def sums(cfg: dict, bea: dict, found: dict, limits: dict) -> dict:
    """The contributions of each split add up to the growth of real GDP, within the rounding of what BEA
    publishes."""
    problems, gaps = [], {}
    for key, parts in cfg["splits"].items():
        limit = (
            limits["growth_rounding"]
            + limits["contribution_rounding"] * sum(len(p["lines"]) for p in parts)
            + 1e-6
        )
        gap, m = max(
            (abs(sum(p[m] for p in found["splits"][key]) - v), m) for m, v in found["growth"].items()
        )
        gaps[" + ".join(p["name"] for p in parts)] = round(gap, 4)
        if gap > limit:
            problems.append(
                f"{key}: the parts miss real GDP growth by {gap:.3f} points in {m}, limit {limit:.3f}"
            )
    return result(
        "activity contributions add up",
        problems,
        compared=len(found["growth"]) * len(cfg["splits"]),
        gaps=gaps,
    )


def published_changes(cfg: dict, bls: dict, values: dict, outside: dict, limits: dict) -> list[dict]:
    """Labor productivity against BLS's own changes, over the last quarters; industrial production against
    those of the Board's release, which holds six months and the change over twelve."""
    done, problems, compared, largest = [], [], 0, 0.0

    def compare(name: str, m: str, ours: float | None, theirs: float, limit: float) -> None:
        nonlocal compared, largest
        gap = 99 if ours is None else abs(ours - theirs)
        compared, largest = compared + 1, max(largest, gap)
        if gap > limit:
            problems.append(f"{name} {m}: ours {ours}, published {theirs}")

    for r in live(cfg):
        if r["release"] == "productivity":
            for key, series in zip(("d3", "d12"), cfg["bls"]["productivity"][r["from"][0]], strict=True):
                theirs = bls.get(series, {})
                for m in sorted(theirs)[-limits["window_quarters"] :] or [None]:
                    compare(
                        f"{r['id']} {key}",
                        m,
                        values[r["id"]][key].get(m),
                        theirs.get(m, 99),
                        limits["productivity"],
                    )
    done.append(
        result("activity labor productivity", problems, compared=compared, gaps={"change": round(largest, 4)})
    )
    problems, compared, largest = [], 0, 0.0
    for r in live(cfg):
        if r["release"] == "ip" and r["unit"] == "real" and r["id"] in values:
            for m, v in outside["series"].get(f"check_{r['from'][0]}", {}).get("months", {}).items():
                compare(
                    f"{r['id']} m/m",
                    m,
                    values[r["id"]]["d1"].get(m),
                    v["value"],
                    limits["industrial_production"],
                )
                if "yy" in v:
                    compare(
                        f"{r['id']} y/y",
                        m,
                        values[r["id"]]["d12"].get(m),
                        v["yy"],
                        limits["industrial_production"],
                    )
    return [
        *done,
        result(
            "activity industrial production", problems, compared=compared, gaps={"change": round(largest, 4)}
        ),
    ]


def outside_months(cfg: dict, outside: dict) -> dict:
    """The outside series we use, and the quarters of BEA's first estimates, lack no month."""
    problems = []
    used = {d["id"]: 1 for d in cfg["production_breadth"]} | {
        r["from"][0]: 3 if r["release"] in QUARTERLY else 1
        for r in live(cfg)
        if not r.get("table") and r["unit"] != "nowcast"
    }
    for key, step in {**used, "bea_first": 3}.items():
        if months := outside["series"].get(key, {}).get("months"):
            problems += lacking(key, months, step, {})
    return result("activity outside series", problems)


def run(
    cfg: dict, sources: dict, bea: dict, bls: dict, found: dict, values: dict, outside: dict
) -> list[dict]:
    """Every check that needs the measures."""
    limits = sources["checks"]["activity"]
    return [
        growth(cfg, bea, found, limits),
        sums(cfg, bea, found, limits),
        *published_changes(cfg, bls, values, outside, limits),
        outside_months(cfg, outside),
    ]
