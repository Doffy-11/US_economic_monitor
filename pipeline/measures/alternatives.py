"""All measures of inflation (docs/METHODS.md, "Compare inflation measures").

Each measure is a BEA line, a line with others taken out by spending share, or our median and
trimmed mean. For each: m/m, 3m ann., 6m ann. and y/y every month.
Also the data the page needs to let a reader leave out any category ("Make your own"), with the
same arithmetic, which the page's tests compare with the rows computed here.
"""

from pipeline.measures import external as ext
from pipeline.measures import pce_breakdown as pb
from pipeline.measures import trimmed as tm
from pipeline.measures.rates import change as rates_change
from pipeline.months import shift
from pipeline.validate.raw import RawData

HORIZONS, KEYS = pb.HORIZONS, pb.KEYS


def _line(data: RawData, table: str, line: int) -> dict:
    code, _ = data.bea_lines[table][line]
    return data.bea[table][code]


def leave_out_change(
    prices: dict, spending: dict, base: int, out: list, month: str, horizon: int
) -> float | None:
    """Change of `base` over the window without the `out` lines, by spending share at its start."""
    start = shift(month, -horizon)
    whole = pb.cumulative(prices[base], month, horizon)
    total = spending[base].get(start)
    if whole is None or not total:
        return None
    parts = []
    for n in out:
        c, s = pb.cumulative(prices[n], month, horizon), spending[n].get(start)
        if c is None or s is None:
            return None
        parts.append((s / total, c))
    return pb.leave_out(whole, parts)


def average(yearly: dict, years: list[int], quarterly: bool = False) -> float | None:
    """Mean y/y over every month (or quarter end) of `years`, inclusive; None if one is missing."""
    first, last = years
    months = (3, 6, 9, 12) if quarterly else range(1, 13)
    values = [yearly.get(f"{y}-{m:02d}") for y in range(first, last + 1) for m in months]
    return None if None in values else sum(values) / len(values)


def quarterly_rates(levels: dict) -> dict:
    """A quarterly index on the month that ends each quarter: q/q annualized in the 3m column,
    two quarters annualized in the 6m column, four quarters in y/y; no m/m."""
    quarters = sorted(q for q, v in levels.items() if v is not None)
    end = lambda q: f"{q[:4]}-{int(q[5]) * 3:02d}"
    rates = {h: {} for h in HORIZONS}
    for i, q in enumerate(quarters):
        for h, back, power in ((3, 1, 4), (6, 2, 2), (12, 4, 1)):
            if i >= back:
                rates[h][end(q)] = ((levels[q] / levels[quarters[i - back]]) ** power - 1) * 100
    return rates


def _summary(rates: dict, years: list[int], quarterly: bool = False) -> dict:
    """The row's own latest month (its index's last release), its rates then, and its history."""
    filled = [m for m in rates[12] if rates[12][m] is not None] or [
        m for h in HORIZONS for m in rates[h] if rates[h][m] is not None
    ]
    latest = max(filled) if filled else None
    return {
        "as_of": latest,
        "latest": {KEYS[h]: rates[h].get(latest) for h in HORIZONS},
        "average": average(rates[12], years, quarterly),
        "history": {KEYS[h]: {m: v for m, v in rates[h].items() if v is not None} for h in HORIZONS},
    }


def _bls(data: RawData, ids: dict) -> dict:
    """Rates of a BLS series: m/m, 3m and 6m from the adjusted index when there is one, y/y from
    the unadjusted index, as BLS reports them."""
    level = lambda i: {m: r["value"] for m, r in data.bls[i].items()}
    year = level(ids["nsa"])
    short = level(ids["sa"]) if ids.get("sa") else year
    months = sorted(set(short) | set(year))
    return {h: {m: rates_change(year if h == 12 else short, m, h) for m in months} for h in HORIZONS}


def compute(
    data: RawData,
    categories: dict,
    middle: dict,
    gauges: dict | None = None,
    spread: dict | None = None,
    external: dict | None = None,
    licences: dict | None = None,
) -> dict:
    """{as_of, sections, groups: [{id, label, section, rows: [{id, name, explain, source, family,
    as_of, latest, average, history}]}]}. `middle`: our median and trimmed-mean series by name;
    `gauges`: the Underlying-gauge splits; `spread`: the breadth results."""
    cfg, tree = categories["pce_alternatives"], categories["pce_breakdown"]
    rows_cfg = [r for g in cfg["groups"] for r in g["rows"]]
    lines = (
        {r.get("line") for r in rows_cfg}
        | {r.get("base") for r in rows_cfg}
        | {n for r in rows_cfg for n in r.get("out", [])}
        | {1}
    )
    lines.discard(None)
    prices = {n: _line(data, tree["prices"], n) for n in lines}
    spending = {n: _line(data, tree["spending"], n) for n in lines}
    months = sorted(m for m, v in prices[1].items() if v is not None)
    out = {
        "as_of": months[-1],
        "average_years": cfg["average_years"],
        "sections": cfg["sections"],
        "key_rows": cfg["key_rows"],
        "groups": [],
    }
    for group in cfg["groups"]:
        rows = []
        for row in group["rows"]:
            quarterly, only, extra = False, None, {}
            if "external" in row:
                # a Bank or Treasury series, as published: no average or other derived number
                found = (external or {}).get("series", {}).get(row["external"])
                if not found:
                    continue
                src = external["sources"][found["source"]]
                rates, only = ext.rates(found["months"])
                extra = {
                    "credit": licences[src["licence"]]["attribution"],
                    "page": src["page"],
                    "retrieved": src["retrieved"],
                    "status": src["status"],
                    "unit_label": row.get("unit", "%"),
                    "digits": row.get("digits", 1),
                    "publisher": found["source"],
                    "download": licences[src["licence"]].get("download", True),
                    "published": row.get("published"),
                    "index": bool(row.get("index")),
                    "through": src.get("through"),
                    "to_date": src.get("to_date", False),
                }
            elif "line" in row:
                rates = {
                    h: {m: pb.as_rate(pb.cumulative(prices[row["line"]], m, h), h) for m in months}
                    for h in HORIZONS
                }
            elif "base" in row:
                rates = {
                    h: {
                        m: pb.as_rate(leave_out_change(prices, spending, row["base"], row["out"], m, h), h)
                        for m in months
                    }
                    for h in HORIZONS
                }
            elif "trimmed" in row:
                monthly = middle[row["trimmed"]]
                every = tm.horizons(monthly)
                # m/m is the monthly value itself; 3 and 6 months annualized; 12 is y/y
                rates = {1: dict(monthly), **{h: {m: r[h] for m, r in every.items()} for h in (3, 6, 12)}}
            elif "split" in row:
                series = gauges[row["split"]]
                rates = {h: {m: r[h] for m, r in series.items()} for h in HORIZONS}
            elif "bls" in row:
                rates = _bls(data, row["bls"])
            elif "bea_q" in row:
                code, _ = data.bea_lines[row["bea_q"]["table"]][row["bea_q"]["line"]]
                rates, quarterly = quarterly_rates(data.bea[row["bea_q"]["table"]][code]), True
            else:  # a breadth share: percent of core spending or categories, on y/y
                b = row["breadth"]
                found = spread[f"{b['family']}_{b.get('scope', 'core')}"]["months"]
                rates = {h: {} for h in HORIZONS}
                rates[12] = {m: s["bands"][b["band"]][b["weight"]] for m, s in found.items() if s}
                only = "yy"
            rows.append(
                {k: row[k] for k in ("id", "name", "explain")}
                | {
                    "source": _source(row),
                    "family": row.get("family", group.get("family", "pce")),
                    "frequency": "quarterly" if quarterly else "monthly",
                    "only": only,
                    "unit": "level" if extra and only else "share" if only else "rate",
                }
                | _summary(rates, cfg["average_years"], quarterly)
                | extra
                | ({"average": None} if extra else {})
            )
            if extra:
                rows[-1]["preliminary"] = bool(found["months"].get(rows[-1]["as_of"], {}).get("preliminary"))
        out["groups"].append(
            {"id": group["id"], "label": group["label"], "section": group.get("section", "pce"), "rows": rows}
        )
    return out


def _source(row: dict) -> str:
    if "line" in row:
        return f"BEA Table 2.4.4U, line {row['line']}"
    if "base" in row:
        return (
            f"Author’s calculations: Table 2.4.4U line {row['base']} without "
            f"line{'s' if len(row['out']) > 1 else ''} {' and '.join(map(str, row['out']))}, by spending "
            "share"
        )
    if "split" in row:
        return (
            "BEA Table 2.8.4 (PCE services excluding energy and housing)"
            if row["split"].startswith("pce")
            else "Author’s calculations from BLS core services and shelter, with their relative importance"
        )
    if "bls" in row:
        ids = row["bls"]
        if not ids.get("sa"):
            return f"U.S. Bureau of Labor Statistics, series {ids['nsa']}"
        return f"U.S. Bureau of Labor Statistics, series {ids['sa']} (m/m, 3m, 6m) and {ids['nsa']} (y/y)"
    if "bea_q" in row:
        return (
            "U.S. Bureau of Economic Analysis, Table "
            f"{row['bea_q']['table'][1]}.{int(row['bea_q']['table'][2:4])}.{int(row['bea_q']['table'][4:])}, "
            f"line {row['bea_q']['line']}"
        )
    if "external" in row:
        name = row.get("publisher_name", "Published by its source")
        return name if name.endswith("author’s calculations") else f"{name}; shown as published"
    if "breadth" in row:
        return (
            f"Author’s calculations from {'BLS' if row['breadth']['family'] == 'cpi' else 'BEA'} components "
            "(Inflation breadth page)"
        )
    agency = "BLS CPI" if row.get("trimmed", "").startswith("cpi") else "BEA PCE"
    return f"Author’s calculations from {agency} components (see Methods)"


def custom_inputs(data: RawData, categories: dict, latest: str) -> dict:
    """What the page needs to leave out any category: for every row of the PCE tree and the four
    published starting points, spending at the start of each window and the change over it, at
    the latest month (1, 3, 6 and 12 months)."""
    cfg, tree = categories["pce_alternatives"], categories["pce_breakdown"]
    ids = [r["id"] for r in pb.nodes(tree) if r["id"] != "xh"] + [n for n in cfg["custom_bases"].values()]
    prices = {n: _line(data, tree["prices"], n) for n in set(ids)}
    spending = {n: _line(data, tree["spending"], n) for n in set(ids)}
    windows = [(latest, h) for h in (1, 3, 6, 12)]
    sign = {r["id"]: r["sign"] for r in pb.nodes(tree)}
    items = {}
    for n in dict.fromkeys(ids):
        items[str(n)] = [[spending[n].get(shift(m, -h)), pb.cumulative(prices[n], m, h)] for m, h in windows]
    return {
        "latest": latest,
        "windows": [[m, h] for m, h in windows],
        "bases": cfg["custom_bases"],
        "signs": {str(k): v for k, v in sign.items() if v != 1},
        "items": items,
    }
