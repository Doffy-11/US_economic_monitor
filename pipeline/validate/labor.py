"""Checks of the Labor market monitor: licences, missing months, our changes against the published
ones, and sums (tolerances in config/sources.yaml, `checks.labor`)."""

from pipeline.measures.labor import CHANGES, PERCENT, QUARTERLY, levels, live, series_ids, series_of, shift

SECTORS = ("CES1000000001", "CES2000000001", "CES3000000001", "CES4000000001", "CES5000000001", "CES5500000001",
           "CES6000000001", "CES6500000001", "CES7000000001", "CES8000000001", "CES9000000001")
SUMS = {
    "total": ("CES0000000001", SECTORS),
    "manufacturing": ("CES3000000001", ("CES3100000001", "CES3200000001")),
    "government": ("CES9000000001", ("CES9091000001", "CES9092000001", "CES9093000001")),
    "private_and_government": ("CES0000000001", ("CES0500000001", "CES9000000001")),
}


def result(name: str, problems: list[str], **more) -> dict:
    return {"check": name, "status": "fail" if problems else "pass", "problems": problems, **more}


def licences(sources: dict) -> dict:
    needed = {"bls": "bls"} | {s["id"]: s["licence"] for s in sources["labor_external"]}
    bad = [name for name, key in needed.items() if not (entry := sources["licences"].get(key) or {}).get("status") == "confirmed" or not all(entry.get(k) for k in ("attribution", "url", "checked"))]
    return result("labor licences", [f"{n}: licence not confirmed, or no attribution, terms or date" for n in bad])


def lacking(name: str, months, step: int, known: dict) -> list[str]:
    """The months between the first and the last that are missing without a known reason."""
    out, m = [], min(months)
    while m < max(months):
        if m not in months and m not in known:
            out.append(f"{name}: {m} is missing and is not a known gap")
        m = shift(m, step)
    return out


def coverage(cfg: dict, bls: dict) -> dict:
    """Every series is there, ends with the others of its release, and lacks only the known months."""
    problems, last = [], {}
    survey, release = {}, {}
    for r in live(cfg):
        for s in series_of(r):
            # openings per unemployed person takes from two surveys: only the household series has the gap
            survey.setdefault(s, r.get("survey") if not s.startswith("JTS") else None)
            release.setdefault(s, r["release"] if s.startswith("CES") else s[:3])
    for s in series_ids(cfg):
        have = levels(bls, s) if s in bls else {}
        if not have:
            problems.append(f"{s}: no data")
            continue
        last.setdefault(release.get(s, s[:3]), {})[s] = max(have)
        step = 3 if s[:3] in ("PRS", "CIS", "CIU", "LES", "LEU") else 1
        known = cfg["known_gaps"].get(survey.get(s) or ("household" if s.startswith("LNS") or s.endswith("UOR") else ""), {})
        problems += lacking(s, have, step, known)
    for ends in last.values():
        newest = max(ends.values())
        problems += [f"{s}: ends in {m}, others in {newest}" for s, m in ends.items() if m < newest]
    return result("labor coverage", problems)


def published(cfg: dict, bls: dict, measures: dict, limits: dict) -> dict:
    """Our changes against those BLS publishes, over the last months. The API gives them beside most
    series; those of the cost index, hours of the business sector and labor costs are series of their own."""
    problems, compared, largest = [], 0, 0.0
    for r in live(cfg):
        if not (r.get("series") or r.get("series_yy")) or r.get("series") in cfg["check_changes"]:
            continue
        adjusted, percent = bls.get(r.get("series"), {}), r["unit"] in PERCENT
        kind, limit = ("pct_changes", limits["percent"]) if percent else ("net_changes", limits["change"])
        window = limits["window_months"] // (3 if r["release"] in QUARTERLY else 1)
        for key, back in CHANGES.items():
            rows = bls[r["series_yy"]] if back == 12 and r.get("series_yy") else adjusted
            if back == 6 and (not percent or r["release"] in QUARTERLY):
                continue  # not shown
            for m in sorted(rows)[-window:]:
                theirs, ours = rows[m][kind].get(back), measures[r["id"]][key].get(m)
                if percent and back in (3, 6) and ours is not None:  # ours is at a yearly rate, BLS's is not
                    ours = 100 * ((1 + ours / 100) ** (back / 12) - 1)
                if (theirs is None) != (ours is None):
                    problems.append(f"{r['id']} {key} {m}: ours {ours}, published {theirs}")
                elif ours is not None:
                    gap = abs(ours * (back if r["unit"] == "jobs" else 1) - theirs)
                    compared, largest = compared + 1, max(largest, gap / limit)
                    if gap > limit:
                        problems.append(f"{r['id']} {key} {m}: ours {ours}, published {theirs}")
    ids = {r["series"]: r["id"] for r in live(cfg) if r.get("series") in cfg["check_changes"]}
    for series, pair in cfg["check_changes"].items():
        for key, theirs_id in zip(("d3", "d12"), pair, strict=True):
            for m, theirs in list(levels(bls, theirs_id).items())[-(limits["window_months"] // 3):]:
                ours = measures[ids[series]][key][m]
                if theirs_id.endswith("Q"):  # the cost index: BLS's change over a quarter is not at a yearly rate
                    ours = 100 * ((1 + ours / 100) ** 0.25 - 1)
                compared += 1
                if abs(ours - theirs) > limits["percent"]:
                    problems.append(f"{ids[series]} {key} {m}: ours {ours}, published {theirs}")
    return result("labor published changes", problems, compared=compared)


def sums(cfg: dict, bls: dict, measures: dict, limits: dict) -> dict:
    """Industries add up to total nonfarm, separations to their total, flows to 100 percent; the
    unemployment rate and the openings ratio agree with the published numbers."""
    problems, gaps = [], {}

    def compare(name, limit, pairs):
        worst = max((abs(a - b), m) for m, a, b in pairs)
        gaps[name] = round(worst[0], 4)
        if worst[0] > limit:
            problems.append(f"{name}: gap of {worst[0]:.4f} in {worst[1]}, limit {limit}")

    get = lambda s: levels(bls, s)  # noqa: E731
    for name, (total, parts) in SUMS.items():
        whole, pieces = get(total), [get(p) for p in parts]
        compare(f"jobs, {name.replace('_', ' ')}", limits["jobs_sum"][name], [(m, v, sum(p[m] for p in pieces)) for m, v in whole.items()])
    m_ = lambda key: measures[f"jolts_{key}_rate"]["lv"]  # noqa: E731
    compare("separations", limits["separations"], [(m, v, m_("quits")[m] + m_("layoffs_and_discharges")[m] + m_("other_separations")[m]) for m, v in m_("total_separations").items()])
    jobless, employed = get("LNS13000000"), get("LNS12000000")
    compare("unemployment rate", limits["unemployment_rate"], [(m, v, 100 * jobless[m] / (jobless[m] + employed[m])) for m, v in get("LNS14000000").items()])
    ratio = measures["jolts_openings_per_unemployed_person"]["lv"]
    compare("unemployed per opening", limits["unemployed_per_opening"], [(m, v, 1 / ratio[m]) for m, v in get("JTS000000000000000UOR").items() if m in ratio])
    for state in ("employed", "unemployed", "not_in_the_labor_force"):
        rows = [measures[r["id"]]["lv"] for r in live(cfg) if r["id"].startswith(f"flow_{state}_to_")]
        compare(f"flows, {state.replace('_', ' ')}", limits["flows_sum"], [(m, 100, sum(x[m] for x in rows)) for m in rows[0]])
    return result("labor sums", problems, gaps=gaps)


def outside_months(cfg: dict, outside: dict) -> dict:
    """The outside monthly series lack only the known months."""
    problems = []
    for r in live(cfg):
        found = outside["series"].get(r.get("from", [""])[0])
        if found and r["release"] not in QUARTERLY and found["months"]:
            problems += lacking(r["id"], found["months"], 1, cfg["known_gaps"].get(r.get("survey"), {}))
    return result("labor outside series", problems)


def run(cfg: dict, sources: dict, bls: dict, measures: dict, outside: dict) -> list[dict]:
    limits = sources["checks"]["labor"]
    return [published(cfg, bls, measures, limits), sums(cfg, bls, measures, limits), outside_months(cfg, outside)]
