"""Checks on the configuration: licences, and that each grouping adds up to its aggregate."""

from pipeline.validate.raw import RawData


def indexes(categories: dict) -> dict:
    """Sections of categories.yaml that describe a price index (they have aggregates)."""
    return {k: v for k, v in categories.items() if isinstance(v, dict) and "aggregates" in v}


def category_series(categories: dict, include_underlying: bool = False) -> set[str]:
    """Series IDs in the display groups of categories.yaml, plus the underlying lists if asked."""
    ids = set()
    for index in indexes(categories).values():
        aggregates = list(index["aggregates"].values())
        components = [c for group in index["groups"].values() for c in group["components"]]
        if include_underlying:
            extra = index.get("underlying", {})
            split = extra.get("split", {})
            components += extra.get("components", []) + split.get("regions", [])
            components += [{"nsa": split["national"]}] if split else []
            fine = {k: v for k, v in index.get("breadth", {}).items() if k != "parents"}
            components += [c for g in fine.values() for c in g["components"]]
            components += list(index.get("breadth", {}).get("parents", {}).values())
        for item in aggregates + components:
            ids |= {v for k, v in item.items() if k in ("sa", "nsa", "price", "spending") and v}
    return ids


def licences(sources: dict, categories: dict) -> dict:
    """Every series and outside source has a confirmed licence and its credit, and every category is a listed
    series."""
    problems = []
    for series in sources["series"]:
        licence = sources["licences"].get(series["licence"]) or {}
        if licence.get("status") != "confirmed" or not licence.get("attribution"):
            problems.append(f"{series['id']}: licence not confirmed or no attribution text")
    # outside sources: a confirmed licence, its terms and the date they were read
    for spec in sources.get("external", []):
        licence = sources["licences"].get(spec["licence"]) or {}
        if licence.get("status") != "confirmed" or not all(
            licence.get(k) for k in ("attribution", "url", "checked")
        ):
            problems.append(f"{spec['id']}: licence not confirmed, or no attribution, terms or date")
    unknown = category_series(categories, include_underlying=True) - {s["id"] for s in sources["series"]}
    problems += [f"{s}: in categories.yaml but not in sources.yaml" for s in sorted(unknown)]
    # The PCE breakdown shows every line of two BEA tables: each table must be a listed BEA
    # download, under a confirmed licence.
    breakdown = categories.get("pce_breakdown")
    if breakdown:
        listed = {t["table"] for t in sources["sources"]["bea"]["tables"]}
        bea = sources["licences"].get("bea") or {}
        for table in (breakdown["prices"], breakdown["spending"]):
            if table not in listed:
                problems.append(f"pce_breakdown: table {table} is not a listed BEA download")
        if bea.get("status") != "confirmed" or not bea.get("attribution"):
            problems.append("pce_breakdown: BEA licence not confirmed")
    return {"check": "licences", "status": "fail" if problems else "pass", "problems": problems}


def coverage(data: RawData, sources: dict) -> dict:
    """Every configured BLS and BEA series has at least one value in the raw data."""
    problems = []
    for series in sources["series"]:
        if series["source"] == "bls":
            found = any(r["value"] is not None for r in data.bls.get(series["id"], {}).values())
        elif series["source"] == "bea":
            months = data.bea.get(series["table"], {}).get(series["id"], {})
            found = any(v is not None for v in months.values())
        else:
            continue  # no fetcher yet
        if not found:
            problems.append(f"{series['id']}: no data in {series['source']} downloads")
    return {"check": "coverage", "status": "fail" if problems else "pass", "problems": problems}


def weights(data: RawData, index: dict) -> tuple[str, dict[str, float]]:
    """Weights by series ID for the newest month that has them for the whole index."""
    source = index["weights"]
    if source["source"] == "bls":
        table = {
            series: {
                m: float(row["aspects"][source["aspect"]])
                for m, row in months.items()
                if row["aspects"].get(source["aspect"]) not in (None, "-")
            }
            for series, months in data.bls.items()
        }
        total = index["aggregates"]["all_items"]["nsa"]
    else:
        table = data.bea.get(source["table"], {})
        total = index["aggregates"]["all_items"]["spending"]
    months = [m for m, v in table.get(total, {}).items() if v is not None]
    if not months:
        return "", {}
    month = max(months)
    return month, {s: v[month] for s, v in table.items() if v.get(month) is not None}


def index_sums(index: dict, weight: dict[str, float], tolerance: float) -> list[dict]:
    """The weights of one index: each group's components against its published total, and the groups against
    all items."""
    field, rows, grand = index["weights"]["id_field"], [], 0.0

    def total(keys):
        return sum(weight[index["aggregates"][k][field]] for k in keys)

    def row(group, aggregate, components, good):
        return {
            "group": group,
            "aggregate": round(aggregate, 4),
            "components": round(components, 4),
            "other": round(aggregate - components, 4),
            "status": "pass" if good else "fail",
        }

    try:
        for name, group in index["groups"].items():
            target = total(group["aggregate"]["plus"]) - total(group["aggregate"].get("minus", []))
            grand += target
            parts = sum(c.get("sign", 1) * weight[c[field]] for c in group["components"])
            # A documented unpublished remainder is shown as "other", up to its stated size.
            ceiling = (group.get("other") or {}).get("max_weight", 0)
            rows.append(row(name, target, parts, -tolerance <= target - parts <= ceiling + tolerance))
        whole = total(["all_items"])
        rows.append(row("all_items", whole, grand, abs(whole - grand) <= tolerance))
    except KeyError as exc:
        rows.append({"group": "?", "status": "fail", "reason": f"no weight for {exc}"})
    return rows


def sums(data: RawData, sources: dict, categories: dict) -> dict:
    """The groups of config/categories.yaml add up to the published total of the CPI and of the PCE price
    index."""
    results = []
    for name, index in indexes(categories).items():
        tolerance = sources["checks"]["group_sums"]["tolerance"][name]
        month, weight = weights(data, index)
        rows = index_sums(index, weight, tolerance)
        status = "pass" if all(r["status"] == "pass" for r in rows) else "fail"
        results.append(
            {"index": name, "as_of": month, "tolerance": tolerance, "status": status, "groups": rows}
        )
    good = all(r["status"] == "pass" for r in results)
    return {"check": "group_sums", "status": "pass" if good else "fail", "indexes": results}
