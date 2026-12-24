"""`python -m pipeline.changed`: what did this run change, apart from its own stamps?

Every export writes the time it ran and the retrieval date of each input, so the files differ
from the last commit on every run. This compares data/processed and the revision log with the
last commit and prints lines for GitHub Actions:

    commit=true|false    something changed: data, or a source that stopped or started being readable
    publish=true|false   a number or a month changed, or the site online lacks an earlier change, so it is
        built again
    agencies=true|false  BLS, BEA or Census data changed, so their raw files are archived

and writes the names of the changed files, one a line, to the file named as argument.
"""

import json
import re
import subprocess
import sys
import time
from pathlib import Path

from pipeline import config
from pipeline.fetch.common import FetchError, http

STAMPS = {"generated", "inputs", "retrieved", "problem"}  # differ on every run
STATE = {"status", "failing_since"}  # whether a source could be read
TABLE = "data/processed/pce_alternatives.json"
DATED = {
    "data/processed/release.json",
    "data/processed/rates.json",
    "data/processed/labor/release.json",
    "data/processed/activity/release.json",
    "data/processed/calendar.json",
}  # the retrieval dates the pages show
NOISE = 1e-7  # exports have eight decimals; two computers can differ in the last


def strip(data, ignored: set):
    """The data without the fields named in `ignored`, at any depth."""
    if isinstance(data, dict):
        return {k: strip(v, ignored) for k, v in data.items() if k not in ignored}
    return [strip(v, ignored) for v in data] if isinstance(data, list) else data


def comparable(path: str, text: str | None, numbers_only: bool = False):
    """The content that counts: JSON without its run stamps (and, for `numbers_only`, without the
    state of the sources), any other file as text without retrieval dates."""
    if text is None:
        return None
    if path.endswith(".json"):
        return strip(json.loads(text), STAMPS | STATE if numbers_only else STAMPS)
    return re.sub(r"retrieved \d{4}-\d\d-\d\d", "retrieved", text)


def same(a, b) -> bool:
    """Whether two exports hold the same data; numbers closer than NOISE are the same."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(v, b[k]) for k, v in a.items())
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same, a, b))
    if isinstance(a, str) and isinstance(b, str) and a != b:  # a CSV, or a number written in one
        for mark in ("\n", ","):
            if mark in a or mark in b:
                return same(a.split(mark), b.split(mark))
        try:
            return abs(float(a) - float(b)) < NOISE
        except ValueError:
            return False
    numbers = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (a, b))
    return abs(a - b) < NOISE if numbers else a == b


def committed(path: str, root: Path = config.ROOT) -> str | None:
    """A file as of the last commit; None if it is not there."""
    shown = subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, text=True, cwd=root)
    return shown.stdout if shown.returncode == 0 else None


def git_files(*args: str, root: Path) -> list[str]:
    """The exported files that git lists with these options."""
    listed = subprocess.run(
        ["git", "ls-files", "-z", *args, "--", "data/processed", "data/validation/revisions.csv"],
        capture_output=True,
        text=True,
        cwd=root,
        check=True,
    ).stdout
    return [p for p in listed.split("\0") if p]


def changed_files(root: Path = config.ROOT, numbers_only: bool = False) -> list[str]:
    """Files git would commit with a change in their data: tracked files, new or deleted, and
    new files that are not ignored."""
    paths = sorted(set(git_files(root=root)) | set(git_files("--others", "--exclude-standard", root=root)))
    out = []
    for path in paths:
        now = (root / path).read_text(encoding="utf-8") if (root / path).exists() else None
        if not same(
            comparable(path, now, numbers_only), comparable(path, committed(path, root), numbers_only)
        ):
            out.append(path)
    return out


# files the site serves as they are in data/processed: the latest value of every measure of each monitor
SERVED = {
    "pce-alternatives.csv": "pce_alternatives.csv",
    "labor-measures.csv": "labor/measures.csv",
    "activity-measures.csv": "activity/measures.csv",
}


def behind(folder: Path = config.PROCESSED_DIR, site: str = "") -> bool:
    """Whether the site online shows other numbers than `folder`: a run saved them, and publishing failed
    after that. A site that does not answer is not known to be behind."""
    for name, file in SERVED.items():
        try:
            online = http(
                "GET", f"{site or address()}data/{name}", params={"at": int(time.time())}, retries=2
            ).decode()
        except FetchError as exc:
            print(f"the site could not be read: {exc}", file=sys.stderr)
            continue
        if not same(comparable(file, online), comparable(file, (folder / file).read_text(encoding="utf-8"))):
            return True
    return False


def address() -> str:
    """The site's address: the custom domain of config/page.yaml, or the one GitHub Pages gives the
    repository."""
    page = config.load("page")
    owner, name = page["repository"].rstrip("/").split("/")[-2:]
    return f"https://{page['domain']}/" if page["domain"] else f"https://{owner.lower()}.github.io/{name}/"


def own_rows(text: str | None) -> dict:
    """The comparison table's rows from BLS and BEA data (PPI, import and GDP prices among them);
    a row of an outside source carries its publisher's credit."""
    groups = json.loads(text)["groups"] if text else []
    return {
        r["id"]: r["rate"] | {"as_of": r["as_of"]} for g in groups for r in g["rows"] if not r.get("credit")
    }


def agencies(numbers: list[str], root: Path = config.ROOT) -> bool:
    """Whether data of BLS, BEA or the Census Bureau changed, so that the raw files behind them are
    published."""
    if {
        "data/processed/indexes.csv",
        "data/processed/labor/series.csv",
        "data/processed/activity/series.csv",
    } & set(numbers):
        return True
    return TABLE in numbers and own_rows((root / TABLE).read_text(encoding="utf-8")) != own_rows(
        committed(TABLE, root)
    )


if __name__ == "__main__":
    files, numbers = changed_files(), changed_files(numbers_only=True)
    for name, value in {
        "commit": bool(files),
        "publish": bool(numbers) or behind(),
        "agencies": agencies(numbers),
    }.items():
        print(f"{name}={str(value).lower()}")
    if len(sys.argv) > 1:
        names = sorted({*files, *DATED}) if files else []
        Path(sys.argv[1]).write_text("".join(f"{f}\n" for f in names), encoding="utf-8")
    for f in files:
        print(f"  {f}", file=sys.stderr)
