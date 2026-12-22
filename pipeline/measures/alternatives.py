"""Alternative measures of PCE inflation (docs/METHODS.md, "Alternative measures").

Each measure is a BEA line, a line with others taken out by spending share, or our median and
trimmed mean. For each: m/m, 3m ann., 6m ann. and y/y every month, and its 2016 to 2019 normal.
Also the data the page needs to let a reader leave out any category ("Make your own"), with the
same arithmetic, which the page's tests compare with the rows computed here.
"""

from pipeline.measures import pce_breakdown as pb
from pipeline.measures import trimmed as tm
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData

HORIZONS, KEYS = pb.HORIZONS, pb.KEYS


def _line(data: RawData, table: str, line: int) -> dict:
    code, _ = data.bea_lines[table][line]
    return data.bea[table][code]


def leave_out_change(prices: dict, spending: dict, base: int, out: list, month: str, horizon: int) -> float | None:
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


def _summary(rates: dict, years: list, latest: str) -> dict:
    normal = pb.normal_of(rates[12], years)
    normals = {h: None if normal is None else (((1 + normal / 100) ** (1 / 12) - 1) * 100 if h == 1 else normal) for h in HORIZONS}
    return {"normal": normal, "normals": {KEYS[h]: normals[h] for h in HORIZONS},
            "latest": {KEYS[h]: rates[h].get(latest) for h in HORIZONS},
            "history": {KEYS[h]: {m: v for m, v in rates[h].items() if v is not None} for h in HORIZONS}}


def compute(data: RawData, categories: dict, middle: dict) -> dict:
    """{as_of, groups: [{id, label, rows: [{id, name, explain, normal, normals, latest, history}]}]}"""
    cfg, tree = categories["pce_alternatives"], categories["pce_breakdown"]
    lines = {r.get("line") for g in cfg["groups"] for r in g["rows"]} | {r.get("base") for g in cfg["groups"] for r in g["rows"]}
    lines |= {n for g in cfg["groups"] for r in g["rows"] for n in r.get("out", [])}
    lines.discard(None)
    prices = {n: _line(data, tree["prices"], n) for n in lines}
    spending = {n: _line(data, tree["spending"], n) for n in lines}
    months = sorted(m for m, v in prices[1].items() if v is not None)
    latest, years = months[-1], tree["normal_years"]
    out = {"as_of": latest, "groups": []}
    for group in cfg["groups"]:
        rows = []
        for row in group["rows"]:
            if "line" in row:
                rates = {h: {m: pb.as_rate(pb.cumulative(prices[row["line"]], m, h), h) for m in months} for h in HORIZONS}
            elif "base" in row:
                rates = {h: {m: pb.as_rate(leave_out_change(prices, spending, row["base"], row["out"], m, h), h) for m in months} for h in HORIZONS}
            else:
                monthly = middle[row["trimmed"]]
                every = tm.horizons(monthly)
                # m/m is the monthly value itself; 3 and 6 months annualized; 12 is y/y
                rates = {1: {m: v for m, v in monthly.items()}, **{h: {m: r[h] for m, r in every.items()} for h in (3, 6, 12)}}
            rows.append({k: row[k] for k in ("id", "name", "explain")} | {"source": _source(row)} | _summary(rates, years, latest))
        out["groups"].append({"id": group["id"], "label": group["label"], "rows": rows})
    return out


def _source(row: dict) -> str:
    if "line" in row:
        return f"BEA Table 2.4.4U, line {row['line']}"
    if "base" in row:
        return f"Our calculation: Table 2.4.4U line {row['base']} without line{'s' if len(row['out']) > 1 else ''} {' and '.join(map(str, row['out']))}, by spending share"
    return "Our calculation from BEA's PCE components (docs/METHODS.md)"


def custom_inputs(data: RawData, categories: dict, latest: str) -> dict:
    """What the page needs to leave out any category: for every row of the PCE tree and the four
    published starting points, spending at the start of each window and the change over it, at
    the latest month (3, 6 and 12 months) and at every month of the normal years (12 months)."""
    cfg, tree = categories["pce_alternatives"], categories["pce_breakdown"]
    ids = [r["id"] for r in pb.nodes(tree) if r["id"] != "xh"] + [n for n in cfg["custom_bases"].values()]
    prices = {n: _line(data, tree["prices"], n) for n in set(ids)}
    spending = {n: _line(data, tree["spending"], n) for n in set(ids)}
    first, last = tree["normal_years"]
    normal_months = [f"{y}-{m:02d}" for y in range(first, last + 1) for m in range(1, 13)]
    windows = [(latest, h) for h in (3, 6, 12)] + [(m, 12) for m in normal_months]
    sign = {r["id"]: r["sign"] for r in pb.nodes(tree)}
    items = {}
    for n in dict.fromkeys(ids):
        items[str(n)] = [[spending[n].get(shift(m, -h)), pb.cumulative(prices[n], m, h)] for m, h in windows]
    return {"latest": latest, "windows": [[m, h] for m, h in windows], "normal_months": normal_months,
            "bases": cfg["custom_bases"], "signs": {str(k): v for k, v in sign.items() if v != 1}, "items": items}
