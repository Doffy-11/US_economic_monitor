"""Writes data/processed/ and the revision log. Called only after every check has passed."""

from pathlib import Path

from pipeline.export.breakdowns import write_breakdown, write_cpi_breakdown
from pipeline.export.compare import write_alternatives
from pipeline.export.files import PRECISION, rounded, to_csv, write, write_json
from pipeline.export.revisions import append_log, read, revisions
from pipeline.measures import contributions, core_parts, cpi_breakdown, trimmed
from pipeline.measures.path import yearly
from pipeline.months import shift, span
from pipeline.validate.raw import RawData
from pipeline.validate.structure import category_series


def index_rows(data: RawData, sources: dict, categories: dict) -> list[list]:
    """Published values of every series behind the display groups, gaps left empty."""
    wanted, rows = category_series(categories), []
    for series in sources["series"]:
        if series["id"] not in wanted:
            continue
        if series["source"] == "bls":
            values = {m: r["value"] for m, r in data.bls[series["id"]].items()}
        else:
            values = data.bea[series["table"]][series["id"]]
        rows += [[series["id"], m, "" if v is None else v] for m, v in values.items()]
    return sorted(rows)


def underlying_rows(result: dict) -> list[list]:
    """Our median and trimmed means: m/m, 3m ann., 6m ann. and y/y, with a note on what a month leaves out."""
    rows = []
    for family in result.values():
        for name, monthly in family["series"].items():
            for month, rates in trimmed.horizons(monthly).items():
                # m/m is the monthly change itself; 3 and 6 months annualized; 12 months is y/y
                cells = ["" if rates[h] is None else round(rates[h], PRECISION) for h in (3, 6, 12)]
                rows.append(
                    [name, month, round(monthly[month], PRECISION), *cells, family["notes"].get(month, "")]
                )
    return rows


def write_rates(pulse: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """rates.csv for download and rates.json for the page, holding the same numbers."""
    horizons = ["m/m", "3m ann.", "6m ann.", "y/y"]
    rows, series, quarter_rows = [], [], []
    for key, item in pulse.items():
        months = [[m, *(rounded(v) for v in r.values())] for m, r in item["months"].items()]
        as_of = max(m for m, *values in months if any(v is not None for v in values))
        rows += [[key, *["" if v is None else v for v in row]] for row in months]
        series.append(
            {
                "id": key,
                "name": item["name"],
                "family": item["family"],
                "as_of": as_of,
                "attribution": licences["bls" if item["family"] == "cpi" else "bea"],
                "months": months,
                "quarters": [[q, *(rounded(v) for v in r.values())] for q, r in item["quarters"].items()],
            }
        )
        quarter_rows += [
            [key, q, *["" if v is None else round(v, PRECISION) for v in r.values()]]
            for q, r in item["quarters"].items()
        ]
    write(folder / "rates.csv", to_csv(["series", "month", *horizons], rows))
    write(folder / "rates_quarterly.csv", to_csv(["series", "quarter", "q/q ann.", "y/y"], quarter_rows))
    write_json(
        folder / "rates.json",
        {
            **stamp,
            "as_of": {s["id"]: s["as_of"] for s in series},
            "units": "percent; m/m and y/y not annualized, 3m ann. and 6m ann. annualized",
            "goal": page["goal_percent"],
            "columns": ["month", *horizons],
            "quarter_columns": ["quarter", "q/q ann.", "y/y"],
            "series": series,
        },
    )


HISTORY_MONTHS = 25


def earlier_months(result: dict, index: dict, points: float) -> dict:
    """The two years of contributions a reader can go back to. Items are listed once; each month holds
    [item, now, usual, gap, low, high, months averaged, marked]."""
    items, where, months = [], {}, {}

    def cells(entry):
        values = [entry.get(f) for f in ("now", "usual", "gap", "low", "high")]
        numbers = [rounded(v) for v in values]
        return [*numbers, entry.get("months"), int(bool(entry.get("marked")))]

    def listed(entry, kind, name):
        if (kind, name) not in where:
            where[kind, name] = len(items)
            full = entry.get("full_name", entry["name"])
            items.append({"name": entry["name"], "full_name": full, "tag": entry["tag"], "kind": kind})
        return [where[kind, name], *cells(entry)]

    latest = max(result["total"])
    for month in (shift(latest, -back) for back in range(HISTORY_MONTHS - 1)):
        s = contributions.summary(result, index, points, month)
        if s is None:
            continue
        months[month] = {
            "total": cells(s["total"]),
            "other": cells(s["other"]),
            "groups": [listed(g, "group", g["name"]) for g in s["groups"]],
            "components": [listed(c, "component", c["full_name"]) for c in s["components"]],
        }
    return {"items": items, "months": months}


def write_contributions(
    moved: dict, categories: dict, folder: Path, stamp: dict, licences: dict, page: dict
) -> None:
    """contributions.json: the latest month. contributions.csv: the last two years."""

    def tidy(value):
        if isinstance(value, dict):
            return {k: tidy(v) for k, v in value.items()}
        if isinstance(value, list):
            return [tidy(v) for v in value]
        return round(value, PRECISION) if isinstance(value, float) else value

    rows, measures = [], {}
    for key, result in moved.items():
        index, family = categories[result["family"]], result["family"]
        measures[key] = {
            "family": family,
            "measure": result["measure"],
            "attribution": licences["bls" if family == "cpi" else "bea"],
            **tidy(contributions.summary(result, index, page["moved"]["marker_points"])),
        }
        lines = [("total", "", result["total"])]
        lines += [(index["groups"][k]["name"], "group", h) for k, h in result["groups"].items()]
        lines += [(c["name"], index["groups"][k]["name"], h) for c, k, h in result["components"]]
        lines += [("Not published separately", "", result["other"])]
        latest = max(result["total"])
        for name, group, history in lines:
            for back in range(HISTORY_MONTHS):
                month = shift(latest, -back)
                stats = contributions.describe(history, month)
                if stats:
                    cells = [round(stats[f], PRECISION) for f in ("now", "usual", "gap", "low", "high")]
                    mark = int(contributions.marked(stats, page["moved"]["marker_points"]))
                    rows.append(
                        [family, result["measure"], name, group, month, *cells, stats["months"], mark]
                    )
    fields = [
        "index",
        "measure",
        "component",
        "group",
        "month",
        "contribution to m/m, pp",
        "average of prior 12 months, pp",
        "difference, pp",
        "lowest of prior 12 months, pp",
        "highest of prior 12 months, pp",
        "months averaged",
        "marked",
    ]
    write(folder / "contributions.csv", to_csv(fields, rows))
    # Earlier months for the page's Month setting, loaded only when a reader picks one.
    points = page["moved"]["marker_points"]
    history = {
        key: earlier_months(result, categories[result["family"]], points) for key, result in moved.items()
    }
    write_json(
        folder / "contributions_history.json",
        {
            **stamp,
            "fields": ["item", "now", "usual", "gap", "low", "high", "months", "marked"],
            "measures": history,
        },
    )
    write_json(
        folder / "contributions.json",
        {
            **stamp,
            "as_of": {k: m["as_of"] for k, m in measures.items()},
            "units": "percentage points of the monthly change, not annualized",
            **page["moved"],
            "measures": measures,
        },
        indent=1,
    )


def write_breadth(spread: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """breadth.csv and breadth.json. A month with no 12-month rate is left empty."""
    thresholds = page["breadth"]["above_percent"]
    rows, measures = [], {}
    for key, measure in spread.items():

        def cells(s):
            if s is None:
                return [None] * (3 * len(thresholds) + 2)
            # the first columns keep their place; counted shares and contributions follow
            return [*s["shares"], s["above"], s["count_above"], *s["counts"], *s["contrib"]]

        months = [[m, *(rounded(v) for v in cells(s))] for m, s in measure["months"].items()]
        as_of = max(m for m, s in measure["months"].items() if s)
        latest = measure["months"][as_of]
        rows += [
            [
                key,
                m,
                *("" if v is None else v for v in values),
                "" if (s := measure["months"][m]) is None else round(s["coverage"], PRECISION),
            ]
            for m, *values in months
        ]
        measures[key] = {
            "family": measure["family"],
            "scope": measure["scope"],
            "as_of": as_of,
            "attribution": licences["bls" if measure["family"] == "cpi" else "bea"],
            "months": months,
            "coverage": round(latest["coverage"], PRECISION),
            "listed": latest["listed"],
            "categories": latest["categories"],
            "with_year": len(latest["components"]),
            "paired": latest["paired"],
            "without_year": [i["name"] for i in latest["missing"]],
            "without_short": [i["name"] for i in latest["unpaired"]],
            "parents": [i["name"] for i in latest["parents"]],
            "moves": [
                [round(v, PRECISION) if isinstance(v, float) else v for v in row] for row in measure["moves"]
            ],
            # owners' equivalent rent, all regions together, as a share of the spending covered
            "rent_share": round(
                sum(c["share"] for c in latest["components"] if c["item"].get("region")), PRECISION
            )
            or None,
            "components": [
                {
                    "name": c["item"]["name"],
                    "tag": c["item"]["tag"],
                    "share": round(c["share"], PRECISION),
                    "year": round(c["year"], PRECISION),
                    "short": None if c["short"] is None else round(c["short"], PRECISION),
                }
                for c in sorted(latest["components"], key=lambda c: -c["share"])
            ],
        }
    # Shares for a reader's own threshold, loaded by the page only when the control is used.
    custom = next(iter(spread.values()))["custom"]
    write_json(
        folder / "breadth_custom.json",
        {
            **stamp,
            "units": "percent of spending covered",
            "thresholds": custom,
            "measures": {
                key: {
                    m: None if s is None else [round(s["custom"][t], PRECISION) for t in custom]
                    for m, s in measure["months"].items()
                }
                for key, measure in spread.items()
            },
            # counted shares and contributions, the same way
            **{
                kind: {
                    key: {
                        m: None if s is None else [round(s[own][t], PRECISION) for t in custom]
                        for m, s in measure["months"].items()
                    }
                    for key, measure in spread.items()
                }
                for kind, own in (("counts", "custom_counts"), ("contrib", "custom_contrib"))
            },
        },
    )
    fields = [
        "series",
        "month",
        *(f"share y/y at or above {t}%" for t in thresholds),
        "share 3m ann. above y/y",
        "categories 3m ann. above y/y",
        *(f"categories y/y at or above {t}%" for t in thresholds),
        *(f"contribution of categories at or above {t}%, pp" for t in thresholds),
        "coverage",
    ]
    write(folder / "breadth.csv", to_csv(fields, rows))
    write_json(
        folder / "breadth.json",
        {
            **stamp,
            "as_of": {k: m["as_of"] for k, m in measures.items()},
            "units": "percent of spending covered, or of categories",
            "thresholds": thresholds,
            "move_points": page["breadth"]["move_note_points"],
            "custom_range": page["breadth"]["custom_percent"],
            "measures": measures,
        },
    )


LEVEL_MONTHS = 40  # covers 24 months of history plus seasonal factors two years back


def write_path(paths: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """path.json and path.csv: arithmetic scenarios, not forecasts."""
    # Paces carry 6 decimals: the page rounds them to 2, and rounding a 4-decimal value again
    # can go the wrong way (0.084950 is 0.08, but its 4-decimal 0.0850 would show as 0.09).
    pct = lambda v: None if v is None else round(v * 100, PRECISION)
    out, rows = {}, []
    for key, p in paths.items():
        out[key] = {
            "family": p["family"],
            "as_of": p["as_of"],
            "attribution": licences["bls" if p["family"] == "cpi" else "bea"],
            "rate_now": rounded(p["rate_now"]),
            "history": [[m, rounded(v)] for m, v in p["history"]],
            "leaving": [[m, source, rounded(v)] for m, source, v in p["leaving"]],
            "paces": {
                k: {"monthly": pct(v), "annualized": rounded(yearly(v))} for k, v in p["paces"].items()
            },
            "scenarios": {k: [[m, rounded(v)] for m, v in s] for k, s in p["scenarios"].items()},
            "required": [
                [t, h, pct(v), None if v is None else rounded(yearly(v))] for t, h, v in p["required"]
            ],
            # Index levels the page needs to redo the scenarios for a reader's pace and target.
            "levels": {
                kind: {m: v for m, v in sorted(p[kind].items())[-LEVEL_MONTHS:]}
                for kind in ("adjusted", "plain")
            },
        }
        rows += [[key, "history", m, "", rounded(v)] for m, v in p["history"]]
        rows += [
            [key, f"scenario_{k}", m, pct(p["paces"][k]), rounded(v)]
            for k, s in p["scenarios"].items()
            for m, v in s
        ]
        rows += [[key, "leaving_window", m, "", rounded(v)] for m, _, v in p["leaving"]]
    write(folder / "path.csv", to_csv(["series", "line", "month", "m/m pace", "y/y"], rows))
    write_json(
        folder / "path.json",
        {
            **stamp,
            "as_of": {k: v["as_of"] for k, v in out.items()},
            "goal": page["goal_percent"],
            "label": "Arithmetic scenarios, not forecasts",
            "horizons": page["path"]["horizons_months"],
            "measures": out,
        },
        indent=1,
    )


def release_dates(as_of: dict, calendar: dict) -> dict:
    """When the data shown were released. `latest` is None if the calendar lacks a month."""
    dates = {}
    for family in ("cpi", "pce"):
        found = [r["date"] for r in calendar[family] if r["reference"] == as_of[family]]
        dates[family] = found[0].isoformat() if found else None
    return {**dates, "latest": None if None in dates.values() else max(dates.values())}


def next_releases(as_of: dict, calendar: dict) -> dict:
    """The next scheduled release of each index: the first month after the one shown.
    {family: {reference, date}}, or None when the calendar has no later month."""
    out = {}
    for family in ("cpi", "pce"):
        later = sorted(
            (r for r in calendar[family] if r["reference"] > as_of[family]), key=lambda r: r["reference"]
        )
        out[family] = (
            {"reference": later[0]["reference"], "date": later[0]["date"].isoformat()} if later else None
        )
    return out


def write_core_parts(parts: dict, folder: Path, stamp: dict, licences: dict) -> None:
    """core_parts.json and .csv: what goods, housing and services add to core inflation. `headline` in the
    first, and headline_parts.csv: what they and food and energy together add to the total."""

    def table(split: str, own_rates: bool) -> tuple[dict, list, list]:
        order, series, rows = core_parts.PARTS[split], {}, []
        columns = [
            "month",
            "core" if split == "core" else "all items",
            *(f"{p.replace('_', ' and ')} contribution" for p in order),
            *(f"{p} rate" for p in order if own_rates),
            f"sum minus {'core' if split == 'core' else 'all items'}",
        ]
        for family, keys in parts[split].items():
            series[family] = {}
            for key, months in keys.items():
                # every month, so that one never published is a gap and not a jump
                cells = [
                    [
                        m,
                        *(
                            [None] * (len(columns) - 1)
                            if (c := months.get(m)) is None
                            else [
                                rounded(c["whole"]),
                                *(rounded(c["contribution"][p]) for p in order),
                                *(rounded(c["rate"][p]) for p in order if own_rates),
                                rounded(c["gap"]),
                            ]
                        ),
                    ]
                    for m in span(min(months), max(months))
                ]
                series[family][key] = cells
                rows += [
                    [family, {"yy": "y/y", "3m": "3m ann."}[key], *("" if v is None else v for v in c)]
                    for c in cells
                ]
        return series, rows, columns

    (series, rows, columns), (all_, all_rows, all_columns) = table("core", True), table("headline", False)
    write_json(
        folder / "core_parts.json",
        {
            **stamp,
            "as_of": {f: max(k["yy"]) for f, k in parts["core"].items()},
            "columns": columns,
            "units": (
                "rates in percent; contributions and the gap in percentage points of core inflation, or of "
                "the total under `headline`"
            ),
            "attribution": {k: licences[k] for k in ("bls", "bea")},
            "series": series,
            "headline_columns": all_columns,
            "headline": all_,
        },
    )
    write(folder / "core_parts.csv", to_csv(["index", "rate", *columns], rows))
    write(folder / "headline_parts.csv", to_csv(["index", "rate", *all_columns], all_rows))


def write_chart_series(chart: dict, folder: Path, stamp: dict) -> None:
    """chart_series.json: index levels (as published) and quarterly rates for Build a chart.
    Each list starts at `from` (a month) or `q_from` (a quarter) and has one value per period."""

    def dense(values: dict, step) -> tuple[str, list]:
        keys, out = sorted(values), []
        key = keys[0]
        while key <= keys[-1]:
            v = values.get(key)
            out.append(rounded(v))
            key = step(key)
        return keys[0], out

    def next_quarter(q: str) -> str:
        return f"{q[:4]}Q{int(q[5]) + 1}" if q[5] != "4" else f"{int(q[:4]) + 1}Q1"

    rows = {}
    for key, r in chart["rows"].items():
        start, level = dense(r["level"], lambda m: shift(m, 1))
        q_start, q_level = dense(r["quarter_level"], next_quarter)
        quarters, q = [], q_start
        for _ in q_level:
            quarters.append(q)
            q = next_quarter(q)
        rows[key] = {
            "from": start,
            "level": level,
            "q_from": q_start,
            "q_level": q_level,
            **{
                k: [None if r[k].get(q) is None else round(r[k][q], PRECISION) for q in quarters]
                for k in ("qq", "yy")
            },
        }
    write_json(folder / "chart_series.json", {**stamp, "alias": chart["alias"], "rows": rows})


def export(
    data,
    result,
    pulse,
    moved,
    spread,
    paths,
    calendar,
    page,
    earlier,
    sources,
    categories,
    folder: Path,
    log: Path,
    now,
    breakdown=None,
    alternatives=None,
    chart=None,
    cpi=None,
    parts=None,
) -> int:
    """Writes the Inflation monitor's files in data/processed/ and returns the number of rows added to the
    revision log."""
    indexes, measures = index_rows(data, sources, categories), underlying_rows(result)
    today = now.date().isoformat()
    changed = revisions(read(folder / "indexes.csv"), indexes, today)
    changed += revisions(read(folder / "underlying.csv"), measures, today)
    changed += [[today, "earlier_print", *row] for row in earlier]
    count = append_log(log, changed)

    stamp = {"generated": now.isoformat(timespec="seconds"), "inputs": data.inputs}
    licences = {k: v["attribution"] for k, v in sources["licences"].items()}
    write(folder / "indexes.csv", to_csv(["series", "month", "value"], indexes))
    fields = ["series", "month", "m/m", "3m ann.", "6m ann.", "y/y", "note"]
    write(folder / "underlying.csv", to_csv(fields, measures))
    write_rates(pulse, folder, stamp, licences, page)
    as_of = {
        f: max(m for m, r in pulse[f"{f}_core"]["months"].items() if r[1] is not None) for f in ("cpi", "pce")
    }
    write_json(
        folder / "release.json",
        {
            **stamp,
            "as_of": as_of,
            "released": release_dates(as_of, calendar),
            "next": next_releases(as_of, calendar),
            # months an agency never published, with the reason, for labels on the charts
            "unpublished": {
                f: {m: why for m, why in (sources["known_gaps"].get(f) or {}).items()}
                for f in ("cpi", "pce", "import")
            },
            "author": page["author"],
            "author_url": page["author_url"],
            "copyright_year": page["copyright_year"],
            "repository": page["repository"],
            "disclaimer": page["disclaimer"],
            "domain": page["domain"],
            "attribution": {k: v["attribution"] for k, v in sources["licences"].items()},
        },
        indent=2,
    )
    write_breadth(spread, folder, stamp, licences, page)
    write_path(paths, folder, stamp, licences, page)
    write_contributions(moved, categories, folder, stamp, licences, page)
    if breakdown is not None:
        write_breakdown(breakdown, categories, folder, stamp, licences, page)
    if alternatives is not None:
        write_alternatives(*alternatives, folder, stamp, licences, page, categories, sources["licences"])
    if chart is not None:
        write_chart_series(chart, folder, stamp)
    if cpi is not None:
        write_cpi_breakdown(
            cpi, cpi_breakdown.names(sources), categories["cpi_breakdown"], folder, stamp, licences, page
        )
    if parts is not None:
        write_core_parts(parts, folder, stamp, licences)
    return count
