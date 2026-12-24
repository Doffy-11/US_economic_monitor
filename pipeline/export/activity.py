"""Writes data/processed/activity/: the Real activity monitor's files for the site."""

from pathlib import Path

from pipeline.export.files import to_csv, write, write_json
from pipeline.export.labor import following
from pipeline.export.processed import HISTORY_MONTHS
from pipeline.export.revisions import append_log, read, revisions
from pipeline.measures import spending
from pipeline.measures.activity import MODELS, PRECISION, QUARTERLY, by_month
from pipeline.measures.labor import live
from pipeline.months import shift, span

KEYS = ("lv", "d1", "d3", "d6", "d12")
RELEASES = {
    "gdp": "gdp_real_gdp",
    "pce": "pce_total",
    "retail": "retail_real_retail_and_food_services_sales",
    "construction": "housing_housing_starts",
    "home_sales": "housing_new_single_family_home_sales",
    "durable": "m3_new_orders_durable_goods",
    "factory": "m3_new_orders_total_manufacturing",
    "ip": "ip_total",
    "hpi": "housing_purchase_only_house_price_index",
    "productivity": "productivity_nonfarm_business",
}
QUARTER_RELEASES = ("gdp", "productivity")
MOVES = ("real", "nominal", "homes", "pace")  # shown as percent changes
BASIS = {
    "real": "inflation-adjusted",
    "nominal": "not adjusted for inflation",
    "homes": "count",
    "percent": "rate",
    "nowcast": "inflation-adjusted",
    "pace": "inflation-adjusted, as published",
}
# The download: a column for each kind of figure, named with its unit as on the page. {column: (units, key,
# quarterly)}
COLUMNS = {
    "m/m, percent": (MOVES, "d1", None),
    "3m ann., percent": (MOVES, "d3", False),
    "6m ann., percent": (MOVES, "d6", None),
    "q/q ann., percent": (MOVES, "d3", True),
    "y/y, percent": (MOVES, "d12", None),
    "rate, percent": (("percent",), "lv", None),
    "change in 1 month, points": (("percent",), "d1", None),
    "change in 3 months, points": (("percent",), "d3", None),
    "change in 12 months, points": (("percent",), "d12", None),
    "estimate of real GDP growth, q/q ann., percent": (("nowcast",), "lv", None),
    "level, thousands of homes": (("homes",), "lv", None),
}


def series_rows(cfg: dict, bea: dict, bls: dict, outside: dict, bought: dict) -> list[list]:
    """The published numbers we use, for the file and the revision log: {table and code: values}."""
    first, out = cfg["first_month"], {}
    for r in live(cfg):
        if r.get("table"):
            out[f"{r['table']}:{r['series']}"] = by_month(bea[r["table"]]["data"][r["series"]])
    for c in cfg["components"]:
        for table in ("T10102", "T10103"):
            if not (c.get("signs") and table == "T10103"):
                code = bea[table]["lines"][c["line"]][0]
                out[f"{table}:{code}"] = by_month(bea[table]["data"][code])
    out["T20804:DPCERG"] = by_month(bea["T20804"]["data"]["DPCERG"])
    out |= {s: bls[s] for s in (cfg["bls"]["series"], *cfg["bls"]["prices"], *cfg["bls"]["productivity"])}
    out |= {f"U20403:{s['code']}": s["quantity"] for s in bought["series"].values()}
    for name in {d["id"] for d in cfg["production_breadth"]} | {
        r["from"][0] for r in live(cfg) if not r.get("table") and r["unit"] not in ("nowcast", "pace")
    }:  # US government files
        if found := outside["series"].get(name):
            out[name] = {m: v["value"] for m, v in found["months"].items()}
    return [[s, m, f"{v:.10g}"] for s in sorted(out) for m, v in out[s].items() if m >= first]


def source_of(r: dict, cfg: dict, sources: dict, outside: dict) -> str:
    """The credit of one indicator, as the download and the page show it."""
    number = {t["table"]: t["number"] for t in cfg["bea"]["tables"]}
    if r["unit"] == "nowcast":
        return sources["licences"][
            next(s["licence"] for s in sources["activity_external"] if s["id"] == r["from"][0])
        ]["attribution"].removeprefix("Source: ")
    if r["release"] == "retail":
        return (
            "Author’s calculations from U.S. Census Bureau, Advance Monthly Retail Trade Survey, and BLS "
            f"series {cfg['bls']['series']}"
        )
    if r["release"] == "productivity":
        return f"BLS series {r['from'][0]}"
    if not r.get("table"):
        text = sources["licences"][
            next(
                s["licence"]
                for s in sources["activity_external"]
                if s["id"] == outside["series"][r["from"][0]]["source"]
            )
        ]["attribution"].removeprefix("Source: ")
        return (
            (
                f"Author’s calculations from {text}, and BLS series {r['price']} "
                f"({cfg['bls']['prices'][r['price']]})"
            )
            if r.get("price")
            else text
        )
    if r.get("from"):
        return (
            f"Author’s calculations from BEA Table {number[r['table']]}, line {r['line']}, and Table "
            f"{number['T20804']}, line 1"
        )
    return f"BEA Table {number[r['table']]}, line {r['line']}"


def write_gdp(cfg: dict, gdp: dict, folder: Path, stamp: dict) -> None:
    """gdp.json and gdp.csv: every component by quarter, and the two splits of real GDP growth."""
    quarters = span(min(gdp["growth"]), max(gdp["growth"]), 3)
    cells = lambda values: [values.get(q) for q in quarters]
    rows = [
        {
            "line": c["line"],
            "depth": c["depth"],
            "name": c["name"],
            "long": c.get("long", c["name"]),
            "signs": c.get("signs", False),
            **{k: cells(gdp["rows"][c["line"]][k]) for k in ("q", "c", "y")},
        }
        for c in cfg["components"]
    ]
    write_json(
        folder / "gdp.json",
        {
            **stamp,
            "as_of": quarters[-1],
            "quarters": quarters,
            "units": (
                "q: change from the previous quarter at an annual rate, percent; c: contribution to it, "
                "percentage points, as BEA publishes it; y: change from a year earlier, percent; growth: "
                "real GDP, q/q ann., as BEA publishes it"
            ),
            "tables": {t["table"]: t["number"] for t in cfg["bea"]["tables"]},
            "rows": rows,
            "growth": cells(gdp["growth"]),
            "splits": {
                k: [
                    {
                        "name": p["name"],
                        "values": [None if (v := s.get(q)) is None else round(v, 8) for q in quarters],
                    }
                    for p, s in zip(parts, gdp["splits"][k], strict=True)
                ]
                for k, parts in cfg["splits"].items()
            },
        },
    )
    blank = lambda v: "" if v is None else v
    write(
        folder / "gdp.csv",
        to_csv(
            [
                "component",
                "level of detail",
                "quarter",
                "q/q ann., percent",
                "contribution to real GDP growth, percentage points",
                "y/y, percent",
                "source",
            ],
            [
                [
                    r["long"],
                    r["depth"],
                    quarter(q),
                    blank(r["q"][i]),
                    "" if r["line"] == 1 else blank(r["c"][i]),
                    blank(r["y"][i]),
                    "BEA Tables 1.1.2, 1.1.3 and 1.17.6",
                ]
                for r in rows
                for i, q in enumerate(quarters)
            ],
        ),
    )


def write_spending(cfg: dict, index: dict, page: dict, bought: dict, folder: Path, stamp: dict) -> None:
    """spending_moved.json: the last two years of What moved, a month a key, in the shape the page reads.
    spending_history.json: the growth of each category from the first month shown, for Build a chart.
    spending_moved.csv: the download."""
    points, last = page["moved"]["marker_points"], max(bought["total"])
    fields = ("now", "usual", "gap", "low", "high")
    names, items, months, rows = [], [], {}, []
    part = {c["name"]: index["groups"][key]["name"] for c, key, _ in bought["components"]}

    def cell(entry: dict) -> list:
        n = lambda v: None if v is None else round(v, PRECISION)
        return [
            *(n(entry.get(f)) for f in fields),
            entry["months"],
            int(bool(entry.get("marked"))),
            n(entry.get("real")),
            n(entry.get("price")),
        ]

    def place(entry: dict, kind: str) -> int:
        full = entry.get("full_name", entry["name"])
        if (kind, full) not in names:
            names.append((kind, full))
            items.append({"name": entry["name"], "full_name": full, "tag": entry["tag"], "kind": kind})
        return names.index((kind, full))

    for m in span(shift(last, 2 - HISTORY_MONTHS), last):
        s = spending.month_of(bought, index, points, m)
        months[m] = {
            "total": cell(s["total"]),
            "other": cell(s["other"]),
            "groups": [[place(g, "group"), *cell(g)] for g in s["groups"]],
            "components": [[place(c, "component"), *cell(c)] for c in s["components"]],
        }
        blank = lambda values: ["" if v is None else v for v in values]
        rows += [
            ["Real consumer spending", "", m, *blank(cell(s["total"]))],
            *([g["name"], "group", m, *blank(cell(g))] for g in s["groups"]),
            *([c["full_name"], part[c["full_name"]], m, *blank(cell(c))] for c in s["components"]),
            ["Gap to BEA's m/m", "", m, *blank(cell(s["other"]))],
        ]
    write_json(
        folder / "spending_moved.json",
        {
            **stamp,
            "as_of": last,
            **page["moved"],
            "units": (
                "contributions to the m/m of real consumer spending, percentage points; real and price: the "
                "row's own m/m in real spending and in prices, percent"
            ),
            "fields": ["item", *fields, "months", "marked", "real", "price"],
            "largest_gap": {
                "value": round(max(map(abs, bought["other"].values())), PRECISION),
                "from": min(bought["other"]),
            },
            "items": items,
            "months": months,
        },
    )
    write(
        folder / "spending_moved.csv",
        to_csv(
            [
                "category",
                "group",
                "month",
                "contribution to m/m, pp",
                "average of prior 12 months, pp",
                "difference, pp",
                "lowest of prior 12 months, pp",
                "highest of prior 12 months, pp",
                "months averaged",
                "marked",
                "real spending, m/m, percent",
                "prices, m/m, percent",
            ],
            rows,
        ),
    )
    shown = span(cfg["first_month"], last)
    write_json(
        folder / "spending_history.json",
        {
            **stamp,
            "months": shown,
            "table": next(t["number"] for t in cfg["bea"]["tables"] if t["table"] == "U20403"),
            "units": (
                "percent change of the quantity index over 1 month, 3 and 6 months at an annual rate, and "
                "12 months"
            ),
            "rows": [
                {
                    "id": code,
                    "series": bought["series"][code]["code"],
                    "line": bought["series"][code]["line"],
                    "name": c.get("short", c["name"]),
                    "full_name": c["name"],
                    "group": index["groups"][key]["name"],
                    **{
                        k: [bought["levels"][code][k].get(m) for m in shown]
                        for k in ("d1", "d3", "d6", "d12")
                    },
                }
                for c, key, _ in bought["components"]
                for code in [c["price"]]
            ],
        },
    )


def write_breadth(cfg: dict, outside: dict, licence: dict, folder: Path, stamp: dict) -> None:
    """production_breadth.json and .csv: the Board's diffusion indexes, as published."""
    found = {
        d["id"]: outside["series"][d["id"]] for d in cfg["production_breadth"] if d["id"] in outside["series"]
    }
    if not found:
        return
    values = {
        i: {m: v["value"] for m, v in s["months"].items() if m >= cfg["first_month"]}
        for i, s in found.items()
    }
    months = span(cfg["first_month"], max(max(v) for v in values.values()))
    state = outside["sources"][next(iter(found.values()))["source"]]
    write_json(
        folder / "production_breadth.json",
        {
            **stamp,
            "as_of": months[-1],
            "months": months,
            "units": (
                "percent of the series of industrial production that rose over the span, plus half of those "
                "with no change"
            ),
            "credit": licence["attribution"],
            "page": state["page"],
            "retrieved": state["retrieved"],
            "status": state["status"],
            "rows": [
                {**d, "values": [values[d["id"]].get(m) for m in months]}
                for d in cfg["production_breadth"]
                if d["id"] in values
            ],
        },
    )
    write(
        folder / "production_breadth.csv",
        to_csv(
            [
                "month",
                *(
                    f"over {d['span']} month{'s' if d['span'] > 1 else ''}, index"
                    for d in cfg["production_breadth"]
                    if d["id"] in values
                ),
                "source",
            ],
            [
                [
                    m,
                    *(
                        "" if (v := values[d["id"]].get(m)) is None else v
                        for d in cfg["production_breadth"]
                        if d["id"] in values
                    ),
                    licence["attribution"].removeprefix("Source: "),
                ]
                for m in months
            ],
        ),
    )


def quarter(month: str) -> str:
    """A quarter's name from its last month: "Q3 2026"."""
    return f"Q{int(month[5:]) // 3} {month[:4]}"


def estimates_of(model: str, now: dict) -> dict:
    """What the site shows of one model: its estimates of the quarters BEA has not published, and its last
    ones of the past."""
    return {
        "now": {q: sorted(p.items()) for q, p in now["now"].get(model, {}).items()},
        "last": {q: [v["day"], v["value"]] for q, v in now["last"].get(model, {}).items()},
    }


def export(
    cfg: dict,
    sources: dict,
    page: dict,
    bea: dict,
    bls: dict,
    inputs: list,
    measures: dict,
    gdp: dict,
    now: dict,
    outside: dict,
    calendar: dict,
    folder: Path,
    log: Path,
    at,
    index: dict,
    bought: dict,
) -> int:
    """Writes data/processed/activity/ and returns the number of rows added to the revision log."""
    stamp = {"generated": at.isoformat(timespec="seconds"), "inputs": inputs}
    specs = {s["id"]: s for s in sources["activity_external"]}
    levels_ = series_rows(cfg, bea, bls, outside, bought)
    count = append_log(log, revisions(read(folder / "series.csv"), levels_, at.date().isoformat()))
    write(folder / "series.csv", to_csv(["series", "month", "value"], levels_))
    write_gdp(cfg, gdp, folder, stamp)
    write_spending(cfg, index, page, bought, folder, stamp)
    write_breadth(cfg, outside, sources["licences"]["frb_g17"], folder, stamp)

    groups = {
        t["group"]: {
            "id": t["id"],
            "label": t["group"],
            "section": t["id"],
            "heads": t["heads"],
            "basis": t["basis"],
            "rows": [],
        }
        for t in cfg["table"]
    }
    months = span(cfg["first_month"], max(max(v) for r in measures.values() for v in r.values() if v))
    free = {i: sources["licences"][s["licence"]].get("download", True) for i, s in specs.items()}
    history, csv_rows = {}, []
    # a source shown but never offered as a file goes to display_only.json alone (config/sources.yaml,
    # `download: false`)
    held: dict = {"groups": {}, "history": {}, "nowcasts": {}}
    for r in live(cfg):
        if r["id"] not in measures:
            continue
        values = measures[r["id"]]
        shown = {**values, "lv": {}} if r["unit"] in ("real", "nominal") else values
        main = values["d3" if r["unit"] == "pace" else "lv"]
        as_of = max(main)
        found = outside["series"].get(r["from"][0]) if r.get("from") else None
        spec = (
            specs.get(r["from"][0] if r["unit"] == "nowcast" else found["source"])
            if r["unit"] in ("nowcast", "pace")
            else None
        )  # a Bank's own estimates
        row = {
            "id": r["id"],
            "name": r["name"],
            "long": r["long"],
            "short": r.get("short"),
            "explain": r["explain"],
            "unit": r["unit"],
            "family": r["release"],
            "frequency": "quarterly" if r["release"] in QUARTERLY else "monthly",
            "as_of": as_of,
            "first": min(main),
            "rate": {k: shown[k].get(as_of) for k in KEYS},
            "source": source_of(r, cfg, sources, outside),
            "gaps": dict(cfg["known_gaps"].get(r.get("survey"), {})),
            "depth": r.get("depth", 0),
        }
        if spec:
            state = outside["sources"][spec["id"]]
            path = now["now"].get(spec["id"], {}).get(as_of, {})
            row |= {
                "credit": sources["licences"][spec["licence"]]["attribution"],
                "publisher": spec["id"],
                "page": spec["page"],
                "retrieved": state["retrieved"],
                "status": state["status"],
                "day": max(path, default=None),
            }
        elif found and r["release"] != "retail":
            state = outside["sources"][found["source"]]
            row |= {
                "page": specs[found["source"]]["page"],
                "retrieved": state["retrieved"],
                "status": state["status"],
            }
            if found["months"].get(as_of, {}).get("preliminary"):
                row["advance"] = as_of  # from the advance report on durable goods
        cells = {k: [shown[k].get(x) for x in months] for k in KEYS if shown[k]}
        rows = groups[r["group"]]["rows"]
        if spec and not free[spec["id"]]:
            held["groups"].setdefault(groups[r["group"]]["id"], []).append(
                {"place": len(rows) + len(held["groups"].get(groups[r["group"]]["id"], [])), **row}
            )
            held["history"][r["id"]] = {m: v for m, v in values["lv"].items()}
            continue
        rows.append(row)
        history[r["id"]] = cells
        quarterly = r["release"] in QUARTERLY
        keys = [
            k if r["unit"] in units and only in (None, quarterly) else None
            for units, k, only in COLUMNS.values()
        ]
        csv_rows += [
            [
                r["long"],
                x,
                *("" if k is None or (v := shown[k].get(x)) is None else v for k in keys),
                BASIS[r["unit"]],
                "advance" if row.get("advance") == x else "",
            ]
            for x in months
            if any(x in shown[k] for k in KEYS)
        ]
    long_run = outside["series"].get("fomc_gdp_long", {}).get("months", {})
    write_json(
        folder / "compare.json",
        {
            **stamp,
            "as_of": max(measures[RELEASES["pce"]]["d1"]),
            "sections": {g["id"]: g["label"] for g in groups.values()},
            "groups": list(groups.values()),
            "key_rows": {t["id"]: [k for k in t["key"] if k in measures] for t in cfg["table"]},
            "publishers": {s["id"]: s["publisher"] for s in specs.values()},
            "units": (
                "nominal: as real, not adjusted for inflation; homes: thousands of homes, and percent "
                "change over 1 and 12 months; pace: growth at an annual rate as published; real: percent "
                "change, inflation-adjusted, over 1 month, over 3 and 6 months (3 for a quarter) at an "
                "annual rate, and over 12 months; percent: level, and difference over 1, 3 and 12 months; "
                "nowcast: estimated growth of real GDP, q/q ann., percent"
            ),
            "longer_run_gdp": {
                "month": max(long_run),
                "value": long_run[max(long_run)]["value"],
                "credit": sources["licences"]["federal_reserve_board"]["attribution"],
            }
            if long_run
            else None,
        },
    )
    write_json(folder / "history.json", {**stamp, "months": months, "rows": history})
    write(folder / "measures.csv", to_csv(["measure", "month", *COLUMNS, "basis", "status"], csv_rows))

    shown_models = {m: estimates_of(m, now) for m in MODELS if m in now["now"]}
    held["nowcasts"] = {m: v for m, v in shown_models.items() if not free[m]}
    first = {q: [v["day"], v["value"]] for q, v in now["first"].items()}
    write_json(
        folder / "nowcasts.json",
        {
            **stamp,
            "quarter": now["quarter"],
            "units": "growth of real GDP, q/q ann., percent; [day, value]",
            "first": first,
            "gaps": {m: cfg["known_gaps"].get(m, {}) for m in MODELS if free[m]},
            "models": {m: v for m, v in shown_models.items() if free[m]},
        },
    )
    lines = [
        [
            quarter(q),
            specs[m]["publisher"],
            v["day"],
            v["value"],
            first[q][0],
            first[q][1],
            round(v["value"] - first[q][1], 8),
        ]
        for m in MODELS
        if free[m]
        for q, v in now["last"].get(m, {}).items()
    ]
    lines += [
        [quarter(q), specs[m]["publisher"], d, v, "", "", ""]
        for m in MODELS
        if free[m]
        for q, p in now["now"].get(m, {}).items()
        for d, v in sorted(p.items())
    ]
    write(
        folder / "nowcasts.csv",
        to_csv(
            [
                "quarter",
                "publisher",
                "day of the estimate",
                "estimate, q/q ann., percent",
                "day of BEA's first estimate",
                "BEA's first estimate, percent",
                "difference, percentage points",
            ],
            lines,
        ),
    )

    kept = lambda wanted: {
        "sources": {k: v for k, v in outside["sources"].items() if free[k] is wanted},
        "series": {k: v for k, v in sorted(outside["series"].items()) if free[v["source"]] is wanted},
    }
    write_json(folder / "external.json", {**stamp, **kept(True)})
    write_json(
        folder / "display_only.json",
        {
            "notice": (
                "Shown in the site's charts and tables with credit to the publisher. Not offered as a "
                "download, not under this site's CC BY license, and kept here only because the site is "
                "built from this folder. Get the data from the publisher."
            ),
            **stamp,
            **kept(False),
            **held,
        },
    )
    as_of = {name: max(measures[row]["lv"]) for name, row in RELEASES.items() if row in measures}
    released = {
        n: next((r["date"].isoformat() for r in calendar[n] if r["reference"] == m), None)
        for n, m in as_of.items()
    }
    write_json(
        folder / "release.json",
        {
            **stamp,
            "as_of": as_of,
            "released": {**released, "latest": released["pce"]},
            "author": page["author"],
            "next": {
                n: following(calendar[n], m, at.date(), 3 if n in QUARTER_RELEASES else 1)
                for n, m in as_of.items()
            },
            "unpublished": cfg["known_gaps"],
        },
        indent=2,
    )
    return count
