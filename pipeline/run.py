"""Command line entry point: `python -m pipeline.run update|validate|outside|recompute`.

Runs each monitor on its own (pipeline/monitors/). When one fails, whatever the reason, it exports nothing and
keeps its last good data, and the others still run. The command then ends non-zero;
`data/validation/updated.txt` and `failed.txt` name the monitors that were and were not updated, the second
with the reason. `recompute` checks and exports from the files already in data/raw, then names what differs
from the last commit."""

import argparse
import sys
import traceback

from pipeline import changed, config
from pipeline.export.calendar import write_calendar
from pipeline.fetch.common import FetchError, redact_all
from pipeline.monitors import MONITORS, NAMES


def run(step) -> str:
    """One monitor's step: "" when it went well, or in a few words why it did not."""
    try:
        return "" if step() else "a check failed"
    except FetchError as exc:
        print(f"fetch failed: {redact_all(str(exc))}", file=sys.stderr)
        return " ".join(redact_all(str(exc)).split())[:160]
    except Exception as exc:  # noqa: BLE001 - whatever stops one monitor, the others still run
        print_crash(type(exc), exc, exc.__traceback__)
        return f"the code stopped ({type(exc).__name__})"


def without_raw(monitors: dict) -> list[str]:
    """The folders of BLS and BEA files that are empty here."""
    return [
        f"data/raw/{store}"
        for monitor in monitors.values()
        for store in getattr(monitor, "STORES", ())
        if not any((config.RAW_DIR / store).glob("*/*.json"))
    ]


def main() -> int:
    """Runs the command on every monitor, says how each went, and returns 0 when all went well."""
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("update", "validate", "outside", "recompute"))
    parser.add_argument("only", nargs="*", help="outside: the sources to download (all when none is named)")
    parser.add_argument("--refresh", action="store_true", help="ignore today's cached downloads")
    args = parser.parse_args()
    if args.only:
        sources = config.load("sources")
        unknown = set(args.only) - {
            s["id"] for part in ("external", "labor_external", "activity_external") for s in sources[part]
        }
        if unknown:
            parser.error(f"not in config/sources.yaml: {', '.join(sorted(unknown))}")
    if args.command != "update" and (empty := without_raw(MONITORS)):
        print(
            f"There is no raw data to work from: nothing in {', '.join(empty)}.\n"
            "  make raw      downloads the public raw files from this project's GitHub releases; "
            "no API key is needed\n"
            "  make update   downloads today's data from the publishers, "
            "with BLS_API_KEY and BEA_API_KEY set",
            file=sys.stderr,
        )
        return 1
    problems = {}
    for name, monitor in MONITORS.items():
        if args.command == "outside" and not hasattr(monitor, "outside"):
            continue
        print(f"== {NAMES[name]}")
        problems[name] = run(
            {
                "update": lambda m=monitor: m.update(args.refresh),
                "validate": lambda m=monitor: m.check(),
                "outside": lambda m=monitor: m.outside(args.only, args.refresh),
                "recompute": lambda m=monitor: m.recompute(),
            }[args.command]
        )
    updated = [NAMES[n] for n, problem in problems.items() if not problem]
    failed = [(NAMES[n], problem) for n, problem in problems.items() if problem]
    if args.command != "validate":
        # whichever monitors could be updated
        if problem := run(lambda: write_calendar(config.PROCESSED_DIR)):
            failed.append(("Release calendar", problem))
        config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
        (config.VALIDATION_DIR / "updated.txt").write_text(
            "".join(f"{name}\n" for name in updated), encoding="utf-8"
        )
        (config.VALIDATION_DIR / "failed.txt").write_text(
            "".join(f"{name} ({why})\n" for name, why in failed), encoding="utf-8"
        )
    if failed:
        print(
            (
                f"not {'passed' if args.command == 'validate' else 'updated'}: "
                f"{', '.join(name for name, _ in failed)}"
            ),
            file=sys.stderr,
        )
    if args.command == "recompute":
        differ = changed.changed_files(numbers_only=True)
        print(
            "The numbers that differ from the last commit are in: " + ", ".join(differ)
            if differ
            else "Every number is the one in the last commit."
        )
    return 1 if failed else 0


def print_crash(kind, error, trace) -> None:
    """Tracebacks can quote URLs and responses, so keys are removed from them too."""
    print(redact_all("".join(traceback.format_exception(kind, error, trace))), file=sys.stderr)


if __name__ == "__main__":
    sys.excepthook = print_crash
    sys.exit(main())
