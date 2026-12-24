"""The revision log (data/validation/revisions.csv): published values that changed since the last export."""

import csv
from pathlib import Path

from pipeline.export.files import to_csv, write

LOG_FIELDS = ["logged", "kind", "series", "month", "old", "new"]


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
