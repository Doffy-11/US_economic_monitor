"""Path to 2%: arithmetic scenarios for the 12-month core rate, not forecasts. See docs/METHODS.md.

Monthly changes come from the seasonally adjusted core index. Ahead of the latest month every
month is assumed to change at one constant pace; the 12-month rate then follows by arithmetic.
"""

from pipeline.validate.published_changes import shift


def months_between(a: str, b: str) -> int:
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:]) - int(a[5:])


def yearly(pace: float) -> float:
    """Monthly change (fraction) to an annualized percent."""
    return ((1 + pace) ** 12 - 1) * 100


def scenario(levels: dict, last: str, pace: float, horizon: int) -> list[tuple[str, float | None]]:
    """12-month rate, in percent, for each of the next `horizon` months at a constant pace."""
    out = []
    for h in range(1, horizon + 1):
        month, base = shift(last, h), shift(last, h - 12)
        then = levels.get(base) if h < 12 else levels[last] * (1 + pace) ** (h - 12)
        now = levels[last] * (1 + pace) ** h
        out.append((month, None if then is None else (now / then - 1) * 100))
    return out


def required(levels: dict, last: str, target: str, goal: float) -> float | None:
    """Constant monthly pace (fraction) that puts the 12-month rate at the goal in `target`."""
    h = months_between(last, target)
    if h <= 0:
        return None
    if h >= 12:  # the window then holds only scenario months
        return (1 + goal / 100) ** (1 / 12) - 1
    base = levels.get(shift(target, -12))
    return None if base is None else ((1 + goal / 100) * base / levels[last]) ** (1 / h) - 1


def compute(data, categories: dict, page: dict) -> dict:
    goal, spec, out = page["goal_percent"], page["path"], {}
    for family in ("cpi", "pce"):
        core = categories[family]["aggregates"]["core"]
        if family == "cpi":
            levels = {m: r["value"] for m, r in data.bls[core["sa"]].items()}
            published = {m: r["value"] for m, r in data.bls[core["nsa"]].items()}
        else:
            levels = published = data.bea["U20404"][core["price"]]
        levels = {m: v for m, v in levels.items() if v is not None}
        last = max(levels)
        targets = [t for t in map(str, spec["targets"]) if months_between(last, t) > 0]
        horizon = max([months_between(last, t) for t in targets] + [12])
        recent = (levels[last] / levels[shift(last, -3)]) ** (1 / 3) - 1
        year = (levels[last] / levels[shift(last, -12)]) ** (1 / 12) - 1
        steady = (1 + goal / 100) ** (1 / 12) - 1

        def change(month):
            now, then = levels.get(month), levels.get(shift(month, -1))
            return None if now is None or then is None else (now / then - 1) * 100

        def published_rate(month):
            now, then = published.get(month), published.get(shift(month, -12))
            return None if now is None or then is None else (now / then - 1) * 100

        out[f"{family}_core"] = {
            "family": family, "as_of": last, "levels": levels,
            "rate_now": published_rate(last), "rate_now_adjusted": (levels[last] / levels[shift(last, -12)] - 1) * 100,
            "history": [(m, published_rate(m)) for m in (shift(last, -k) for k in range(spec["history_months"] - 1, -1, -1))],
            # The change dropping out in month t+h is the change of month t+h-12.
            "leaving": [(shift(last, h), shift(last, h - 12), change(shift(last, h - 12))) for h in range(1, 13)],
            "paces": {"recent": recent, "year": year, "goal": steady},
            "scenarios": {"recent": scenario(levels, last, recent, horizon), "goal": scenario(levels, last, steady, horizon)},
            "required": [(t, required(levels, last, t, goal)) for t in targets],
        }
    return out


def check(result: dict, sources: dict, page: dict) -> dict:
    """The adjusted index reproduces the published 12-month rate; the paces solve their targets."""
    spec, problems = sources["checks"]["path"], []
    worst = {}
    for key, r in result.items():
        levels, last = r["levels"], r["as_of"]
        family = r["family"]
        for k in range(spec["window_months"]):
            month = shift(last, -k)
            published = dict(r["history"]).get(month)
            if published is None or levels.get(month) is None or levels.get(shift(month, -12)) is None:
                continue
            gap = (levels[month] / levels[shift(month, -12)] - 1) * 100 - published
            worst[family] = max(worst.get(family, 0.0), abs(gap))
            if abs(gap) > spec["tolerance_pp"]:
                problems.append(f"{key} {month}: adjusted 12-month rate {gap:+.3f} points from published")
        for target, pace in r["required"]:
            if pace is None:
                problems.append(f"{key}: no pace for {target}")
                continue
            reached = dict(scenario(levels, last, pace, months_between(last, target)))[target]
            if abs(reached - page["goal_percent"]) > 1e-9:
                problems.append(f"{key}: pace for {target} gives {reached}")
        if not r["required"]:
            problems.append(f"{key}: every target in config/page.yaml has passed")
    return {"check": "path", "status": "fail" if problems else "pass", "problems": problems,
            "largest_gap": {k: round(v, 4) for k, v in worst.items()}}
