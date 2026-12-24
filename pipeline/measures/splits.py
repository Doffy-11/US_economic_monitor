"""Underlying gauges: core goods, shelter and services excluding shelter, at 3 and 12 months.

Published indexes where they exist. BLS publishes no CPI index for services excluding shelter,
so it is derived from core services and shelter with their weights (docs/METHODS.md).
"""

from pipeline.measures.contributions import Cpi
from pipeline.measures.rates import change
from pipeline.months import shift


def derived(levels: dict, weights, plus: str, minus: str) -> dict:
    """Chain an index for `plus` less `minus` from their changes and weights, from the first
    month that has weights.

    Between two published months (one apart, or two across a month never published) the
    change is (w+ x change+ - w- x change-) / (w+ - w-), with the weights of the first month.
    """
    months = sorted(
        m for m in levels[plus] if levels[plus][m] is not None and levels[minus].get(m) is not None
    )
    out = {}
    for before, now in zip(months, months[1:]):
        a, b = weights(plus, before), weights(minus, before)
        if a is None or b is None:
            if out:
                break  # never bridge a link with no weights: the series stops here
            continue
        out.setdefault(before, 100.0)  # the chain starts at the first month with weights
        up = levels[plus][now] / levels[plus][before] - 1
        down = levels[minus][now] / levels[minus][before] - 1
        out[now] = out[before] * (1 + (a * up - b * down) / (a - b))
    return out


def cpi_lines(data, index: dict) -> dict:
    """The CPI for core goods, shelter, and core services excluding shelter, which we derive: (adjusted,
    unadjusted) indexes."""
    agg = index["aggregates"]
    level = {
        k: {m: r["value"] for m, r in data.bls[agg[k][f]].items()}
        for k in ("core_goods", "shelter", "core_services")
        for f in ("sa",)
    }
    plain = {
        k: {m: r["value"] for m, r in data.bls[agg[k]["nsa"]].items()} for k in ("core_services", "shelter")
    }
    source = Cpi(data, index)

    def adjusted_weight(key, month):  # weight for the change that starts in `month`
        return source.weight(agg[key], shift(month, 1)) or source.weight(agg[key], month)

    def plain_weight(key, month):
        for m in (shift(month, 1), month):
            text = data.bls[agg[key]["nsa"]].get(m, {}).get("aspects", {}).get(index["weights"]["aspect"])
            if text not in (None, "-"):
                return float(text)
        return None

    goods_plain = {m: r["value"] for m, r in data.bls[agg["core_goods"]["nsa"]].items()}
    shelter_plain = plain["shelter"]
    return {
        # 3-month rates from adjusted indexes, 12-month rates from unadjusted ones, as BLS does.
        "core_goods": (level["core_goods"], goods_plain),
        "shelter": (level["shelter"], shelter_plain),
        "services_ex_shelter": (
            derived(level, adjusted_weight, "core_services", "shelter"),
            derived(plain, plain_weight, "core_services", "shelter"),
        ),
    }


def pce_lines(data, index: dict, published: dict) -> dict:
    """PCE prices of core goods, housing, and services excluding energy and housing, all published by BEA."""
    prices = data.bea["U20404"]
    goods, housing = (
        prices[index["aggregates"]["core_goods"]["price"]],
        prices[index["aggregates"]["housing"]["price"]],
    )
    services = data.bea["T20804"][published["pce_services_ex_shelter"]]
    return {
        "core_goods": (goods, goods),
        "shelter": (housing, housing),
        "services_ex_shelter": (services, services),
    }


def compute(data, categories: dict, sources: dict) -> dict:
    """{"cpi_core_goods": {month: {1: m/m, 3: 3m ann., 6: 6m ann., 12: y/y}}, ...}"""
    lines = {
        "cpi": cpi_lines(data, categories["cpi"]),
        "pce": pce_lines(data, categories["pce"], sources["checks"]["splits"]),
    }
    out = {}
    for family, parts in lines.items():
        for key, (short, year) in parts.items():
            months = sorted(set(short) | set(year))
            out[f"{family}_{key}"] = {
                m: {h: change(year if h == 12 else short, m, h) for h in (1, 3, 6, 12)} for m in months
            }
    return out


def check(data, categories: dict, sources: dict, result: dict) -> dict:
    """The derived CPI series, recombined with shelter, reproduces core services' 12-month rate."""
    spec, problems, worst = sources["checks"]["splits"], [], 0.0
    index = categories["cpi"]
    agg = index["aggregates"]
    plain = {
        k: {m: r["value"] for m, r in data.bls[agg[k]["nsa"]].items()} for k in ("core_services", "shelter")
    }
    lines = cpi_lines(data, index)
    services, shelter = lines["services_ex_shelter"][1], plain["shelter"]
    latest = max(services)
    for back in range(spec["window_months"]):
        m = shift(latest, -back)
        start = shift(m, -1)
        if None in (
            services.get(m),
            services.get(start),
            shelter.get(m),
            shelter.get(start),
            plain["core_services"].get(m),
            plain["core_services"].get(start),
        ):
            continue
        aspect = index["weights"]["aspect"]
        texts = [
            data.bls[agg[k]["nsa"]].get(m, {}).get("aspects", {}).get(aspect)
            for k in ("core_services", "shelter")
        ]
        if any(t in (None, "-") for t in texts):
            continue
        a, b = map(float, texts)
        mix = ((a - b) * (services[m] / services[start] - 1) + b * (shelter[m] / shelter[start] - 1)) / a
        gap = abs(mix - (plain["core_services"][m] / plain["core_services"][start] - 1)) * 100
        worst = max(worst, gap)
        if gap > spec["tolerance_pp"]:
            problems.append(
                f"cpi services ex shelter {m}: recombined change misses core services by {gap:.4f} points"
            )
    # Outside check against a BLS index that covers almost the same spending.
    outside, outer = spec["outside"], 0.0
    published = {m: r["value"] for m, r in data.bls[outside["nsa"]].items()}
    compared = 0
    for back in range(outside["window_months"]):
        m, base = shift(latest, -back), shift(latest, -back - 12)
        if None in (services.get(m), services.get(base), published.get(m), published.get(base)):
            continue
        compared += 1
        gap = ((services[m] / services[base]) - (published[m] / published[base])) * 100
        outer = max(outer, abs(gap))
        if abs(gap) > outside["tolerance_pp"]:
            problems.append(
                f"cpi services ex shelter {m}: 12-month rate {gap:+.2f} points from services less rent "
                "of shelter"
            )
    if not compared:
        problems.append("cpi services ex shelter: nothing to compare with services less rent of shelter")
    for key, months in result.items():
        if not any(r[12] is not None for r in months.values()):
            problems.append(f"{key}: no 12-month rate")
    return {
        "check": "splits",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "largest_gap": round(worst, 6),
        "largest_outside_gap": round(outer, 3),
    }
