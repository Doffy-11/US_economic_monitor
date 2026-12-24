"""Loads the YAML files in config/, the only place series and groupings are defined."""

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
VALIDATION_DIR = ROOT / "data" / "validation"
PROCESSED_DIR = ROOT / "data" / "processed"
INTERNAL_DIR = ROOT / "data" / "internal"  # never committed, archived or displayed
ARCHIVE_DIR = ROOT / "data" / "archive"
MANIFEST = ROOT / "data" / "raw_manifest.csv"


def load(name: str) -> dict:
    """One file of config/, by its name without .yaml."""
    return yaml.safe_load((ROOT / "config" / f"{name}.yaml").read_text(encoding="utf-8"))
