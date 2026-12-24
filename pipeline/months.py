"""Months written "2026-11", the form every monitor uses. A quarter is written as its last month."""


def shift(month: str, by: int) -> str:
    """The month `by` months later, or earlier when `by` is negative."""
    total = int(month[:4]) * 12 + int(month[5:7]) - 1 + by
    return f"{total // 12:04d}-{total % 12 + 1:02d}"


def span(first: str, last: str, step: int = 1) -> list[str]:
    """Every month from the first to the last; with a step of 3, every quarter."""
    out = [first]
    while out[-1] < last:
        out.append(shift(out[-1], step))
    return out


def between(first: str, last: str) -> int:
    """How many months the last is after the first."""
    return (int(last[:4]) - int(first[:4])) * 12 + int(last[5:7]) - int(first[5:7])
