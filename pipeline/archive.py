"""`make archive`: packs new raw downloads for a GitHub Release and lists them in the manifest.

Raw files are not in git. data/raw_manifest.csv records each archived file, its SHA-256 and the release that
holds it, so `make raw` (pipeline/fetch/releases.py) can download it and check it. A release is public: only
the files of sources whose licence says `raw_archive: true` (BLS, BEA, the Census Bureau, the Treasury, the
Federal Reserve Board) go in it, and any other source, a new one included, stays out."""

import csv
import hashlib
import json
import sys
import tarfile
from datetime import UTC, datetime
from pathlib import Path

from pipeline import config
from pipeline.export.files import to_csv, write

FIELDS = ["file", "source", "retrieved", "sha256", "release"]


def sha256(path: Path) -> str:
    """The SHA-256 of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_manifest(path: Path) -> dict[tuple[str, str], dict]:
    """{(file, sha256): row}. Two computers can each download a file of the same name on one day."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        return {(row["file"], row["sha256"]): row for row in csv.DictReader(handle)}


def allowed(sources: dict) -> set[str]:
    """The sources whose raw files may be made public: works of the US government."""
    licences = {
        "bls": "bls",
        "bls_labor": "bls",
        "bea": "bea",
        "bls_activity": "bls",
        "bea_activity": "bea",
    } | {
        s["id"]: s["licence"]
        for part in ("external", "labor_external", "activity_external")
        for s in sources.get(part, [])
    }
    return {
        source
        for source, licence in licences.items()
        if sources["licences"][licence].get("raw_archive") is True
    }


def edited(path: Path, digest: str) -> bool:
    """Whether a raw file differs from what was downloaded, as recorded beside it."""
    meta = path.with_suffix(".meta")
    return meta.exists() and json.loads(meta.read_text(encoding="utf-8")).get("sha256", digest) != digest


def build(raw: Path, manifest: Path, out: Path, name: str, sources: set[str]) -> Path | None:
    """Packs the raw files the manifest does not list yet into one archive, and lists them with their SHA-256
    and the
        release `name`. None when there is nothing new. Stops if a file differs from what was downloaded."""
    known, new = read_manifest(manifest), []
    # responses as received, each with a .meta sidecar
    for path in sorted(
        p for p in raw.glob("*/*/*") if p.is_file() and p.suffix != ".meta" and not p.name.startswith(".")
    ):
        relative = path.relative_to(raw).as_posix()
        source, day, _ = relative.split("/")
        if source not in sources:
            continue
        digest = sha256(path)
        if edited(path, digest):
            raise SystemExit(f"{relative} was changed after it was downloaded")
        if (relative, digest) in known:
            continue
        known[relative, digest] = {
            "file": relative,
            "source": source,
            "retrieved": day,
            "sha256": digest,
            "release": name,
        }
        new.append(path)
    if not new:
        return None
    out.mkdir(parents=True, exist_ok=True)
    archive = out / f"{name}.tar.gz"
    with tarfile.open(archive, "x:gz") as tar:
        for path in new:
            for item in (path, path.with_suffix(".meta")):
                if item.exists():
                    tar.add(item, arcname=item.relative_to(raw).as_posix())
    write(manifest, to_csv(FIELDS, [[row[f] for f in FIELDS] for _, row in sorted(known.items())]))
    return archive


if __name__ == "__main__":
    tag = sys.argv[1] if len(sys.argv) > 1 else f"raw-{datetime.now(UTC):%Y-%m-%dT%H%M%SZ}"
    made = build(config.RAW_DIR, config.MANIFEST, config.ARCHIVE_DIR, tag, allowed(config.load("sources")))
    print(made.relative_to(config.ROOT) if made else "nothing new to archive")
