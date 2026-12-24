"""PCE breakdown: every PCE subcomponent, nested, with rates and contributions.

Arithmetic on BEA Tables 2.4.4U (price indexes) and 2.4.5U (spending), as in docs/METHODS.md,
"PCE breakdown". The tree is in config/categories.yaml (pce_breakdown). For each row:

- rates: m/m, 3m ann., 6m ann. and y/y of its own price index;
- share: its spending as a share of total PCE, signed ("Less:" lines enter negatively), in the
  latest month and at the start of each window (the one a contribution uses);
- contribution: share at the start of the window x rate, in percentage points;
- change: this month's contribution minus last month's, at the same rate.

Core services excluding housing has no BEA index: its change over a window is core services'
change with housing taken out by spending share at the start of the window. Sums of children
do not equal BEA's aggregates exactly, because BEA chains its indexes (Fisher), and we add
fixed shares.
"""

from pipeline.measures.rates import ANNUALIZED
from pipeline.months import shift
from pipeline.validate.raw import RawData

HORIZONS = (1, 3, 6, 12)
KEYS = {1: "mm", 3: "3m", 6: "6m", 12: "yy"}
RECENT = 13  # months kept for the "by month" view


def nodes(cfg: dict) -> list[dict]:
    """Rows in BEA order: {id, parent, depth, sign}, starting from line 1."""
    children, out = cfg["children"], []

    def walk(node, parent, depth):
        name = cfg["names"].get(node, "") if node in cfg["names"] else ""
        sign = -1 if str(name).startswith("Less:") else 1
        out.append({"id": node, "parent": parent, "depth": depth, "sign": sign})
        for child in children.get(node, []):
            walk(child, node, depth + 1)

    walk(1, None, 0)
    return out


def _series(data: RawData, table: str, line: int) -> dict:
    code, _ = data.bea_lines[table][line]
    return data.bea[table][code]


def levels(data: RawData, cfg: dict) -> tuple[dict, dict]:
    """({row: {month: price index}}, {row: {month: spending}}); the derived row has no index."""
    prices, spending = {}, {}
    derived = cfg["derived"]["xh"]
    for row in nodes(cfg):
        node = row["id"]
        if node == "xh":
            whole = _series(data, cfg["spending"], derived["from"])
            parts = [_series(data, cfg["spending"], n) for n in derived["remove"]]
            spending[node] = {
                m: v - sum(p[m] for p in parts)
                for m, v in whole.items()
                if v is not None and all(p.get(m) is not None for p in parts)
            }
            continue
        prices[node] = _series(data, cfg["prices"], node)
        spending[node] = _series(data, cfg["spending"], node)
    for n in [derived["from"], *derived["remove"]]:
        prices[n] = _series(data, cfg["prices"], n)
        spending[n] = _series(data, cfg["spending"], n)
    return prices, spending


def cumulative(index: dict, month: str, horizon: int) -> float | None:
    """Change over the window, as a fraction, not annualized."""
    now, then = index.get(month), index.get(shift(month, -horizon))
    return None if now is None or then is None else now / then - 1


def as_rate(change: float | None, horizon: int) -> float | None:
    """m/m and y/y as plain percent changes; 3 and 6 months annualized."""
    if change is None:
        return None
    return ((1 + change) ** (12 / horizon) - 1) * 100 if horizon in ANNUALIZED else change * 100


def leave_out(whole: float, parts: list[tuple[float, float]]) -> float:
    """Change of `whole` without the parts, by spending share: parts are (share of whole, change)."""
    taken = sum(s for s, _ in parts)
    return (whole - sum(s * c for s, c in parts)) / (1 - taken)


def change(prices: dict, spending: dict, cfg: dict, node, month: str, horizon: int) -> float | None:
    """Cumulative change of a row over the window ending in `month`."""
    if node != "xh":
        return cumulative(prices[node], month, horizon)
    derived = cfg["derived"]["xh"]
    start = shift(month, -horizon)
    whole = cumulative(prices[derived["from"]], month, horizon)
    base = spending[derived["from"]].get(start)
    parts = []
    for n in derived["remove"]:
        c, s = cumulative(prices[n], month, horizon), spending[n].get(start)
        if c is None or s is None or not base:
            return None
        parts.append((s / base, c))
    return None if whole is None else leave_out(whole, parts)


def times(rates: dict, share: dict, month: str, horizon: int) -> float | None:
    """A contribution: the rate over the window times the share of spending at the window's start."""
    r, start = rates[horizon].get(month), share.get(shift(month, -horizon))
    return None if r is None or start is None else start / 100 * r


def row_of(row: dict, own: dict, shown: dict, share: dict, months: list[str]) -> dict:
    """One row of the table: its share of spending, its rates and its contributions, now and over time. `own`
    are our rates, which the contributions use; `shown` the rates displayed."""
    latest = months[-1]
    entry = {
        **row,
        "share": share.get(latest),
        "share_history": share,
        "share_start": {},
        "latest": {},
        "contribution": {},
        "change": {},
        "recent": {},
        "history": {},
    }
    for h, key in KEYS.items():
        entry["latest"][key] = shown[h].get(latest)
        # the share the contribution uses: at the start of the window
        entry["share_start"][key] = share.get(shift(latest, -h))
        # this month's contribution, and what it is less last month's, at the same rate
        now, before = times(own, share, latest, h), times(own, share, shift(latest, -1), h)
        entry["contribution"][key] = now
        entry["change"][key] = None if now is None or before is None else now - before
        entry["history"][key] = {m: shown[h][m] for m in months if shown[h].get(m) is not None}
        entry["recent"][key] = [[m, shown[h].get(m)] for m in months[-RECENT:]]
    if shown is not own:
        # the page rebuilds past months' contributions from rates; this row's uses ours
        entry["contribution_rate"] = {
            key: {m: own[h][m] for m in months if own[h].get(m) is not None} for h, key in KEYS.items()
        }
    last_year = int(latest[:4]) - 1
    entry["share_year"] = {last_year: _average_share(share, last_year)}
    return entry


def compute(data: RawData, categories: dict) -> dict:
    """Every category of consumer spending in BEA's detailed tables: its share, rates and contributions to PCE
    inflation."""
    cfg = categories["pce_breakdown"]
    prices, spending = levels(data, cfg)
    total = spending[1]
    months = sorted(m for m, v in prices[1].items() if v is not None)
    out = {"as_of": months[-1], "rows": []}
    for row in nodes(cfg):
        node, sign, level = row["id"], row["sign"], spending[row["id"]]
        share = {
            m: sign * level[m] / total[m] * 100 for m in months if level.get(m) is not None and total.get(m)
        }
        own = shown = {
            h: {m: as_rate(change(prices, spending, cfg, node, m, h), h) for m in months} for h in HORIZONS
        }
        # the rate shown: BEA's published index where the row has one (core services excluding
        # housing); the contribution keeps our own rate, consistent with the rows that add up
        published = cfg["derived"].get(node, {}).get("published")
        if index := data.bea.get(published["table"], {}).get(published["series"]) if published else None:
            shown = {h: {m: as_rate(cumulative(index, m, h), h) for m in months} for h in HORIZONS}
        out["rows"].append(row_of(row, own, shown, share, months))
    return out


def reference(goal: float) -> dict:
    """The 2% reference line at each rate: 2% a year, and for m/m the monthly pace that
    compounds to it (about 0.17%)."""
    return {KEYS[h]: ((1 + goal / 100) ** (1 / 12) - 1) * 100 if h == 1 else goal for h in HORIZONS}


def _average_share(share: dict, year: int) -> float | None:
    values = [share.get(f"{year}-{m:02d}") for m in range(1, 13)]
    return None if None in values else sum(values) / 12


def check(data: RawData, categories: dict, result: dict | None = None) -> dict:
    """Names match the API, and every row's children add up to it in spending, every month."""
    cfg = categories["pce_breakdown"]
    problems = []
    for table in (cfg["prices"], cfg["spending"]):
        lines = data.bea_lines.get(table, {})
        for line, name in cfg["names"].items():
            if table == cfg["prices"] and line in cfg["replaced"]:
                continue  # no published price, by design
            found = lines.get(line)
            if found is None or found[1] != name:
                problems.append(
                    f"{table} line {line}: expected {name!r}, found {found[1] if found else 'nothing'!r}"
                )
    if problems:
        return {"check": "pce_breakdown", "status": "fail", "problems": problems[:10]}
    _, spending = levels(data, cfg)
    sign = {r["id"]: r["sign"] for r in nodes(cfg)}
    worst, compared = 0.0, 0
    for parent, kids in cfg["children"].items():
        tolerance = max(2.0, 0.6 * len(kids))  # millions of dollars: each line is rounded
        for month, value in spending[parent].items():
            parts = [spending[k].get(month) for k in kids]
            if value is None or None in parts:
                continue
            added = sum(sign[k] * p for k, p in zip(kids, parts))
            gap = abs(value - added)
            worst, compared = max(worst, gap), compared + 1
            if gap > tolerance:
                problems.append(f"{parent} {month}: children add to {added:.0f}, not {value:.0f}")
    status = "fail" if problems or not compared else "pass"
    return {
        "check": "pce_breakdown",
        "status": status,
        "problems": problems[:10],
        "compared": compared,
        "largest_gap_millions": round(worst, 1),
        "rows": len(sign),
    }
