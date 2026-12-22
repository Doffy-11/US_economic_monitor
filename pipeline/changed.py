"""`python -m pipeline.changed`: did this run change any data, apart from its own stamps?

Every export writes the time it ran ("generated") and the retrieval date of each input
("inputs"), so the files differ from the last commit on every run. This compares the files
in data/processed and the revision log with the last commit, ignoring those two stamps.
Exit 0 and print "changed" if any data changed; exit 0 and print "unchanged" otherwise.
"""

import json
import subprocess
import sys
from pathlib import Path

from pipeline import config

STAMPS = ("generated", "inputs")


def comparable(path: str, text: str | None):
    """The content that counts: JSON without its run stamps, any other file as text."""
    if text is None or not path.endswith(".json"):
        return text
    data = json.loads(text)
    if isinstance(data, dict):
        for key in STAMPS:
            data.pop(key, None)
    return data


def committed(path: str, root: Path = config.ROOT) -> str | None:
    shown = subprocess.run(["git", "show", f"HEAD:{path}"], capture_output=True, text=True, cwd=root)
    return shown.stdout if shown.returncode == 0 else None


def git_files(*args: str, root: Path) -> list[str]:
    listed = subprocess.run(["git", "ls-files", "-z", *args, "--", "data/processed", "data/validation/revisions.csv"],
                            capture_output=True, text=True, cwd=root, check=True).stdout
    return [p for p in listed.split("\0") if p]


def changed_files(root: Path = config.ROOT) -> list[str]:
    """Files git would commit with a change in their data: tracked files, new or deleted, and
    new files that are not ignored."""
    paths = sorted(set(git_files(root=root)) | set(git_files("--others", "--exclude-standard", root=root)))
    out = []
    for path in paths:
        now = (root / path).read_text(encoding="utf-8") if (root / path).exists() else None
        if comparable(path, now) != comparable(path, committed(path, root)):
            out.append(path)
    return out


if __name__ == "__main__":
    files = changed_files()
    print("changed" if files else "unchanged")
    for f in files:
        print(f"  {f}", file=sys.stderr)
