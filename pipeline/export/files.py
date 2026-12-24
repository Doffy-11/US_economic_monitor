"""How every file of data/processed is written: whole or not at all, with the same decimals."""

import csv
import io
import json
import os
from pathlib import Path

# Every number is exported with this many decimals: effectively full precision, so the page (and
# anyone reading a CSV) rounds once, to the decimals it shows. Rounding here to the shown precision
# or one digit more would round twice (4.4499 -> 4.45 -> 4.5).
PRECISION = 8


def rounded(value: float | None) -> float | None:
    """A number as exported; a missing one stays missing."""
    return None if value is None else round(value, PRECISION)


def write(path: Path, text: str) -> None:
    """Writes a file whole: a reader never meets half of one."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(text, encoding="utf-8")
    os.replace(temporary, path)


def to_csv(fields: list[str], rows: list[list]) -> str:
    """A table as CSV text."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(fields)
    writer.writerows(rows)
    return buffer.getvalue()


def write_json(path: Path, data, indent: int | None = None) -> None:
    """Writes JSON on one line, or indented for the files people read."""
    text = json.dumps(data, indent=indent) if indent else json.dumps(data, separators=(",", ":"))
    write(path, text + "\n")
