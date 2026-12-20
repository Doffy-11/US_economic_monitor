"""Path to 2%: arithmetic scenarios for the 12-month core rate, not forecasts. See docs/METHODS.md.

Ahead of the latest month, the seasonally adjusted index is assumed to change at one constant
pace. Each projected month is converted to an unadjusted level with the seasonal factor
(unadjusted / adjusted) of the same calendar month a year earlier, and 12-month rates are
computed from unadjusted levels, as published. A scenario therefore starts exactly from the
published 12-month rate. PCE is published adjusted only, so its factors are 1.
"""

from pipeline.validate.published_changes import shift


def months_between(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:]) - int(a[5:])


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
    return None if f is None else adjusted[last] * (1 + pace) ** months_between(last, month) * f


def scenario(adjusted: dict, plain: dict, last: str, pace: float, horizon: int) -> list[tuple[str, float | None]]:
    """12-month rate, in percent, for each of the next `horizon` months at a constant pace."""
    out = []
    for h in range(1, horizon + 1):
        month = shift(last, h)
        now, then = level(adjusted, plain, last, pace, month), level(adjusted, plain, last, pace, shift(month, -12))
        out.append((month, None if now is None or then is None else (now / then - 1) * 100))
    return out


def required(adjusted: dict, plain: dict, last: str, target: str, goal: float) -> float | None:
    """Constant monthly pace (fraction) that puts the 12-month rate at the goal in `target`.
    Negative when prices would have to fall."""
    h = months_between(last, target)
    if h <= 0:
        return None
    if h >= 12:  # the window then holds only scenario months
        return (1 + goal / 100) ** (1 / 12) - 1
    base, f = plain.get(shift(target, -12)), factor(adjusted, plain, target)
    if base is None or f is None:
        return None
    return ((1 + goal / 100) * base / (adjusted[last] * f)) ** (1 / h) - 1


def compute(data, categories: dict, page: dict) -> dict:
    goal, spec, out = page["goal_percent"], page["path"], {}
    for family in ("cpi", "pce"):
        core = categories[family]["aggregates"]["core"]
        if family == "cpi":
            adjusted = {m: r["value"] for m, r in data.bls[core["sa"]].items()}
            plain = {m: r["value"] for m, r in data.bls[core["nsa"]].items()}
        else:
            adjusted = plain = data.bea["U20404"][core["price"]]
        adjusted = {m: v for m, v in adjusted.items() if v is not None}
        plain = {m: v for m, v in plain.items() if v is not None}
        last = max(adjusted)
        recent = (adjusted[last] / adjusted[shift(last, -3)]) ** (1 / 3) - 1
        year = (adjusted[last] / adjusted[shift(last, -12)]) ** (1 / 12) - 1
        steady = (1 + goal / 100) ** (1 / 12) - 1

        def change(month):
            now, then = adjusted.get(month), adjusted.get(shift(month, -1))
            return None if now is None or then is None else (now / then - 1) * 100

        def published_rate(month):
            now, then = plain.get(month), plain.get(shift(month, -12))
            return None if now is None or then is None else (now / then - 1) * 100

        horizon = max(spec["scenario_months"], *spec["horizons_months"])
        targets = [(h, shift(last, h)) for h in spec["horizons_months"]]
        out[f"{family}_core"] = {
            "family": family, "as_of": last, "adjusted": adjusted, "plain": plain,
            "rate_now": published_rate(last),
            "history": [(m, published_rate(m)) for m in (shift(last, -k) for k in range(spec["history_months"] - 1, -1, -1))],
            # The change dropping out in month t+h is the change of month t+h-12.
            "leaving": [(shift(last, h), shift(last, h - 12), change(shift(last, h - 12))) for h in range(1, 13)],
            "paces": {"recent": recent, "year": year, "goal": steady},
            "scenarios": {k: scenario(adjusted, plain, last, p, horizon) for k, p in (("recent", recent), ("goal", steady))},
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
    return {"check": "path", "status": "fail" if problems else "pass", "problems": problems,
            "largest_drift": {k: round(v, 4) for k, v in worst.items()}}
