"""Checks of the Labor market monitor: licences, missing months, our changes against the published
ones, and sums (tolerances in config/sources.yaml, `checks.labor`)."""

from pipeline.measures.labor import CHANGES, levels, live, series_ids, shift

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


def coverage(cfg: dict, bls: dict) -> dict:
    """Every series is there, ends with the others of its survey, and lacks only the known months."""
    problems, last = [], {}
    survey = {s: r.get("survey") for r in live(cfg) for s in [r.get("series"), *r.get("from", [])] if s and s.startswith("LNS")}
    for s in series_ids(cfg):
        have = levels(bls, s) if s in bls else {}
        if not have:
            problems.append(f"{s}: no data")
            continue
        last.setdefault(s[:3], {})[s] = max(have)
        step = 3 if s.startswith("PRS") else 1
        known = cfg["known_gaps"].get("flows" if survey.get(s) == "flows" else "household", {}) if s.startswith("LNS") or s.endswith("UOR") else {}
        m = min(have)
        while m < max(have):
            if m not in have and m not in known:
                problems.append(f"{s}: {m} is missing and is not a known gap")
            m = shift(m, step)
    for ends in last.values():
        newest = max(ends.values())
        problems += [f"{s}: ends in {m}, others in {newest}" for s, m in ends.items() if m < newest]
    return result("labor coverage", problems)


def published(cfg: dict, bls: dict, measures: dict, limits: dict) -> dict:
    """Our changes against those BLS publishes, over the last months, and the hours of the
    nonfarm business sector against its published percent changes."""
    problems, compared, largest = [], 0, 0.0
    for r in live(cfg):
        if not r.get("series") or r["release"] == "productivity":
            continue
        rows = bls[r["series"]]
        kind, limit = ("pct_changes", limits["percent"]) if r["unit"] == "index" else ("net_changes", limits["change"])
        for m in sorted(rows)[-limits["window_months"]:]:
            for key, back in CHANGES.items():
                theirs, ours = rows[m][kind].get(back), measures[r["id"]][key].get(m)
                if r["unit"] == "index" and back == 3:
                    continue  # ours is at a yearly rate; BLS's is not
                if (theirs is None) != (ours is None):
                    problems.append(f"{r['id']} {key} {m}: ours {ours}, published {theirs}")
                elif ours is not None:
                    gap = abs(ours * (back if r["unit"] == "jobs" else 1) - theirs)
                    compared, largest = compared + 1, max(largest, gap / limit)
                    if gap > limit:
                        problems.append(f"{r['id']} {key} {m}: ours {ours}, published {theirs}")
    hours = measures["hours_hours_worked_nonfarm_business"]
    for key, series in (("d3", "PRS85006032"), ("d12", "PRS85006031")):
        for m, theirs in list(levels(bls, series).items())[-limits["window_months"] // 3:]:
            compared += 1
            if abs(hours[key][m] - theirs) > limits["percent"]:
                problems.append(f"hours {key} {m}: ours {hours[key][m]}, published {theirs}")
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


def run(cfg: dict, sources: dict, bls: dict, measures: dict) -> list[dict]:
    limits = sources["checks"]["labor"]
    return [published(cfg, bls, measures, limits), sums(cfg, bls, measures, limits)]
