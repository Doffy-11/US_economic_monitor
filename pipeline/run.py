"""Command line entry point: `python -m pipeline.run update|validate|outside`.

Runs each monitor on its own (pipeline/monitors/). When one fails, whatever the reason, it exports
nothing and keeps its last good data, and the others still run. The command then ends non-zero;
`data/validation/updated.txt` and `failed.txt` name the monitors that were and were not updated.
"""

import argparse
import sys
import traceback

from pipeline import config
from pipeline.export.calendar import write_calendar
from pipeline.fetch.common import FetchError, redact_all
from pipeline.monitors import MONITORS, NAMES


def run(step) -> bool:
    """One monitor's step: False when a check failed, a download failed or the code stopped."""
    try:
        return bool(step())
    except FetchError as exc:
        print(f"fetch failed: {redact_all(str(exc))}", file=sys.stderr)
    except Exception as exc:
        print_crash(type(exc), exc, exc.__traceback__)
    return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("update", "validate", "outside"))
    parser.add_argument("only", nargs="*", help="outside: the sources to download (all when none is named)")
    parser.add_argument("--refresh", action="store_true", help="ignore today's cached downloads")
    args = parser.parse_args()
    if args.only:
        sources = config.load("sources")
        unknown = set(args.only) - {s["id"] for part in ("external", "labor_external", "activity_external") for s in sources[part]}
        if unknown:
            parser.error(f"not in config/sources.yaml: {', '.join(sorted(unknown))}")
    done = {}
    for name, monitor in MONITORS.items():
        if args.command == "outside" and not hasattr(monitor, "outside"):
            continue
        print(f"== {NAMES[name]}")
        done[name] = run({
            "update": lambda m=monitor: m.update(args.refresh),
            "validate": lambda m=monitor: m.check(),
            "outside": lambda m=monitor: m.outside(args.only, args.refresh),
        }[args.command])
    dated = args.command == "validate" or run(lambda: write_calendar(config.PROCESSED_DIR))  # whichever monitors could be updated
    if args.command != "validate":
        config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
        for file, wanted in (("updated", True), ("failed", False)):
            names = [NAMES[n] for n, good in done.items() if good is wanted]
            (config.VALIDATION_DIR / f"{file}.txt").write_text("".join(f"{n}\n" for n in names), encoding="utf-8")
    failed = [NAMES[n] for n, good in done.items() if not good] + ([] if dated else ["Release calendar"])
    if failed:
        print(f"not {'passed' if args.command == 'validate' else 'updated'}: {', '.join(failed)}", file=sys.stderr)
    return 1 if failed else 0


def print_crash(kind, error, trace) -> None:
    """Tracebacks can quote URLs and responses, so keys are removed from them too."""
    print(redact_all("".join(traceback.format_exception(kind, error, trace))), file=sys.stderr)


if __name__ == "__main__":
    sys.excepthook = print_crash
    sys.exit(main())
