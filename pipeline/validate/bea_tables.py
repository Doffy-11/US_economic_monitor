"""Check on BEA's tables as downloaded: no month or quarter is missing inside a series, and no price or
quantity index jumps as a slipped decimal would make it (config/sources.yaml, `checks.bea_tables`). BEA
publishes no change beside its most detailed prices, so nothing else would catch either."""

from math import log

WINDOW = 24  # the last periods looked at for a jump; the widest step before them is what is usual


def after(period: str) -> str:
    """The next month ("2026-11") or quarter ("2026Q3")."""
    size, mark = (4, "Q") if "Q" in period else (12, "-")
    year, number = map(int, period.split(mark))
    year, number = (year + 1, 1) if number == size else (year, number + 1)
    return f"{year}Q{number}" if mark == "Q" else f"{year}-{number:02d}"


def missing(values: dict[str, float | None]) -> list[str]:
    """The periods between the first and the last value that have none."""
    known = sorted(p for p, v in values.items() if v is not None)
    out, period = [], known[0] if known else ""
    while known and period < known[-1]:
        if values.get(period) is None:
            out.append(period)
        period = after(period)
    return out


def jump(values: dict[str, float | None], largest: float) -> str | None:
    """The first of the last periods whose change is over `largest` times the widest one before them, in
    either direction."""
    known = [(p, v) for p, v in sorted(values.items()) if v is not None]
    if any(v <= 0 for _, v in known):
        return known[-1][0] if known[-1][1] <= 0 else None  # an index is above zero
    steps = [(p, abs(log(v / before))) for (_, before), (p, v) in zip(known, known[1:])]
    usual = max((size for _, size in steps[:-WINDOW]), default=0)
    if len(steps) < 2 * WINDOW or not usual:
        return None  # too short to say what is usual
    return next((p for p, size in steps[-WINDOW:] if size > largest * usual), None)


def check(tables: dict[str, dict], limits: dict) -> dict:
    """`tables`: {table: {series: {period: value}}}."""
    problems = []
    for table, rows in tables.items():
        problems += [
            f"{table} {series}: no value for {', '.join(gone[:3])}"
            for series, values in rows.items()
            if (gone := missing(values))
        ]
        if table in limits["indexes"]:
            problems += [
                (
                    f"{table} {series}: the change in {period} is over {limits['largest_step']} times the "
                    "widest one before"
                )
                for series, values in rows.items()
                if (period := jump(values, limits["largest_step"]))
            ]
    return {
        "check": "BEA tables",
        "status": "fail" if problems else "pass",
        "problems": problems[:10],
        "compared": sum(map(len, tables.values())),
    }
