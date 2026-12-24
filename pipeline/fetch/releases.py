"""`make raw`: downloads the public raw files from this project's GitHub releases, so that anyone can
recompute and check the site's numbers without an API key.

data/raw_manifest.csv lists every file, the release that holds it and its SHA-256. A file whose SHA-256
differs is not written, and the command fails. By default only the newest copy of each file is taken, which is
what the calculations read; `make raw ALL=1` takes every copy. A file already in data/raw is never replaced.
"""

import argparse
import hashlib
import os
import re
import sys
import tarfile
from pathlib import Path

import requests

from pipeline import config
from pipeline.archive import allowed, read_manifest
from pipeline.fetch.common import FetchError

_NAME = re.compile(r"^(?P<stem>.+?)(?:_r(?P<revision>\d+))?(?P<suffix>\.\w+)$")


def age(row: dict) -> tuple:
    """Sorts copies of a file from oldest to newest: by day, by the run that made the release, by copy of that
    day."""
    run = re.fullmatch(r"raw-(\d+)-(\d+)", row["release"])
    revision = _NAME.match(Path(row["file"]).name)["revision"]
    return row["retrieved"], *(map(int, run.groups()) if run else (0, 0)), int(revision or 1)


def wanted(rows: list[dict], everything: bool = False) -> list[dict]:
    """The newest copy of each file, or every copy. Of two copies with the same path, the newer."""
    newest = {}
    for row in sorted(rows, key=age):
        name = _NAME.match(Path(row["file"]).name)
        newest[row["file"] if everything else (row["source"], name["stem"], name["suffix"])] = row
    return list(newest.values())


def download(repository: str, release: str, folder: Path) -> Path:
    """The archive of one release, kept in data/archive."""
    path = folder / f"{release}.tar.gz"
    if path.exists():
        return path
    folder.mkdir(parents=True, exist_ok=True)
    url = f"{repository}/releases/download/{release}/{release}.tar.gz"
    partial = path.with_suffix(".part")
    try:
        with requests.get(url, stream=True, timeout=120) as response:
            if response.status_code != 200:
                raise FetchError(f"{url}: HTTP {response.status_code}")
            with partial.open("wb") as handle:
                for block in response.iter_content(1 << 20):
                    handle.write(block)
    except requests.RequestException as exc:
        raise FetchError(f"{url}: {exc}") from None
    partial.replace(path)
    return path


def unpack(archive: Path, rows: list[dict], raw: Path) -> tuple[int, list[str]]:
    """Writes the files of `rows` that are not in `raw` yet: (how many are there and correct, problems)."""
    good, problems = 0, []
    with tarfile.open(archive) as tar:
        members = {m.name: m for m in tar if m.isfile()}
        for row in rows:
            target, member = raw / row["file"], members.get(row["file"])
            if target.exists():
                if hashlib.sha256(target.read_bytes()).hexdigest() == row["sha256"]:
                    good += 1
                else:
                    problems.append(
                        f"{row['file']}: the copy already in data/raw is another one, and is kept"
                    )
                continue
            body = tar.extractfile(member).read() if member else None
            if body is None or hashlib.sha256(body).hexdigest() != row["sha256"]:
                problems.append(
                    f"{row['file']}: "
                    + (
                        "not in the release"
                        if body is None
                        else "its SHA-256 is not the one in data/raw_manifest.csv"
                    )
                )
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(body)
            beside = str(Path(row["file"]).with_suffix(".meta"))  # when and how it was downloaded
            for path, item in ((target, member), (target.with_suffix(".meta"), members.get(beside))):
                if item is None:
                    continue
                if path != target:
                    path.write_bytes(tar.extractfile(item).read())
                os.utime(path, (item.mtime, item.mtime))  # the day shown for a file with no .meta
            good += 1
    return good, problems


def left_out(sources: dict) -> list[str]:
    """The publishers whose raw files are not in the releases."""
    public = allowed(sources)
    every = [s for part in ("external", "labor_external", "activity_external") for s in sources[part]]
    return sorted({f"{s['publisher']} ({s['id']})" for s in every if s["id"] not in public})


def main() -> int:
    """Downloads, checks and unpacks; returns 1 if a file is missing or is not the one listed."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="every copy of every file, not only the newest")
    args = parser.parse_args()
    rows = wanted(list(read_manifest(config.MANIFEST).values()), args.all)
    repository, good, problems = config.load("page")["repository"], 0, []
    for release in sorted({row["release"] for row in rows}):
        print(f"{release}: downloading and checking", flush=True)
        try:
            archive = download(repository, release, config.ARCHIVE_DIR)
        except FetchError as exc:
            problems.append(str(exc))
            continue
        found, wrong = unpack(archive, [row for row in rows if row["release"] == release], config.RAW_DIR)
        good, problems = good + found, problems + wrong
    print(f"{good} of {len(rows)} files are in data/raw with the SHA-256 of data/raw_manifest.csv")
    print(
        "Not in the releases, because we may not pass these files on: "
        + ", ".join(left_out(config.load("sources")))
        + "."
    )
    print(
        "For these, the last values published on the site are used (data/processed). Next: make "
        "validate, or make recompute."
    )
    for problem in problems:
        print(f"PROBLEM  {problem}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
