"""`make archive`: packs new raw downloads for a GitHub Release and lists them in the manifest.

Raw files are not in git. data/raw_manifest.csv records each archived file and its SHA-256, so
a release asset can be checked against the repository.
"""

import csv
import hashlib
import sys
import tarfile
from datetime import UTC, datetime
from pathlib import Path

from pipeline import config
from pipeline.export.processed import to_csv, write

FIELDS = ["file", "source", "retrieved", "sha256"]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_manifest(path: Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    with path.open(encoding="utf-8", newline="") as handle:
        return {row["file"]: row for row in csv.DictReader(handle)}


def build(raw: Path, manifest: Path, out: Path, name: str) -> Path | None:
    known, new = read_manifest(manifest), []
    # BLS and BEA responses (.json, with a .meta sidecar) and the Bank and Treasury files as received
    for path in sorted(p for p in raw.glob("*/*/*") if p.is_file() and p.suffix != ".meta" and not p.name.startswith(".")):
        relative = path.relative_to(raw).as_posix()
        source, day, _ = relative.split("/")
        digest = sha256(path)
        if relative in known:
            if known[relative]["sha256"] != digest:
                raise SystemExit(f"{relative} was changed after it was archived")
            continue
        known[relative] = {"file": relative, "source": source, "retrieved": day, "sha256": digest}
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
    made = build(config.RAW_DIR, config.MANIFEST, config.ARCHIVE_DIR, tag)
    print(made.relative_to(config.ROOT) if made else "nothing new to archive")
