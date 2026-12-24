"""Payroll jobs by industry (config/industries.yaml): the breakdown pages of the Labor market monitor
(docs/METHODS.md, "Jobs, by industry"). Every number is arithmetic on the levels BLS publishes."""

from pipeline.measures.contributions import describe, marked
from pipeline.measures.labor import PRECISION, changes, levels

TOTAL = "00000000"
KEYS = ("lv", "share", "d1", "d3", "d12", "yy", "cy")  # cy: contribution to the y/y of total nonfarm


def series(code: str) -> str:
    """BLS's series ID of an industry's jobs, thousands, seasonally adjusted."""
    return f"CES{code}01"


def series_ids(cfg: dict) -> list[str]:
    """Every series the page needs: jobs by industry and the diffusion indexes."""
    return [series(r["code"]) for r in cfg["industries"] if not r.get("rest")] + [
        d["series"] for d in cfg["diffusion"]
    ]


def tree(cfg: dict) -> dict[str, str | None]:
    """{code: the code it is part of}, from the order and depth of the list."""
    out, above = {}, []
    for r in cfg["industries"]:
        above = above[: r["depth"]]
        if len(above) != r["depth"]:
            raise ValueError(f"industry {r['code']}: more than one step deeper than the row above it")
        out[r["code"]] = above[-1] if above else None
        above.append(r["code"])
    return out


def parts(cfg: dict) -> dict[str, list[str]]:
    """{industry: the industries directly inside it}."""
    out: dict[str, list[str]] = {}
    for code, parent in tree(cfg).items():
        if parent:
            out.setdefault(parent, []).append(code)
    return out


def items(cfg: dict) -> list[str]:
    """The industries listed on What moved in jobs this month: together they are total nonfarm."""
    return [r["code"] for r in cfg["industries"] if r.get("item")]


def less(whole: dict[str, float], taken: list[dict[str, float]]) -> dict[str, float]:
    """The rest of an industry: its jobs less those of the parts BLS publishes."""
    return {
        m: round(v - sum(t[m] for t in taken), PRECISION)
        for m, v in whole.items()
        if all(m in t for t in taken)
    }


def all_levels(cfg: dict, bls: dict) -> dict[str, dict[str, float]]:
    """Thousands of jobs by code, those we calculate included (`rest`, and the ids of `derived`)."""
    out = {r["code"]: levels(bls, series(r["code"])) for r in cfg["industries"] if not r.get("rest")}
    above, below = tree(cfg), parts(cfg)
    for r in cfg["industries"]:
        if r.get("rest"):
            out[r["code"]] = less(
                out[above[r["code"]]], [out[c] for c in below[above[r["code"]]] if c != r["code"]]
            )
    for d in cfg["derived"]:
        out[d["id"]] = less(out[d["of"]], [out[c] for c in d["less"]])
    return out


def moved(cfg: dict, found: dict, month: str) -> dict:
    """One month's changes against the prior 12: the total, the main groups, the industries, and what
    rounding leaves between the industries and the total."""

    def line(code):
        stats = describe(found[code]["d1"], month)
        return {**stats, "marked": marked(stats, cfg["marker_jobs"])}

    total, rows = line(TOTAL), {c: line(c) for c in [*cfg["main"], *items(cfg)]}
    other = {f: total[f] - sum(rows[c][f] for c in items(cfg)) for f in ("now", "usual", "gap")}
    return {"total": total, "rows": rows, "other": {**other, "months": total["months"]}}


def compute(cfg: dict, bls: dict, first: str) -> dict:
    """{"rows": {code: {"lv", "share", "d1", "d3", "d12", "yy", "cy"}}, "diffusion", "moved"}, by month."""
    jobs = all_levels(cfg, bls)
    whole, full = jobs[TOTAL], {}
    base = {
        m: whole[m] - 12 * d for m, d in changes(whole, "jobs")["d12"].items()
    }  # total nonfarm a year before
    for code, level in jobs.items():
        c = changes(level, "jobs")
        full[code] = {
            "lv": level,
            "share": {m: 100 * v / whole[m] for m, v in level.items()},
            **{k: c[k] for k in ("d1", "d3", "d12")},
            "yy": {m: 100 * 12 * d / (level[m] - 12 * d) for m, d in c["d12"].items()},
            "cy": {m: 100 * 12 * d / base[m] for m, d in c["d12"].items()},
        }
    from_first = lambda months: {m: round(v, PRECISION) for m, v in sorted(months.items()) if m >= first}
    return {
        "rows": {code: {k: from_first(r[k]) for k in KEYS} for code, r in full.items()},
        "diffusion": {d["id"]: from_first(levels(bls, d["series"])) for d in cfg["diffusion"]},
        "moved": {m: moved(cfg, full, m) for m in whole if m >= first},
    }
