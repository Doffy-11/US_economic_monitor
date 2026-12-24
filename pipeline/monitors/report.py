"""The report of a monitor's checks: a file in data/validation, and lines on the screen."""

import json
import sys
from datetime import datetime

from pipeline import config

GOOD = ("pass", "skipped")  # a comparison is skipped when the other publisher's site is down


def passed(checks: list[dict]) -> bool:
    """Whether every check passed, so that the monitor may export."""
    return all(c["status"] in GOOD for c in checks)


def lines(check: dict) -> list[str]:
    """What one check says: its result, each problem and the largest gaps found."""
    counted = f" ({check['compared']} compared)" if isinstance(check.get("compared"), int) else ""
    out = [f"{check['status'].upper():4}  {check['check']}{counted}"]
    out += [f"        {problem}" for problem in check.get("problems", [])]
    out += [f"        {i['status']:4}  {i['index']} (as of {i['as_of']})" for i in check.get("indexes", [])]
    for t in check.get("targets", []):
        out.append(f"        {t['status']:4}  {t['id']:16} {t.get('counts') or t.get('reason')}")
    for name, sizes in check.get("gaps_pp", {}).items():
        largest = ", ".join(f"{h} {g['largest_absolute']}" for h, g in sizes.items())
        out.append(f"        largest gap, {name}: {largest}")
    if "gaps" in check:
        out.append("        largest gaps: " + ", ".join(f"{k} {v:g}" for k, v in check["gaps"].items()))
    return out


def save(checks: list[dict], inputs: list[dict], now: datetime, monitor: str = "", **more) -> None:
    """Writes the report, one file a run, never replaced, and prints it."""
    config.VALIDATION_DIR.mkdir(parents=True, exist_ok=True)
    path = config.VALIDATION_DIR / f"{now:%Y-%m-%dT%H%M%S}Z{monitor and '-' + monitor}.json"
    report = {
        "run_at": now.isoformat(timespec="seconds"),
        "status": "pass" if passed(checks) else "fail",
        **more,
        "inputs": inputs,
        "checks": checks,
    }
    with path.open("x", encoding="utf-8") as handle:
        handle.write(json.dumps(report, indent=2) + "\n")
    for check in checks:
        print("\n".join(lines(check)))
    print(f"report: {path.relative_to(config.ROOT)}")


def unread(outside: dict) -> None:
    """Names the outside sources whose last good data are used, and why."""
    for name, source in outside["sources"].items():
        if source["status"] != "ok":
            print(
                f"external: {name} {source['status']} (data of {source['retrieved']}): {source['problem']}",
                file=sys.stderr,
            )
