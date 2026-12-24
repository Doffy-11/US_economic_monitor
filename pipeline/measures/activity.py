"""The Real activity monitor's measures (config/activity.yaml), from BEA tables, the CPI and outside files
(docs/METHODS.md, "Real activity").

compute() gives, for each live indicator, {"lv", "d1", "d3", "d6", "d12"} by month, as for the labor market
(pipeline/measures/labor.py); a quarter is its last month. gdp() gives the components of GDP by quarter,
nowcasts() the Banks' estimates beside BEA's first ones. A value that needs a missing month is left out.
"""

from pipeline.measures.labor import PRECISION, changes, live
from pipeline.months import shift

QUARTERLY = ("gdp", "gdp_detail", "productivity", "tfp", "plant", "gdpnow", "ny_nowcast")
MODELS = ("gdpnow", "ny_nowcast")


def by_month(series: dict) -> dict[str, float]:
    """{"2026Q3" or "2026-11": value} with a quarter as its last month, and without the empty ones."""
    return {
        (f"{k[:4]}-{int(k[5]) * 3:02d}" if "Q" in k else k): v
        for k, v in sorted(series.items())
        if v is not None
    }


def ratio(level: dict, price: dict) -> dict[str, float]:
    """A dollar amount divided by a price index: its level in the dollars of the index's base period, times
    100."""
    return {m: 100 * v / price[m] for m, v in level.items() if m in price}


def level_of(r: dict, bea: dict, bls: dict, cpi: dict, outside: dict) -> dict[str, float] | None:
    """The level of one indicator: a published series, or a published amount divided by a price index."""
    if r["release"] == "retail":
        sales = outside["series"].get(r["from"][0])
        return ratio({m: v["value"] for m, v in sales["months"].items()}, cpi) if sales else None
    if not r.get("table"):  # an outside file, or a BLS series
        found = outside["series"].get(r["from"][0])
        level = {m: v["value"] for m, v in found["months"].items()} if found else bls.get(r["from"][0])
        return ratio(level, bls[r["price"]]) if level and r.get("price") else level
    level = by_month(bea[r["table"]]["data"][r["series"]])
    return ratio(level, by_month(bea["T20804"]["data"][r["from"][1]])) if r.get("from") else level


def paths(outside: dict, model: str) -> dict[str, dict[str, float]]:
    """{quarter: {day: estimate}} of one model."""
    return {
        key.split(":")[1]: {d: v["value"] for d, v in s["months"].items()}
        for key, s in outside["series"].items()
        if key.startswith(f"{model}:")
    }


def nowcasts(outside: dict, known: dict) -> dict:
    """Each model's estimates of the quarters BEA has not published yet (`now`: {model: {quarter: {day:
    value}}}), and its last one before BEA's first estimate of each past quarter (`last`: {model: {quarter:
    {day, value}}})."""
    first = outside["series"].get("bea_first", {}).get("months", {})
    if not first:
        return {"first": {}, "quarter": None, "now": {}, "last": {}}
    quarter = shift(max(first), 3)
    out: dict = {"first": first, "quarter": quarter, "now": {}, "last": {}}
    for model in MODELS:
        found = paths(outside, model)
        if not found:
            continue
        out["now"][model] = {q: p for q, p in sorted(found.items()) if q >= quarter}
        out["last"][model] = {}
        for q, p in sorted(found.items()):
            before = [d for d in p if q in first and d < first[q]["day"]]
            if before and q not in known.get(
                model, {}
            ):  # an estimate of the day of the release itself comes too late
                out["last"][model][q] = {"day": max(before), "value": p[max(before)]}
    return out


def compute(cfg: dict, bea: dict, bls: dict, cpi: dict, outside: dict, now: dict) -> dict[str, dict]:
    """{indicator: {"lv", "d1", "d3", "d6", "d12"}}, rounded and from the first month shown. An outside source
    that has never been read leaves its indicator out."""
    first, out = cfg["first_month"], {}
    for r in live(cfg):
        if r["unit"] == "nowcast":
            model = r["from"][0]
            if model not in now["now"]:
                continue
            level = {q: v["value"] for q, v in now["last"][model].items()}
            if path := now["now"][model].get(now["quarter"]):
                level[now["quarter"]] = path[max(path)]
            values = {**changes({}, "percent"), "lv": level}
        else:
            level = level_of(r, bea, bls, cpi, outside)
            if level is None:
                continue
            if r["unit"] == "pace":  # its publisher gives the growth rate and no level
                values = {**changes({}, "percent"), "d3": level}
            else:
                values = changes(
                    level, "percent" if r["unit"] == "percent" else "index", r["release"] in QUARTERLY
                )
            if r["unit"] == "homes":  # a yearly rate already: its changes are m/m and y/y
                values |= {"d3": {}, "d6": {}}
        out[r["id"]] = {
            k: {m: round(v, PRECISION) for m, v in sorted(months.items()) if m >= first}
            for k, months in values.items()
        }
    return out


def gdp(cfg: dict, bea: dict) -> dict:
    """{"rows": {line: {"q": q/q ann., "c": contribution as published, "y": y/y}}, "growth": published growth
    of real GDP, "splits": {id: [{quarter: value}, ...]}}, by quarter, from the first month shown."""
    first = cfg["first_month"]
    kept = lambda values: {m: round(v, PRECISION) for m, v in values.items() if m >= first}
    contribution = {
        n: by_month(bea["T10102"]["data"][code]) for n, (code, _) in bea["T10102"]["lines"].items()
    }
    published = by_month(bea["T10101"]["data"][bea["T10101"]["lines"][1][0]])
    rows = {}
    for c in cfg["components"]:
        n = c["line"]
        if n == 1:  # chained dollars have more digits than the index
            level = by_month(bea["T11706"]["data"]["A191RX"])
        else:
            level = {} if c.get("signs") else by_month(bea["T10103"]["data"][bea["T10103"]["lines"][n][0]])
        moves = changes(level, "index", True)
        rows[n] = {
            "q": kept(moves["d3"]),
            "c": kept(published if n == 1 else contribution[n]),
            "y": kept(moves["d12"]),
        }
    splits = {
        key: [kept({m: sum(contribution[n][m] for n in part["lines"]) for m in published}) for part in parts]
        for key, parts in cfg["splits"].items()
    }
    return {"rows": rows, "growth": kept(published), "splits": splits}
