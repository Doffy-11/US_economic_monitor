"""Reads the newest raw downloads for the checks, and records which files were used."""

import json
from dataclasses import dataclass, field
from pathlib import Path

from pipeline.fetch import bea, bls
from pipeline.fetch.common import RawStore, retrieved_on


@dataclass
class RawData:
    """What the newest BLS and BEA downloads hold, and which files these are."""

    bls: dict = field(default_factory=dict)  # {series: {month: {value, pct_changes, ...}}}
    bea: dict = field(default_factory=dict)  # {table: {series: {month: value}}}
    bea_lines: dict = field(default_factory=dict)  # {table: {line: (series, description)}}
    inputs: list = field(default_factory=list)


def load(raw_dir: Path) -> RawData:
    """Reads the newest download of each request; where two hold the same month, the newer counts."""
    data = RawData()
    for source in ("bls", "bea"):
        for path in RawStore(raw_dir, source).latest():  # oldest first, so newest wins
            payload = json.loads(path.read_bytes())
            if source == "bls":
                for series, months in bls.parse(payload).items():
                    data.bls.setdefault(series, {}).update(months)
            else:
                data.bea[path.name.split("_")[0]] = bea.parse(payload)
                data.bea_lines[path.name.split("_")[0]] = bea.lines(payload)
            data.inputs.append({"file": str(path.relative_to(raw_dir)), "retrieved": retrieved_on(path)})
    return data
