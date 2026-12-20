"""Writes data/processed/ and the revision log. Called only after every check has passed."""

import csv
import io
import json
import os
from pathlib import Path

from pipeline.measures import contributions, underlying
from pipeline.validate.published_changes import shift
from pipeline.validate.raw import RawData
from pipeline.validate.structure import category_series

LOG_FIELDS = ["logged", "kind", "series", "month", "old", "new"]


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
            for month, rates in underlying.horizons(monthly).items():
                cells = ["" if v is None else round(v, 4) for v in rates.values()]
                rows.append([name, month, round(monthly[month], 4), *cells, family["notes"].get(month, "")])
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
    return [
        [today, "revision", *key, before, new.get(key, "")]
        for key, before in sorted(old.items())
        if key[0] in exported and new.get(key, "") != before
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
    horizons = ["1m", "3m", "6m", "12m"]
    rows, series = [], []
    for key, item in pulse.items():
        months = [[m, *(None if v is None else round(v, 4) for v in r.values())]
                  for m, r in item["months"].items()]
        as_of = max(m for m, *values in months if any(v is not None for v in values))
        rows += [[key, *["" if v is None else v for v in row]] for row in months]
        series.append({"id": key, "name": item["name"], "family": item["family"], "as_of": as_of,
                       "average": round(item["average"], 4),
                       "attribution": licences["bls" if item["family"] == "cpi" else "bea"], "months": months})
    write(folder / "rates.csv", to_csv(["series", "month", *(f"annualized_{h}" for h in horizons)], rows))
    write(folder / "rates.json", json.dumps({
        **stamp, "as_of": {s["id"]: s["as_of"] for s in series}, "units": "percent, annualized",
        "goal": page["goal_percent"], "reference_years": page["reference_years"], "wording": page["wording"],
        "columns": ["month", *horizons], "series": series}, separators=(",", ":")) + "\n")


HISTORY_MONTHS = 25


def write_contributions(moved: dict, categories: dict, folder: Path, stamp: dict, licences: dict, page: dict) -> None:
    """contributions.json: the latest month. contributions.csv: the last two years."""
    def tidy(value):
        if isinstance(value, dict):
            return {k: tidy(v) for k, v in value.items()}
        if isinstance(value, list):
            return [tidy(v) for v in value]
        return round(value, 5) if isinstance(value, float) else value

    rows, measures = [], {}
    for key, result in moved.items():
        index, family = categories[result["family"]], result["family"]
        measures[key] = {"family": family, "measure": result["measure"],
                         "attribution": licences["bls" if family == "cpi" else "bea"],
                         **tidy(contributions.summary(result, index))}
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
                    cells = [round(stats[f], 5) for f in ("now", "usual", "gap", "low", "high")]
                    rows.append([family, result["measure"], name, group, month, *cells, stats["months"]])
    fields = ["index", "measure", "component", "group", "month", "contribution", "average_prior_12",
              "difference", "lowest_prior_12", "highest_prior_12", "months_averaged"]
    write(folder / "contributions.csv", to_csv(fields, rows))
    write(folder / "contributions.json", json.dumps({
        **stamp, "as_of": {k: m["as_of"] for k, m in measures.items()},
        "units": "percentage points of the monthly change, not annualized",
        "wording": page["wording"], "measures": measures}, indent=1) + "\n")


def export(data, result, pulse, moved, page, earlier, sources, categories, folder: Path, log: Path, now) -> int:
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
    fields = ["series", "month", "change_1m", "annualized_1m", "annualized_3m", "annualized_6m",
              "change_12m", "note"]
    write(folder / "underlying.csv", to_csv(fields, measures))
    write(folder / "underlying.json", json.dumps({
        **stamp, "as_of": {f: max(r["coverage"]) for f, r in result.items()},
        "label": "US Inflation Monitor calculations from BLS and BEA data",
        "method": "docs/METHODS.md", "units": "percent", "attribution": licences}, indent=2) + "\n")
    write_rates(pulse, folder, stamp, licences, page)
    write_contributions(moved, categories, folder, stamp, licences, page)
    return count
