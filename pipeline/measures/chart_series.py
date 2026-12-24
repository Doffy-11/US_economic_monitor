"""Build a chart: the price index behind each series, and its quarterly rates.

The monthly rates of every series are already exported (Compare inflation measures and the PCE breakdown).
This adds what only Build a chart needs (docs/METHODS.md, "Build a chart"):

- level: the published price index, as published, for "index = 100 at a chosen month". Only series
  with a published index have one; medians, trimmed means, measures that leave lines out and
  Bank series do not.
- quarterly average of that index, q/q ann. and y/y of the quarterly averages (measures/rates.py).

PCE categories that are also a measure (core PCE, housing...) are listed once, under the measure;
`alias` gives the measure of each such row of the PCE breakdown.
"""

from pipeline.measures import cpi_breakdown as cb
from pipeline.measures import pce_breakdown as pb
from pipeline.measures.rates import quarterly, quarters
from pipeline.validate.raw import RawData


def _bea(data: RawData, table: str, line: int) -> dict:
    return data.bea[table][data.bea_lines[table][line][0]]


def _bls(data: RawData, series: str) -> dict:
    return {m: r["value"] for m, r in data.bls[series].items()}


def quarterly_index(published: dict) -> dict:
    """A price index BEA publishes by quarter: its level, on the last month of the quarter, q/q ann. and
    y/y."""
    levels = {q: v for q, v in published.items() if v is not None}
    order = sorted(levels)

    def growth(i, back, power):
        return ((levels[order[i]] / levels[order[i - back]]) ** power - 1) * 100 if i >= back else None

    return {
        "level": {f"{q[:4]}-{int(q[5]) * 3:02d}": levels[q] for q in order},
        "quarter_level": levels,
        "qq": {q: growth(i, 1, 4) for i, q in enumerate(order)},
        "yy": {q: growth(i, 4, 1) for i, q in enumerate(order)},
    }


def compute(data: RawData, categories: dict) -> dict:
    """{"alias": {row: measure id}, "rows": {id: {"level", "quarter_level", "qq", "yy"}}}.
    Months and quarters are keys; a category's id is "pce-" or "cpi-"
    and its row."""
    tree, cfg = categories["pce_breakdown"], categories["pce_alternatives"]
    published = tree["derived"]["xh"]["published"]
    alias, rows = {}, {}

    def add(key, short, year):
        q = quarters(short, year)
        rows[key] = {
            "level": {m: v for m, v in short.items() if v is not None},
            "quarter_level": quarterly(short),
            "qq": {k: r["qq"] for k, r in q.items()},
            "yy": {k: r["yy"] for k, r in q.items()},
        }

    for row in (r for g in cfg["groups"] for r in g["rows"]):
        if "line" in row:
            alias[str(row["line"])] = row["id"]
            add(row["id"], *[_bea(data, tree["prices"], row["line"])] * 2)
        elif row.get("split") == "pce_services_ex_shelter":
            alias["xh"] = row["id"]
            add(row["id"], *[data.bea[published["table"]][published["series"]]] * 2)
        elif "bls" in row:
            ids = row["bls"]
            year = _bls(data, ids["nsa"])
            add(row["id"], _bls(data, ids["sa"]) if ids.get("sa") else year, year)
        elif "bea_q" in row:
            rows[row["id"]] = quarterly_index(_bea(data, row["bea_q"]["table"], row["bea_q"]["line"]))
    prices, _ = pb.levels(data, tree)
    for node in pb.nodes(tree):
        if str(node["id"]) not in alias:
            add(f"pce-{node['id']}", *[prices[node["id"]]] * 2)
    # CPI items: adjusted index where BLS publishes one, unadjusted for y/y, as in the CPI breakdown
    codes = {r["id"] for r in cb.nodes(categories["cpi_breakdown"])}
    for row in (r for g in cfg["groups"] for r in g["rows"] if "bls" in r):
        if (code := row["bls"]["nsa"][8:]) in codes and row["bls"]["nsa"].startswith("CUUR0000"):
            alias[code] = row["id"]
    for code in sorted(codes - set(alias)):
        year = _bls(data, f"CUUR0000{code}")
        add(f"cpi-{code}", _bls(data, f"CUSR0000{code}") if f"CUSR0000{code}" in data.bls else year, year)
    # only rows of the breakdown are aliases the page can meet
    known = {str(n["id"]) for n in pb.nodes(tree)} | codes
    return {"alias": {k: v for k, v in alias.items() if k in known}, "rows": rows}
