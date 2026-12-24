"""Writes data/processed/ and the revision log. Called only after every check has passed."""

import csv
import io
import json
import os
import re
from pathlib import Path

from pipeline.measures import contributions, core_parts, cpi_breakdown, pce_breakdown, trimmed
from pipeline.measures.path import yearly
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData
from pipeline.validate.structure import category_series

LOG_FIELDS = ["logged", "kind", "series", "month", "old", "new"]



# Every number is exported with this many decimals: effectively full precision, so the page (and
# anyone reading a CSV) rounds once, to the decimals it shows. Rounding here to the shown precision
# or one digit more would round twice (4.4499 -> 4.45 -> 4.5).
PRECISION = 8

def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(text, encoding="utf-8")
    os.replace(temporary, path)


def to_csv(fields: list[str], rows: list[list]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(fields)
    writer.writerows(rows)
    return buffer.getvalue()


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
    rows = []
    for family in result.values():
        for name, monthly in family["series"].items():
            for month, rates in trimmed.horizons(monthly).items():
                # m/m is the monthly change itself; 3 and 6 months annualized; 12 months is y/y
                cells = ["" if rates[h] is None else round(rates[h], PRECISION) for h in (3, 6, 12)]
                rows.append([name, month, round(monthly[month], PRECISION), *cells, family["notes"].get(month, "")])
    return rows


def read(path: Path) -> dict[tuple[str, str], str]:
    """First value column of a processed file, by (series, month)."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        return {(r[0], r[1]): r[2] for r in list(csv.reader(handle))[1:]}


def revisions(old: dict, rows: list[list], today: str) -> list[list]:
    """Values that changed or disappeared since the last export. New months are not revisions,
    and neither is a series we stopped exporting."""
    new = {(r[0], r[1]): str(r[2]) for r in rows}
    exported = {series for series, _ in new}

    def changed(before: str, after: str) -> bool:
        # compared at the precision the old value was stored with, so exporting more decimals
        # is not a revision
        if after == "" or before == "":
            return after != before
        digits = len(before.split(".")[1]) if "." in before else 0
        return round(float(after), digits) != float(before)

    return [
        [today, "revision", *key, before, new.get(key, "")]
        for key, before in sorted(old.items())
        if key[0] in exported and changed(before, new.get(key, ""))
    ]


def append_log(path: Path, rows: list[list]) -> int:
    """Append rows not already logged (ignoring the date they were logged on)."""
    seen = set()
    if path.exists():
        with path.open(encoding="utf-8", newline="") as handle:
            # A value may be revised back and forth, so only first prints are de-duplicated.
            seen = {tuple(r[1:]) for r in list(csv.reader(handle))[1:] if r[1] == "earlier_print"}
    else:
        write(path, to_csv(LOG_FIELDS, []))
    fresh = [r for r in rows if tuple(map(str, r[1:])) not in seen]
    with path.open("a", encoding="utf-8", newline="") as handle:
        csv.writer(handle, lineterminator="\n").writerows(fresh)
    return len(fresh)


def write_rates(pulse: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """rates.csv for download and rates.json for the page, holding the same numbers."""
    horizons = ["m/m", "3m ann.", "6m ann.", "y/y"]
    rows, series, quarter_rows = [], [], []
    for key, item in pulse.items():
        months = [[m, *(None if v is None else round(v, PRECISION) for v in r.values())]
                  for m, r in item["months"].items()]
        as_of = max(m for m, *values in months if any(v is not None for v in values))
        rows += [[key, *["" if v is None else v for v in row]] for row in months]
        series.append({"id": key, "name": item["name"], "family": item["family"], "as_of": as_of,
                       "attribution": licences["bls" if item["family"] == "cpi" else "bea"], "months": months,
                       "quarters": [[q, *(None if v is None else round(v, PRECISION) for v in r.values())]
                                    for q, r in item["quarters"].items()]})
        quarter_rows += [[key, q, *["" if v is None else round(v, PRECISION) for v in r.values()]] for q, r in item["quarters"].items()]
    write(folder / "rates.csv", to_csv(["series", "month", *horizons], rows))
    write(folder / "rates_quarterly.csv", to_csv(["series", "quarter", "q/q ann.", "y/y"], quarter_rows))
    write(folder / "rates.json", json.dumps({
        **stamp, "as_of": {s["id"]: s["as_of"] for s in series},
        "units": "percent; m/m and y/y not annualized, 3m ann. and 6m ann. annualized",
        "goal": page["goal_percent"],
        "columns": ["month", *horizons], "quarter_columns": ["quarter", "q/q ann.", "y/y"], "series": series}, separators=(",", ":")) + "\n")


HISTORY_MONTHS = 25


def write_contributions(moved: dict, categories: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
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
        measures[key] = {"family": family, "measure": result["measure"],
                         "attribution": licences["bls" if family == "cpi" else "bea"],
                         **tidy(contributions.summary(result, index, page["moved"]["marker_points"]))}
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
                    rows.append([family, result["measure"], name, group, month, *cells, stats["months"], mark])
    fields = ["index", "measure", "component", "group", "month", "contribution to m/m, pp", "average of prior 12 months, pp",
              "difference, pp", "lowest of prior 12 months, pp", "highest of prior 12 months, pp", "months averaged", "marked"]
    write(folder / "contributions.csv", to_csv(fields, rows))
    # Earlier months for the page's Month setting, loaded only when a reader picks one. Items are
    # listed once; each month holds [item, now, usual, gap, low, high, months averaged, marked].
    history = {}
    for key, result in moved.items():
        index = categories[result["family"]]
        latest = max(result["total"])
        items, where, months = [], {}, {}

        def cell(entry, name=None):
            vals = [entry.get(f) for f in ("now", "usual", "gap", "low", "high")]
            row = [None if v is None else round(v, PRECISION) for v in vals] + [entry.get("months"), int(bool(entry.get("marked")))]
            if name is None:
                return row
            if name not in where:
                where[name] = len(items)
                items.append({"name": entry["name"], "full_name": entry.get("full_name", entry["name"]), "tag": entry["tag"],
                              "kind": "component" if "full_name" in entry else "group"})
            return [where[name], *row]

        for back in range(HISTORY_MONTHS - 1):
            month = shift(latest, -back)
            s = contributions.summary(result, index, page["moved"]["marker_points"], month)
            if s is None:
                continue
            months[month] = {"total": cell(s["total"]), "other": cell(s["other"]),
                             "groups": [cell(g, ("group", g["name"])) for g in s["groups"]],
                             "components": [cell(c, ("component", c["full_name"])) for c in s["components"]]}
        history[key] = {"items": items, "months": months}
    write(folder / "contributions_history.json", json.dumps({**stamp, "fields": ["item", "now", "usual", "gap", "low", "high", "months", "marked"],
                                                             "measures": history}, separators=(",", ":")) + "\n")
    write(folder / "contributions.json", json.dumps({
        **stamp, "as_of": {k: m["as_of"] for k, m in measures.items()},
        "units": "percentage points of the monthly change, not annualized",
        **page["moved"], "measures": measures}, indent=1) + "\n")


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
        months = [[m, *(None if v is None else round(v, PRECISION) for v in cells(s))] for m, s in measure["months"].items()]
        as_of = max(m for m, s in measure["months"].items() if s)
        latest = measure["months"][as_of]
        rows += [[key, m, *("" if v is None else v for v in values),
                  "" if (s := measure["months"][m]) is None else round(s["coverage"], PRECISION)] for m, *values in months]
        measures[key] = {
            "family": measure["family"], "scope": measure["scope"], "as_of": as_of,
            "attribution": licences["bls" if measure["family"] == "cpi" else "bea"],
            "months": months, "coverage": round(latest["coverage"], PRECISION),
            "listed": latest["listed"], "categories": latest["categories"], "with_year": len(latest["components"]), "paired": latest["paired"],
            "without_year": [i["name"] for i in latest["missing"]],
            "without_short": [i["name"] for i in latest["unpaired"]],
            "parents": [i["name"] for i in latest["parents"]],
            "moves": [[round(v, PRECISION) if isinstance(v, float) else v for v in row] for row in measure["moves"]],
            # owners' equivalent rent, all regions together, as a share of the spending covered
            "rent_share": round(sum(c["share"] for c in latest["components"] if c["item"].get("region")), PRECISION) or None,
            "components": [
                {"name": c["item"]["name"], "tag": c["item"]["tag"], "share": round(c["share"], PRECISION),
                 "year": round(c["year"], PRECISION), "short": None if c["short"] is None else round(c["short"], PRECISION)}
                for c in sorted(latest["components"], key=lambda c: -c["share"])],
        }
    # Shares for a reader's own threshold, loaded by the page only when the control is used.
    custom = next(iter(spread.values()))["custom"]
    write(folder / "breadth_custom.json", json.dumps({
        **stamp, "units": "percent of spending covered", "thresholds": custom,
        "measures": {key: {m: None if s is None else [round(s["custom"][t], PRECISION) for t in custom]
                           for m, s in measure["months"].items()} for key, measure in spread.items()},
        # counted shares and contributions, the same way
        **{kind: {key: {m: None if s is None else [round(s[own][t], PRECISION) for t in custom]
                        for m, s in measure["months"].items()} for key, measure in spread.items()}
           for kind, own in (("counts", "custom_counts"), ("contrib", "custom_contrib"))}},
        separators=(",", ":")) + "\n")
    fields = ["series", "month", *(f"share y/y at or above {t}%" for t in thresholds), "share 3m ann. above y/y",
              "categories 3m ann. above y/y", *(f"categories y/y at or above {t}%" for t in thresholds),
              *(f"contribution of categories at or above {t}%, pp" for t in thresholds), "coverage"]
    write(folder / "breadth.csv", to_csv(fields, rows))
    write(folder / "breadth.json", json.dumps({
        **stamp, "as_of": {k: m["as_of"] for k, m in measures.items()},
        "units": "percent of spending covered, or of categories", "thresholds": thresholds,
        "move_points": page["breadth"]["move_note_points"], "custom_range": page["breadth"]["custom_percent"],
        "measures": measures},
        separators=(",", ":")) + "\n")


LEVEL_MONTHS = 40  # covers 24 months of history plus seasonal factors two years back


def write_path(paths: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """path.json and path.csv: arithmetic scenarios, not forecasts."""
    r4 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    # Paces carry 6 decimals: the page rounds them to 2, and rounding a 4-decimal value again
    # can go the wrong way (0.084950 is 0.08, but its 4-decimal 0.0850 would show as 0.09).
    pct = lambda v: None if v is None else round(v * 100, PRECISION)  # noqa: E731
    r6 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    out, rows = {}, []
    for key, p in paths.items():
        out[key] = {
            "family": p["family"], "as_of": p["as_of"], "attribution": licences["bls" if p["family"] == "cpi" else "bea"],
            "rate_now": r4(p["rate_now"]),
            "history": [[m, r4(v)] for m, v in p["history"]],
            "leaving": [[m, source, r4(v)] for m, source, v in p["leaving"]],
            "paces": {k: {"monthly": pct(v), "annualized": r6(yearly(v))} for k, v in p["paces"].items()},
            "scenarios": {k: [[m, r4(v)] for m, v in s] for k, s in p["scenarios"].items()},
            "required": [[t, h, pct(v), None if v is None else r6(yearly(v))] for t, h, v in p["required"]],
            # Index levels the page needs to redo the scenarios for a reader's pace and target.
            "levels": {kind: {m: v for m, v in sorted(p[kind].items())[-LEVEL_MONTHS:]} for kind in ("adjusted", "plain")},
        }
        rows += [[key, "history", m, "", r4(v)] for m, v in p["history"]]
        rows += [[key, f"scenario_{k}", m, pct(p["paces"][k]), r4(v)] for k, s in p["scenarios"].items() for m, v in s]
        rows += [[key, "leaving_window", m, "", r4(v)] for m, _, v in p["leaving"]]
    write(folder / "path.csv", to_csv(["series", "line", "month", "m/m pace", "y/y"], rows))
    write(folder / "path.json", json.dumps({
        **stamp, "as_of": {k: v["as_of"] for k, v in out.items()}, "goal": page["goal_percent"],
        "label": "Arithmetic scenarios, not forecasts", "horizons": page["path"]["horizons_months"], "measures": out}, indent=1) + "\n")


GAUGES = {"median": "Median", "trimmed_mean": "Trimmed mean", "core_goods": "Core goods",
          "shelter": "Shelter", "services_ex_shelter": "Services excluding shelter"}


def write_gauges(result: dict, gauges: dict, folder: Path, stamp: dict, licences: dict, categories: dict) -> None:
    """gauges.json and gauges.csv: m/m, 3m ann., 6m ann. and y/y of the underlying gauges."""
    series = {}
    for family, data in result.items():
        for name, monthly in data["series"].items():
            key = name.split("_", 1)[1]
            rates = trimmed.horizons(monthly)
            # m/m is the monthly value itself, not annualized; 3 and 6 months annualized; 12 is y/y
            series[name] = {m: {1: monthly[m], 3: r[3], 6: r[6], 12: r[12]} for m, r in rates.items()}
    series.update(gauges)
    rows, out = [], {}
    for key, months in series.items():
        family, part = key.split("_", 1)
        cells = [[m, *(None if r.get(h) is None else round(r[h], PRECISION) for h in (1, 3, 6, 12))] for m, r in sorted(months.items())]
        cells = [c for c in cells if any(v is not None for v in c[1:])]
        as_of = max(c[0] for c in cells if c[4] is not None)
        notes = result[family]["notes"] if part in ("median", "trimmed_mean") else {}
        out[key] = {"family": family, "part": part, "name": GAUGES[part], "as_of": as_of, "months": cells,
                    "ours": part in ("median", "trimmed_mean") or (family == "cpi" and part == "services_ex_shelter"),
                    "averaged": sorted(m for m, n in notes.items() if "average" in n),
                    "attribution": licences["bls" if family == "cpi" else "bea"]}
        rows += [[key, *("" if v is None else v for v in c)] for c in cells]
    write(folder / "gauges.csv", to_csv(["series", "month", "m/m", "3m ann.", "6m ann.", "y/y"], rows))
    trims = {f: categories[f]["underlying"]["trims"]["trimmed_mean"] for f in ("cpi", "pce")}
    write(folder / "gauges.json", json.dumps({**stamp, "units": "percent; m/m and y/y not annualized, 3m ann. and 6m ann. annualized",
        "columns": ["month", "m/m", "3m ann.", "6m ann.", "y/y"], "trims": trims, "series": out},
                                             separators=(",", ":")) + "\n")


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
        later = sorted((r for r in calendar[family] if r["reference"] > as_of[family]), key=lambda r: r["reference"])
        out[family] = {"reference": later[0]["reference"], "date": later[0]["date"].isoformat()} if later else None
    return out


def write_breakdown(breakdown: dict, categories: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """pce_breakdown.json for the page and pce_breakdown.csv with the latest month of every row."""
    cfg = categories["pce_breakdown"]
    r4 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    r6 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    rows, csv_rows = [], []
    for row in breakdown["rows"]:
        node = row["id"]
        bea = cfg["names"].get(node) if node != "xh" else None
        name = cfg["plain"].get(node) or (cfg["derived"]["xh"]["name"] if node == "xh" else display_name(bea))
        rows.append({
            "id": str(node), "parent": None if row["parent"] is None else str(row["parent"]), "depth": row["depth"],
            "name": name, "bea": display_name(bea) if bea else None, "line": None if node == "xh" else node, "sign": row["sign"],
            "share": r4(row["share"]),
            # six decimals: the page rounds these once, to three for m/m and two otherwise
            "share_start": {k: r6(v) for k, v in row["share_start"].items()},
            "rate": {k: r4(v) for k, v in row["latest"].items()},
            "contribution": {k: r6(v) for k, v in row["contribution"].items()},
            "change": {k: r6(v) for k, v in row["change"].items()},
            "recent": {k: [r4(v) for _, v in pairs] for k, pairs in row["recent"].items()},
        })
        csv_rows.append([row["id"], name, row["parent"] or "", row["depth"], r4(row["share"]),
                         *(r4(row["latest"][k]) for k in ("mm", "3m", "6m", "yy")),
                         *(r4(row["contribution"][k]) for k in ("mm", "3m", "6m", "yy")),
                         *(r4(row["change"][k]) for k in ("mm", "3m", "6m", "yy"))])
    months = [m for m, _ in breakdown["rows"][0]["recent"]["yy"]]
    # Every month of every row, for the panel and for any past month in the table: one array per
    # rate and the share of PCE spending, aligned on `months` (which start a year before the first
    # y/y, so a window's starting share is there). The page rebuilds contributions from these
    # (share at the start of the window times the rate), tested against the pipeline.
    every = sorted({m for row in breakdown["rows"] for h in row["history"].values() for m in h} | set(breakdown["rows"][0]["share_history"]))
    write(folder / "pce_breakdown_history.json", json.dumps({
        **stamp, "as_of": breakdown["as_of"], "months": every,
        "rows": {str(row["id"]): {**{k: [r6(h.get(m)) for m in every] for k, h in row["history"].items()},
                                  "share": [r6(row["share_history"].get(m)) for m in every],
                                  # a row showing a published rate keeps our own rate for its contribution
                                  **{f"contribution_{k}": [r6(h.get(m)) for m in every] for k, h in row.get("contribution_rate", {}).items()}}
                 for row in breakdown["rows"]}},
        separators=(",", ":")) + "\n")
    write(folder / "pce_breakdown.json", json.dumps({
        **stamp, "as_of": breakdown["as_of"], "months": months, "goal": page["goal_percent"],
        "reference": {k: r4(v) for k, v in pce_breakdown.reference(page["goal_percent"]).items()},
        "shades": {"percent": page["shade_percent"], **{k: [r4(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]] for k in pce_breakdown.reference(page["goal_percent"])}},
        "tables": {"prices": "2.4.4U", "spending": "2.4.5U"}, "attribution": licences["bea"],
        "units": "rates in percent (m/m and y/y not annualized); shares in percent of PCE spending; contributions in percentage points",
        "rows": rows}, separators=(",", ":")) + "\n")
    fields = ["row", "name", "parent", "depth", "share of PCE, %",
              "m/m", "3m ann.", "6m ann.", "y/y",
              "contribution m/m, pp", "contribution 3m ann., pp", "contribution 6m ann., pp", "contribution y/y, pp",
              "change in contribution from last month, m/m, pp", "change in contribution from last month, 3m ann., pp",
              "change in contribution from last month, 6m ann., pp", "change in contribution from last month, y/y, pp"]
    write(folder / "pce_breakdown.csv", to_csv(fields, csv_rows))


def write_alternatives(alt: dict, custom: dict, outside: dict, folder: Path, stamp: dict, licences: dict, page: dict, categories: dict, licences_of: dict) -> None:
    """pce_alternatives.json (latest values), its monthly history for the panel, the inputs of
    "Make your own", and pce_alternatives.csv."""
    r4 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    every = sorted({m for g in alt["groups"] for r in g["rows"] for h in r["history"].values() for m in h})
    cfg_years = alt["average_years"]
    groups, history, csv_rows = [], {}, []
    # a series its publisher lets us show but not offer as a file (`download: false` in
    # config/sources.yaml) goes to display_only.json alone: no CSV and no file the site serves has it
    held = {"groups": {}, "history": {}}
    for g in alt["groups"]:
        rows = []
        for place, r in enumerate(g["rows"]):
            shown_only = not r.get("download", True)
            target = held["groups"].setdefault(g["id"], []) if shown_only else rows
            target.append(({"place": place} if shown_only else {}) | {k: r[k] for k in ("id", "name", "explain", "source", "family", "as_of", "frequency", "only", "unit")}
                        | {k: r[k] for k in ("credit", "page", "retrieved", "status", "unit_label", "digits", "publisher", "through", "to_date", "published", "index", "preliminary") if r.get(k) not in (None, False) or k in ("through", "to_date") and k in r} | {"rate": {k: r4(v) for k, v in r["latest"].items()}, "average": r4(r["average"])})
            if shown_only:
                held["history"][r["id"]] = {m: round(v, PRECISION) for m, v in sorted(r["history"]["yy"].items())}
                continue
            history[r["id"]] = {k: [None if h.get(m) is None else round(h[m], PRECISION) for m in every] for k, h in r["history"].items()}
            # quarterly rows name their quarter, and say what the 3m and 6m columns hold
            period = f"Q{(int(r['as_of'][5:7]) + 2) // 3} {r['as_of'][:4]}" if r.get("frequency") == "quarterly" and r.get("as_of") else r["as_of"]
            source = f"{r['source']}; quarterly: 3m ann. column is q/q ann., 6m ann. column two quarters annualized" if r.get("frequency") == "quarterly" else r["source"]
            status = "to date" if r.get("to_date") else "preliminary" if r.get("preliminary") else ""
            csv_rows.append([g["label"], r["id"], r["name"], period, status, *(r4(r["latest"][k]) for k in ("mm", "3m", "6m", "yy")), r4(r["average"]), source,
                             r.get("credit", "")])
        groups.append({"id": g["id"], "label": g["label"], "section": g["section"], "rows": rows})
    write(folder / "pce_alternatives.json", json.dumps({**stamp, "as_of": alt["as_of"], "attribution": licences["bea"], "goal": page["goal_percent"], "average_years": cfg_years, "sections": alt["sections"], "key_rows": alt["key_rows"],
        "publishers": {k: v["publisher"] for k, v in outside["sources"].items()}, "pages": {k: v["page"] for k, v in outside["sources"].items()},
        "reference": {k: r4(v) for k, v in pce_breakdown.reference(page["goal_percent"]).items()},
        "shades": {"percent": page["shade_percent"], **{k: [r4(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]] for k in pce_breakdown.reference(page["goal_percent"])}},
        # what our median and trimmed mean are built from: all of PCE, food and energy included
        "middle": {"components": len(categories["pce"]["underlying"]["components"]), "trims": categories["pce"]["underlying"]["trims"]["trimmed_mean"]},
        "groups": groups}, indent=1) + "\n")
    write(folder / "pce_alternatives_history.json", json.dumps({"as_of": alt["as_of"], "months": every, "rows": history}, separators=(",", ":")) + "\n")
    items = {k: [[s, None if c is None else round(c, 9)] for s, c in v] for k, v in custom["items"].items()}
    write(folder / "pce_custom.json", json.dumps({**custom, "items": items}, separators=(",", ":")) + "\n")
    write(folder / "pce_alternatives.csv", to_csv(["group", "id", "measure", "month", "status", "m/m", "3m ann.", "6m ann.", "y/y", f"average y/y {cfg_years[0]}-{cfg_years[1]}", "source", "credit (third-party data, not under our CC BY license)"], csv_rows))
    # the Bank and Treasury series as read, with each source's status and retrieval date: the
    # last good copy that a failed source falls back on
    free = {k: licences_of[v["licence"]].get("download", True) for k, v in outside["sources"].items()}
    write(folder / "display_only.json", json.dumps({
        "notice": "Shown in the site's charts and tables with credit to the publisher. Not offered as a download, not under this site's CC BY license, and kept here only because the site is built from this folder. Get the data from the publisher.",
        **stamp, "sources": {k: v for k, v in outside["sources"].items() if not free[k]},
        "series": {k: {"source": v["source"], "months": {m: {kk: round(vv, PRECISION) for kk, vv in r.items()} for m, r in sorted(v["months"].items())}}
                   for k, v in sorted(outside["series"].items()) if not free[v["source"]]}, **held}, separators=(",", ":")) + "\n")
    write(folder / "external.json", json.dumps({
        **stamp, "sources": {k: v for k, v in outside["sources"].items() if free[k]},
        "series": {k: {"source": v["source"], "months": {m: {kk: round(vv, PRECISION) for kk, vv in r.items()} for m, r in sorted(v["months"].items())}}
                   for k, v in sorted(outside["series"].items()) if free[v["source"]]}}, separators=(",", ":")) + "\n")


def write_cpi_breakdown(cpi: dict, names: dict, cfg: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """cpi_breakdown.json, its history and its CSV, in the shape of the PCE breakdown's. The
    history holds contributions too: the page cannot rebuild them from a rate and a share."""
    r8 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731
    goal, keys = page["goal_percent"], ("mm", "3m", "6m", "yy")
    head = {**stamp, "as_of": cpi["as_of"]}
    rows, csv_rows = [], []
    for row in cpi["rows"]:
        name = cfg["plain"].get(row["id"]) or names[row["id"]]
        rows.append({
            "id": row["id"], "parent": row["parent"], "depth": row["depth"], "name": name, "official": names[row["id"]], "sign": 1,
            # what a dash needs to be explained: when the item and its weight were published
            **{k: row[k] for k in ("adjusted", "first", "last", "gaps", "weight_from", "withheld")},
            "share": r8(row["share"]), "share_start": {k: r8(v) for k, v in row["share_start"].items()},
            "rate": {k: r8(v) for k, v in row["latest"].items()}, "contribution": {k: r8(v) for k, v in row["contribution"].items()},
            "change": {k: r8(v) for k, v in row["change"].items()}, "recent": {k: [r8(v) for _, v in pairs] for k, pairs in row["recent"].items()},
        })
        csv_rows.append([row["id"], name, row["parent"] or "", row["depth"], r8(row["share"]),
                         *(r8(row[part][k]) for part in ("latest", "contribution", "change") for k in keys)])
    months = sorted({m for row in cpi["rows"] for h in row["history"].values() for m in h} | set(cpi["rows"][0]["share_history"]))
    months = [m for m in _every(months[0], months[-1])]
    write(folder / "cpi_breakdown_history.json", json.dumps({**head, "months": months, "rows": {
        row["id"]: {**{k: [r8(h.get(m)) for m in months] for k, h in row["history"].items()},
                    "share": [r8(row["share_history"].get(m)) for m in months],
                    "points": {k: [r8(h.get(m)) for m in months] for k, h in row["contribution_history"].items()}}
        for row in cpi["rows"]}}, separators=(",", ":")) + "\n")
    write(folder / "cpi_breakdown.json", json.dumps({
        **head, "months": [m for m, _ in cpi["rows"][0]["recent"]["yy"]], "goal": goal,
        "reference": {k: r8(v) for k, v in pce_breakdown.reference(goal).items()},
        "shades": {"percent": page["shade_percent"], **{k: [r8(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]] for k in keys}},
        "attribution": licences["bls"],
        "units": "rates in percent (m/m and y/y not annualized); shares are relative importance in percent of all items; contributions in percentage points",
        "main_gap": {k: r8(v.get(cpi["as_of"])) for k, v in cpi_breakdown.main_gap(cpi, cfg).items()},
        "rows": rows}, separators=(",", ":")) + "\n")
    labels = ("m/m", "3m ann.", "6m ann.", "y/y")
    write(folder / "cpi_breakdown.csv", to_csv(["item", "name", "parent", "depth", "relative importance, %", *labels,
        *(f"contribution {x}, pp" for x in labels), *(f"change in contribution from last month, {x}, pp" for x in labels)], csv_rows))


def _every(first: str, last: str) -> list[str]:
    out = [first]
    while out[-1] < last:
        out.append(shift(out[-1], 1))
    return out


def write_core_parts(parts: dict, folder: Path, stamp: dict, licences: dict) -> None:
    """core_parts.json and .csv: what goods, housing and services add to core inflation. `headline` in the first, and
    headline_parts.csv: what they and food and energy together add to the total."""
    r8 = lambda v: None if v is None else round(v, PRECISION)  # noqa: E731

    def table(split: str, own_rates: bool) -> tuple[dict, list, list]:
        order, series, rows = core_parts.PARTS[split], {}, []
        columns = ["month", "core" if split == "core" else "all items", *(f"{p.replace('_', ' and ')} contribution" for p in order), *(f"{p} rate" for p in order if own_rates),
                   f"sum minus {'core' if split == 'core' else 'all items'}"]
        for family, keys in parts[split].items():
            series[family] = {}
            for key, months in keys.items():
                # every month, so that one never published is a gap and not a jump
                cells = [[m, *([None] * (len(columns) - 1) if (c := months.get(m)) is None else
                               [r8(c["whole"]), *(r8(c["contribution"][p]) for p in order), *(r8(c["rate"][p]) for p in order if own_rates), r8(c["gap"])])]
                         for m in _every(min(months), max(months))]
                series[family][key] = cells
                rows += [[family, {"yy": "y/y", "3m": "3m ann."}[key], *("" if v is None else v for v in c)] for c in cells]
        return series, rows, columns

    (series, rows, columns), (all_, all_rows, all_columns) = table("core", True), table("headline", False)
    write(folder / "core_parts.json", json.dumps({**stamp, "as_of": {f: max(k["yy"]) for f, k in parts["core"].items()}, "columns": columns,
        "units": "rates in percent; contributions and the gap in percentage points of core inflation, or of the total under `headline`", "attribution": {k: licences[k] for k in ("bls", "bea")},
        "series": series, "headline_columns": all_columns, "headline": all_}, separators=(",", ":")) + "\n")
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
            out.append(None if v is None else round(v, PRECISION))
            key = step(key)
        return keys[0], out

    def next_quarter(q: str) -> str:
        return f"{q[:4]}Q{int(q[5]) + 1}" if q[5] != "4" else f"{int(q[:4]) + 1}Q1"

    rows = {}
    for key, r in chart["rows"].items():
        start, level = dense(r["level"], lambda m: shift(m, 1))
        q_start, q_level = dense(r["quarter_level"], next_quarter)
        span, q = [], q_start
        for _ in q_level:
            span.append(q)
            q = next_quarter(q)
        rows[key] = {"from": start, "level": level, "q_from": q_start, "q_level": q_level,
                     **{k: [None if r[k].get(q) is None else round(r[k][q], PRECISION) for q in span] for k in ("qq", "yy")}}
    write(folder / "chart_series.json", json.dumps({**stamp, "alias": chart["alias"], "rows": rows}, separators=(",", ":")) + "\n")


def display_name(name: str) -> str:
    """BEA's description without its cross-reference numbers: "Tires (58)" -> "Tires"."""
    return re.sub(r"\s*\((?:parts? of |[0-9])[^)]*\)", "", name).strip()


def export(data, result, pulse, moved, spread, paths, gauges, calendar, page, earlier, sources, categories, folder: Path, log: Path, now, breakdown=None, alternatives=None, chart=None, cpi=None, parts=None) -> int:
    indexes, measures = index_rows(data, sources, categories), underlying_rows(result)
    today = now.date().isoformat()
    changed = revisions(read(folder / "indexes.csv"), indexes, today)
    changed += revisions(read(folder / "underlying.csv"), measures, today)
    changed += [[today, "earlier_print", *row] for row in earlier]
    count = append_log(log, changed)

    stamp = {"generated": now.isoformat(timespec="seconds"), "inputs": data.inputs}
    last: dict[str, str] = {}
    for series, month, value in indexes:
        if value != "":
            last[series] = max(month, last.get(series, ""))
    licences = {k: v["attribution"] for k, v in sources["licences"].items()}
    write(folder / "indexes.csv", to_csv(["series", "month", "value"], indexes))
    write(folder / "indexes.json", json.dumps({
        **stamp, "as_of": {"cpi": last[categories["cpi"]["aggregates"]["all_items"]["nsa"]],
                           "pce": last[categories["pce"]["aggregates"]["all_items"]["price"]]},
        "attribution": licences}, indent=2) + "\n")
    fields = ["series", "month", "m/m", "3m ann.", "6m ann.", "y/y", "note"]
    write(folder / "underlying.csv", to_csv(fields, measures))
    write(folder / "underlying.json", json.dumps({
        **stamp, "as_of": {f: max(r["coverage"]) for f, r in result.items()},
        "label": "US Economic Monitor calculations from BLS and BEA data",
        "method": "docs/METHODS.md", "units": "percent", "attribution": licences}, indent=2) + "\n")
    write_rates(pulse, folder, stamp, licences, page)
    as_of = {f: max(m for m, r in pulse[f"{f}_core"]["months"].items() if r[1] is not None) for f in ("cpi", "pce")}
    write(folder / "release.json", json.dumps({
        **stamp, "as_of": as_of, "released": release_dates(as_of, calendar), "next": next_releases(as_of, calendar),
        # months an agency never published, with the reason, for labels on the charts
        "unpublished": {f: {m: why for m, why in (sources["known_gaps"].get(f) or {}).items()} for f in ("cpi", "pce", "import")},
        "author": page["author"], "repository": page["repository"],
        "disclaimer": page["disclaimer"], "domain": page["domain"],
        "attribution": {k: v["attribution"] for k, v in sources["licences"].items()}}, indent=2) + "\n")
    write_breadth(spread, folder, stamp, licences, page)
    write_path(paths, folder, stamp, licences, page)
    write_gauges(result, gauges, folder, stamp, licences, categories)
    write_contributions(moved, categories, folder, stamp, licences, page)
    if breakdown is not None:
        write_breakdown(breakdown, categories, folder, stamp, licences, page)
    if alternatives is not None:
        write_alternatives(*alternatives, folder, stamp, licences, page, categories, sources["licences"])
    if chart is not None:
        write_chart_series(chart, folder, stamp)
    if cpi is not None:
        write_cpi_breakdown(cpi, cpi_breakdown.names(sources), categories["cpi_breakdown"], folder, stamp, licences, page)
    if parts is not None:
        write_core_parts(parts, folder, stamp, licences)
    return count
