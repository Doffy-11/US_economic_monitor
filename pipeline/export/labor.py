"""Writes data/processed/labor/: the Labor market monitor's files for the site."""

from pathlib import Path

from pipeline.export.files import to_csv, write, write_json
from pipeline.export.revisions import append_log, read, revisions
from pipeline.measures import industries
from pipeline.measures.labor import PERCENT, PRECISION, QUARTERLY, levels, live, series_of
from pipeline.months import shift
from pipeline.validate.labor import decimals

RELEASES = {
    "jobs": "jobs_total_nonfarm",
    "jolts": "jolts_openings_rate_total_nonfarm",
    "productivity": "hours_hours_worked_nonfarm_business",
    "eci": "eci_wages_and_salaries_private_industry",
    "weekly": "uwe_median_nominal",
    "real_earnings": "real_hourly_all_private_employees",
}
KEYS = ("lv", "d1", "d3", "d6", "d12")
# The download: a column for each kind of figure, named with its unit as on the page. {column: (units, key,
# quarterly)}
COLUMNS = {
    "level, thousands": (("jobs",), "lv", None),
    "change in 1 month, thousands": (("jobs", "change"), "d1", None),
    "average per month over 3 months, thousands": (("jobs",), "d3", None),
    "average per month over 12 months, thousands": (("jobs",), "d12", None),
    "rate, percent": (("percent", "growth"), "lv", None),
    "ratio, or Sahm rule in percentage points": (("ratio", "pp"), "lv", None),
    "change in 1 month, points": (("percent", "growth", "ratio", "pp"), "d1", None),
    "change in 3 months, points": (("percent", "growth", "ratio", "pp"), "d3", None),
    "change in 12 months, points": (("percent", "growth", "ratio", "pp"), "d12", None),
    "m/m, percent": (PERCENT, "d1", None),
    "3m ann., percent": (PERCENT, "d3", False),
    "6m ann., percent": (PERCENT, "d6", None),
    "q/q ann., percent": (PERCENT, "d3", True),
    "y/y, percent": (PERCENT, "d12", None),
}
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def series_rows(cfg: dict, bls: dict, ind: dict) -> list[list]:
    """The published levels we use, for the file and the revision log."""
    ids = sorted({s for r in live(cfg) for s in series_of(r) if s in bls} | set(industries.series_ids(ind)))
    return [
        [s, m, f"{v:g}" if abs(v) < 1e5 else f"{v:.10g}"]
        for s in ids
        for m, v in levels(bls, s).items()
        if m >= cfg["first_month"]
    ]


def gaps_of(r: dict, cfg: dict) -> dict[str, str]:
    """The months without a value because of a survey that did not take place, with the reason."""
    known = cfg["known_gaps"].get(r.get("survey"), {})
    if r["id"].startswith("own_sahm"):  # an average of three months needs each of them
        return {
            shift(m, i): why
            if i == 0
            else f"requires data for {MONTHS[int(m[5:7]) - 1]} {m[:4]}, which are {why}"
            for m, why in known.items()
            for i in range(3)
        }
    return dict(known)


def source_of(r: dict, licence: dict) -> str:
    """The credit of one indicator, as the download and the page show it."""
    if r.get("series"):
        if r.get("series_yy"):
            return (
                f"BLS series {r['series']}, seasonally adjusted (q/q ann.) and {r['series_yy']}, not "
                "adjusted (y/y)"
            )
        return f"BLS series {r['series']}"
    if r.get("series_yy"):
        return f"BLS series {r['series_yy']}, not seasonally adjusted"
    if r["from"][0][:3] in ("LNS", "JTS"):
        return f"Author’s calculations from BLS series {', '.join(r['from'])}"
    return licence["attribution"].removeprefix("Source: ")


def write_industries(cfg: dict, ind: dict, bls: dict, found: dict, folder: Path, stamp: dict) -> None:
    """industries.json: the list, its nesting and the diffusion indexes. industries_history.json: every number
    by month. industries_moved.json: each month's changes against the prior 12, in the shape What moved
    reads."""
    rows, last = found["rows"], max(found["rows"][industries.TOTAL]["lv"])
    months, m = [], cfg["first_month"]
    while m <= last:
        months.append(m)
        m = shift(m, 1)
    known = {
        r.get("series"): r["id"] for r in live(cfg) if r["unit"] == "jobs"
    }  # an industry that is also in the Compare table
    above = industries.tree(ind)
    whole = {
        r["code"]: decimals(levels(bls, industries.series(r["code"]))) if not r.get("rest") else 1
        for r in ind["industries"]
    }
    entry = lambda key: {
        "first": min(rows[key]["lv"]),
        "rate": {k: rows[key][k].get(last) for k in ("d1", "d3", "d12", "yy")},
        "lv": rows[key]["lv"][last],
        "share": rows[key]["share"][last],
        "cy": rows[key]["cy"].get(last),
    }
    lean = lambda months_: {"first": min(months_), "last": max(months_)}
    write_json(
        folder / "industries.json",
        {
            **stamp,
            "as_of": last,
            "units": (
                "lv: thousands of jobs; share: percent of total nonfarm; d1: change over 1 month, d3 and "
                "d12: average change per month over 3 and 12 months, thousands; yy: percent; cy: "
                "contribution to the y/y of total nonfarm, percentage points"
            ),
            "rows": [
                {
                    "id": r["code"],
                    "parent": above[r["code"]],
                    "name": r["name"],
                    "official": r.get("official"),
                    "item": r.get("item", False),
                    "rest": r.get("rest", False),
                    "series": None if r.get("rest") else industries.series(r["code"]),
                    "alias": known.get(industries.series(r["code"])),
                    "digits": whole[r["code"]],
                    **entry(r["code"]),
                }
                for r in ind["industries"]
            ],
            "derived": [
                {
                    "id": d["id"],
                    "name": d["name"],
                    "explain": d["explain"],
                    "of": d["of"],
                    "less": d["less"],
                    "digits": 1,
                    **entry(d["id"]),
                }
                for d in ind["derived"]
            ],
            "diffusion": [
                {
                    **{k: d[k] for k in ("id", "scope", "span", "series", "name")},
                    "adjusted": d["series"].startswith("CES"),
                    **lean(found["diffusion"][d["id"]]),
                }
                for d in ind["diffusion"]
            ],
        },
    )
    cells = lambda values: [values.get(x) for x in months]
    write_json(
        folder / "industries_history.json",
        {
            **stamp,
            "months": months,
            "rows": {key: {k: cells(r[k]) for k in industries.KEYS} for key, r in rows.items()},
            "diffusion": {key: cells(v) for key, v in found["diffusion"].items()},
        },
    )
    names = {r["code"]: r["name"] for r in ind["industries"]}
    tag = {}
    for code in names:
        tag[code] = ind["main"].get(code) or tag.get(above[code])
    codes = [*ind["main"], *industries.items(ind)]
    cell = lambda s: (
        [None if s.get(f) is None else round(s[f], PRECISION) for f in ("now", "usual", "gap", "low", "high")]
        + [s["months"], int(s.get("marked", False))]
    )
    write_json(
        folder / "industries_moved.json",
        {
            **stamp,
            "as_of": last,
            "marker_jobs": ind["marker_jobs"],
            "few_months": ind["few_months"],
            "units": "thousands of jobs",
            "fields": ["item", "now", "usual", "gap", "low", "high", "months", "marked"],
            "items": [
                {
                    "id": c,
                    "name": names[c],
                    "full_name": names[c],
                    "tag": tag[c],
                    "kind": "group" if c in ind["main"] else "component",
                }
                for c in codes
            ],
            "months": {
                m: {
                    "total": cell(s["total"]),
                    "other": cell(s["other"]),
                    "groups": [[codes.index(c), *cell(s["rows"][c])] for c in ind["main"]],
                    "components": [[codes.index(c), *cell(s["rows"][c])] for c in industries.items(ind)],
                }
                for m, s in found["moved"].items()
            },
        },
    )


def export(
    cfg: dict,
    sources: dict,
    page: dict,
    bls: dict,
    inputs: list,
    measures: dict,
    outside: dict,
    calendar: dict,
    folder: Path,
    log: Path,
    now,
    ind: dict,
    jobs: dict,
) -> int:
    """Writes data/processed/labor/ and returns the number of rows added to the revision log."""
    stamp = {"generated": now.isoformat(timespec="seconds"), "inputs": inputs}
    levels_ = series_rows(cfg, bls, ind)
    count = append_log(log, revisions(read(folder / "series.csv"), levels_, now.date().isoformat()))
    write(folder / "series.csv", to_csv(["series", "month", "value"], levels_))
    write_industries(cfg, ind, bls, jobs, folder, stamp)

    by_group = {t["group"]: t for t in cfg["table"]}
    groups = {
        t["group"]: {"id": t["id"], "label": t["group"], "section": t["id"], "heads": t["heads"], "rows": []}
        for t in cfg["table"]
    }
    months, m = [], cfg["first_month"]
    last = max(max(v) for r in measures.values() for v in r.values() if v)
    while m <= last:
        months.append(m)
        m = shift(m, 1)
    history, csv_rows = {}, []
    specs = {s["id"]: s for s in sources["labor_external"]}
    for r in live(cfg):
        if r["id"] not in measures:
            continue
        values = measures[r["id"]]
        full = values["lv"]
        if r["unit"] in PERCENT:  # percent changes only
            values = {**values, "lv": {}}
        dated = values["d1"] if r["unit"] == "change" else full
        as_of = max(dated)
        origin = r.get("from", [None])[0]  # an outside series, or the BLS series our calculation starts from
        spec = specs.get(outside["series"].get(origin, {}).get("source"))
        licence = sources["licences"][spec["licence"] if spec else "bls"]
        row = {
            "id": r["id"],
            "name": r["name"],
            "long": r["long"],
            "short": r.get("short"),
            "explain": r["explain"],
            "unit": r["unit"],
            "family": r["release"],
            "frequency": "quarterly" if r["release"] in QUARTERLY else "monthly",
            "survey": r.get("survey"),
            "as_of": as_of,
            "first": min(dated),
            "rate": {k: values[k].get(as_of) for k in KEYS},
            "source": source_of(r, licence),
            "gaps": gaps_of(r, cfg),
            "depth": r.get("depth", 0),
        }
        if r.get("series_yy") and not r.get("series"):
            row["unadjusted"] = True
        if spec:
            state = outside["sources"][spec["id"]]
            row |= {
                "credit": licence["attribution"],
                "publisher": spec["id"],
                "page": spec["page"],
                "retrieved": state["retrieved"],
                "status": state["status"],
            }
        groups[r["group"]]["rows"].append(row)
        history[r["id"]] = {
            k: [values[k].get(x) for x in months] for k in KEYS if values[k]
        }  # only the figures it has
        quarterly = r["release"] in QUARTERLY
        keys = [
            k if r["unit"] in units and only in (None, quarterly) else None
            for units, k, only in COLUMNS.values()
        ]
        csv_rows += [
            [r["long"], x, *("" if k is None or (v := values[k].get(x)) is None else v for k in keys)]
            for x in months
            if any(x in values[k] for k in KEYS)
        ]
    # the order of the groups' rows is that of the configuration; an indicator still planned is not here
    groups = {k: g for k, g in groups.items() if g["rows"]}
    long_run = outside["series"].get("fomc_unemployment_long", {}).get("months", {})
    write_json(
        folder / "compare.json",
        {
            **stamp,
            "as_of": measures[RELEASES["jobs"]]["d1"] and max(measures[RELEASES["jobs"]]["d1"]),
            "sections": {g["id"]: g["label"] for g in groups.values()},
            "groups": list(groups.values()),
            "key_rows": {
                t["id"]: [k for k in t["key"] if k in measures] for g, t in by_group.items() if g in groups
            },
            "publishers": {s["id"]: s["publisher"] for s in sources["labor_external"]},
            "units": (
                "jobs: thousands, change over 1 month and average monthly change over 3 and 12; percent, "
                "growth, pp and ratio: level, and difference over 1, 3 and 12 months; index and wage: "
                "percent change over 1 month, over 3 and 6 months at an annual rate, and over 12 months"
            ),
            "longer_run_unemployment": {
                "month": max(long_run),
                "value": long_run[max(long_run)]["value"],
                "credit": sources["licences"]["federal_reserve_board"]["attribution"],
            }
            if long_run
            else None,
        },
    )
    write_json(folder / "history.json", {**stamp, "months": months, "rows": history})
    write(folder / "measures.csv", to_csv(["measure", "month", *COLUMNS], csv_rows))
    write_json(folder / "external.json", {**stamp, **outside})
    as_of = {name: max(measures[row]["lv"]) for name, row in RELEASES.items()}
    released = {
        n: next((r["date"].isoformat() for r in calendar[n] if r["reference"] == m), None)
        for n, m in as_of.items()
    }
    write_json(
        folder / "release.json",
        {
            **stamp,
            "as_of": as_of,
            "released": {**released, "latest": released["jobs"]},
            "author": page["author"],
            "next": {
                n: following(calendar[n], m, now.date(), 3 if n in QUARTERLY else 1) for n, m in as_of.items()
            },
            "unpublished": cfg["known_gaps"],
        },
        indent=2,
    )
    return count


def following(dates: list[dict], as_of: str, today, step: int) -> dict | None:
    """The next scheduled date: of the month after the one shown, or a later estimate of the same
    quarter; None when our calendar does not have it."""
    wanted = {shift(as_of, step)}
    found = sorted(
        (
            r
            for r in dates
            if r["reference"] in wanted
            or (r.get("revision") and r["reference"] == as_of and r["date"] > today)
        ),
        key=lambda r: r["date"],
    )
    return (
        {
            "reference": found[0]["reference"],
            "date": found[0]["date"].isoformat(),
            "revision": bool(found[0].get("revision")),
        }
        if found
        else None
    )
