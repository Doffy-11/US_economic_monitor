"""Check: published indexes reproduce the published 1-month and 12-month changes.

The computed change is compared unrounded with the published one-decimal figure, so the
tolerance in config/sources.yaml only has to cover rounding.

Gap rule: a change needs both of its months. If one was never published and is listed in
`known_gaps`, the change is reported as a documented gap. Nothing is filled in, and a gap
that is not listed, or a missing published figure, fails the check.
"""

import re

from pipeline.months import shift
from pipeline.validate.raw import RawData

OK = ("pass", "documented_gap")


def index_levels(data: RawData, ref: dict) -> dict[str, float | None]:
    """The published index by month."""
    if ref["source"] == "bls":
        return {m: row["value"] for m, row in data.bls.get(ref["series"], {}).items()}
    return data.bea.get(ref["table"], {}).get(ref["series"], {})


def published_changes(data: RawData, ref: dict, horizon: int) -> dict[str, float | None]:
    """The percent change over `horizon` months as the agency publishes it, by month."""
    if ref["source"] == "bls":
        rows = data.bls.get(ref["series"], {})
        return {m: row["pct_changes"].get(horizon) for m, row in rows.items()}
    return data.bea.get(ref["table"], {}).get(ref["series"], {})


def classify(now, base, published, gap_listed: bool, tolerance: float):
    """Return (status, computed, difference)."""
    if now is None or base is None:
        if published is None and gap_listed:
            return "documented_gap", None, None
        return "missing_index", None, None
    computed = (now / base - 1) * 100
    if published is None:
        return "missing_published", computed, None
    difference = computed - published
    return ("pass" if abs(difference) <= tolerance else "fail"), computed, difference


def run(data: RawData, sources: dict) -> dict:
    """Headline and core CPI and PCE over the last two years: our 1-month and 12-month changes against the
    published ones."""
    spec = sources["checks"]["published_changes"]
    targets = []
    for target in spec["targets"]:
        horizon = target["horizon"]
        levels = index_levels(data, target["index"])
        published = published_changes(data, target["published"], horizon)
        gaps = sources["known_gaps"].get(target["family"]) or {}
        if not levels:
            targets.append({"id": target["id"], "status": "fail", "reason": "no index data", "months": []})
            continue
        last = max(levels)
        months = []
        for back in range(spec["window_months"] - 1, -1, -1):
            month = shift(last, -back)
            base = shift(month, -horizon)
            status, computed, difference = classify(
                levels.get(month),
                levels.get(base),
                published.get(month),
                # the month that is missing must itself be listed
                all(m in gaps for m in (month, base) if levels.get(m) is None),
                spec["tolerance_pp"],
            )
            months.append(
                {
                    "month": month,
                    "status": status,
                    "computed": None if computed is None else round(computed, 4),
                    "published": published.get(month),
                    "difference": None if difference is None else round(difference, 4),
                }
            )
        counts: dict[str, int] = {}
        for row in months:
            counts[row["status"]] = counts.get(row["status"], 0) + 1
        good = all(row["status"] in OK for row in months) and counts.get("pass")
        targets.append(
            {
                "id": target["id"],
                "status": "pass" if good else "fail",
                "as_of": last,
                "counts": counts,
                "months": months,
            }
        )
    return {
        "check": "published_changes",
        "status": "pass" if all(t["status"] == "pass" for t in targets) else "fail",
        "window_months": spec["window_months"],
        "tolerance_pp": spec["tolerance_pp"],
        "targets": targets,
    }


MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def earlier_prints(data: RawData, sources: dict) -> list[list]:
    """CPI changes as BLS printed them earlier, where they differ from today's figures.

    BLS rows name an earlier month for comparison ("S-Jul. 2025", smallest since July 2025)
    with the change published for it at the time. Seasonal factors are revised each year, so
    the two can differ. This is for the revision log; it never affects the check.
    """
    found = []
    for target in sources["checks"]["published_changes"]["targets"]:
        if target["published"]["source"] != "bls":
            continue
        series, horizon = target["published"]["series"], target["horizon"]
        rows = data.bls.get(series, {})
        for row in rows.values():
            reference = row["aspects"].get(f"Historical reference to {horizon} month % change", "")
            printed = row["aspects"].get(f"{horizon} month % change prior to the current month", "-")
            match = re.fullmatch(r"[SL]-([A-Z][a-z]{2})[a-z]*\.? (\d{4})", reference)
            if not match or printed == "-":
                continue
            month = f"{match[2]}-{MONTHS.index(match[1]) + 1:02d}"
            today = rows.get(month, {}).get("pct_changes", {}).get(horizon)
            if today is not None and float(printed) != today:
                found.append([f"{series} {horizon}-month change", month, float(printed), today])
    return sorted(map(list, {tuple(f) for f in found}))
