"""`python -m pipeline.summary`: the one line that ends every run of the update on GitHub, in its summary:
what was saved and published, "Nothing new", or what failed. It reads the results of the jobs from the
environment (.github/workflows/update.yml) and exits non-zero when something that should have been saved or
published was not, so that a green tick never hides it."""

import json
import os
import sys
from datetime import datetime
from pathlib import Path

from pipeline import config, due


def line(jobs: dict, missing: list[str], unread: list[str]) -> tuple[str, bool]:
    """(the sentence, whether all is well). `jobs`: plan, update and publish are results of jobs as GitHub
    gives them ("success", "failure", "cancelled", "skipped"); run, commit and to_publish are "true" or
    "false"; failed names the monitors that were not updated. `missing`: releases that are out and not in our
    data; `unread`: outside sources."""
    if jobs["plan"] != "success":
        return (
            "Failed before any download: the release calendar was not read. Nothing was saved or published.",
            False,
        )
    said, good = [], True
    if jobs["update"] == "skipped":
        said.append("Nothing new: no release is due that is not already in the data.")
    elif jobs["update"] != "success":
        said.append("Failed: the update stopped before its end. The site keeps its last good data.")
        good = False
    elif jobs["publish"] == "success":
        said.append(
            "New data saved and published."
            if jobs["commit"] == "true"
            else "Nothing new in the data; the site was behind them and was published again."
        )
    elif jobs["to_publish"] == "true" and jobs["publish"] == "skipped":
        said.append("New data saved on this branch; only main is published.")
    elif jobs["to_publish"] == "true":
        said.append(
            ("New data saved, but" if jobs["commit"] == "true" else "Nothing new, and")
            + " publishing the site failed. The next run tries again."
        )
        good = False
    elif jobs["commit"] == "true":
        said.append("Saved, not published: no number changed, only whether a source could be read.")
    else:
        said.append("Nothing new: everything was downloaded and no number changed.")
    if jobs["failed"]:
        said.append(f"Not updated, last good data kept: {jobs['failed']}.")
        good = False
    if missing:
        said.append(f"Out and not in the data yet: {', '.join(missing)}. The next run tries again.")
        good = False
    if unread:
        said.append(f"Outside sources not read, last good data kept: {', '.join(unread)}.")
    return " ".join(said), good


def not_read(folder: Path) -> list[str]:
    """The outside sources whose last download failed."""
    found = []
    for path in sorted([*folder.glob("**/external.json"), *folder.glob("**/display_only.json")]):
        found += [
            name
            for name, s in json.loads(path.read_text(encoding="utf-8"))["sources"].items()
            if s["status"] != "ok"
        ]
    return found


def main() -> int:
    """Prints the line; returns 1 when something was not saved or published that should have been."""
    jobs = {
        name: os.environ.get(name.upper(), "")
        for name in ("plan", "update", "publish", "commit", "to_publish", "failed")
    }
    at = os.environ.get("AT")
    missing = (
        due.missing(
            config.load("release_calendar"), due.published(config.PROCESSED_DIR), datetime.fromisoformat(at)
        )
        if at
        else []
    )
    text, good = line(jobs, missing, not_read(config.PROCESSED_DIR))
    print(text)
    return 0 if good else 1


if __name__ == "__main__":
    sys.exit(main())
