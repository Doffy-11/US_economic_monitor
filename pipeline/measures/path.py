"""Path to 2%: arithmetic scenarios for the 12-month core rate, not forecasts. See docs/METHODS.md.

Ahead of the latest month, the seasonally adjusted index is assumed to change at one constant
pace. Each projected month is converted to an unadjusted level with the seasonal factor
(unadjusted / adjusted) of the same calendar month a year earlier, and 12-month rates are
computed from unadjusted levels, as published. A scenario therefore starts exactly from the
published 12-month rate. PCE is published adjusted only, so its factors are 1.
"""

from pipeline.months import between, shift


def yearly(pace: float) -> float:
    """Monthly change (fraction) to an annualized percent."""
    return ((1 + pace) ** 12 - 1) * 100


def factor(adjusted: dict, plain: dict, month: str) -> float | None:
    """Seasonal factor for a future month: the latest same calendar month with both levels."""
    for back in (12, 24):
        m = shift(month, -back)
        if adjusted.get(m) and plain.get(m):
            return plain[m] / adjusted[m]
    return None


def level(adjusted: dict, plain: dict, last: str, pace: float, month: str) -> float | None:
    """Unadjusted level: published up to `last`, projected after it."""
    if month <= last:
        return plain.get(month)
    f = factor(adjusted, plain, month)
    return None if f is None else adjusted[last] * (1 + pace) ** between(last, month) * f


def scenario(
    adjusted: dict, plain: dict, last: str, pace: float, horizon: int
) -> list[tuple[str, float | None]]:
    """12-month rate, in percent, for each of the next `horizon` months at a constant pace."""
    out = []
    for h in range(1, horizon + 1):
        month = shift(last, h)
        now, then = (
            level(adjusted, plain, last, pace, month),
            level(adjusted, plain, last, pace, shift(month, -12)),
        )
        out.append((month, None if now is None or then is None else (now / then - 1) * 100))
    return out


def required(adjusted: dict, plain: dict, last: str, target: str, goal: float) -> float | None:
    """Constant monthly pace (fraction) that puts the 12-month rate at the goal in `target`.
    Negative when prices would have to fall."""
    h = between(last, target)
    if h <= 0:
        return None
    if h >= 12:  # the window then holds only scenario months
        return (1 + goal / 100) ** (1 / 12) - 1
    base, f = plain.get(shift(target, -12)), factor(adjusted, plain, target)
    if base is None or f is None:
        return None
    return ((1 + goal / 100) * base / (adjusted[last] * f)) ** (1 / h) - 1


def core_index(data, index: dict, family: str) -> tuple[dict, dict]:
    """The core price index: seasonally adjusted, and as the 12-month rate is published (unadjusted for the
    CPI)."""
    core = index["aggregates"]["core"]
    if family == "cpi":
        adjusted, plain = ({m: r["value"] for m, r in data.bls[core[k]].items()} for k in ("sa", "nsa"))
    else:
        adjusted = plain = data.bea["U20404"][core["price"]]
    return tuple({m: v for m, v in levels.items() if v is not None} for levels in (adjusted, plain))


def percent_change(levels: dict, month: str, back: int) -> float | None:
    """Percent change of an index over `back` months."""
    now, then = levels.get(month), levels.get(shift(month, -back))
    return None if now is None or then is None else (now / then - 1) * 100


def compute(data, categories: dict, page: dict) -> dict:
    """For core CPI and core PCE: the 12-month rate so far, where it goes at a constant monthly pace (that of
    the last three months, or the one that compounds to the goal), and the pace that reaches the goal in 3, 6
    and 9 months."""
    goal, spec, out = page["goal_percent"], page["path"], {}
    for family in ("cpi", "pce"):
        adjusted, plain = core_index(data, categories[family], family)
        last = max(adjusted)
        recent = (adjusted[last] / adjusted[shift(last, -3)]) ** (1 / 3) - 1
        year = (adjusted[last] / adjusted[shift(last, -12)]) ** (1 / 12) - 1
        steady = (1 + goal / 100) ** (1 / 12) - 1
        horizon = max(spec["scenario_months"], *spec["horizons_months"])
        history = [shift(last, -k) for k in range(spec["history_months"] - 1, -1, -1)]
        targets = [(h, shift(last, h)) for h in spec["horizons_months"]]
        out[f"{family}_core"] = {
            "family": family,
            "as_of": last,
            "adjusted": adjusted,
            "plain": plain,
            "rate_now": percent_change(plain, last, 12),
            "history": [(m, percent_change(plain, m, 12)) for m in history],
            # The change dropping out in month t+h is the change of month t+h-12.
            "leaving": [
                (shift(last, h), shift(last, h - 12), percent_change(adjusted, shift(last, h - 12), 1))
                for h in range(1, 13)
            ],
            "paces": {"recent": recent, "year": year, "goal": steady},
            "scenarios": {
                k: scenario(adjusted, plain, last, p, horizon)
                for k, p in (("recent", recent), ("goal", steady))
            },
            "required": [(t, h, required(adjusted, plain, last, t, goal)) for h, t in targets],
        }
    return out


def check(result: dict, sources: dict, page: dict) -> dict:
    """Adjusted and published 12-month rates stay close (drift), and each pace solves its target."""
    spec, problems, worst = sources["checks"]["path"], [], {}
    for key, r in result.items():
        adjusted, plain, last, family = r["adjusted"], r["plain"], r["as_of"], r["family"]
        for k in range(spec["window_months"]):
            month, base = shift(last, -k), shift(last, -k - 12)
            if None in (adjusted.get(month), adjusted.get(base), plain.get(month), plain.get(base)):
                continue
            gap = (adjusted[month] / adjusted[base] - plain[month] / plain[base]) * 100
            worst[family] = max(worst.get(family, 0.0), abs(gap))
            if abs(gap) > spec["tolerance_pp"]:
                problems.append(f"{key} {month}: adjusted 12-month rate {gap:+.3f} points from published")
        for target, h, pace in r["required"]:
            if pace is None:
                problems.append(f"{key}: no pace for {target}")
                continue
            reached = dict(scenario(adjusted, plain, last, pace, h))[target]
            if abs(reached - page["goal_percent"]) > 1e-9:
                problems.append(f"{key}: pace for {target} gives {reached}")
    return {
        "check": "path",
        "status": "fail" if problems else "pass",
        "problems": problems,
        "largest_drift": {k: round(v, 4) for k, v in worst.items()},
    }
