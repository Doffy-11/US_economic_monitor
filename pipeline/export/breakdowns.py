"""The files of the PCE and CPI pages' category tables: every category with its share, rates and
contributions."""

import re
from pathlib import Path

from pipeline.export.files import rounded, to_csv, write, write_json
from pipeline.measures import cpi_breakdown, pce_breakdown
from pipeline.months import span


def write_breakdown(
    breakdown: dict, categories: dict, folder: Path, stamp: dict, licences: dict, page: dict
) -> None:
    """pce_breakdown.json for the page and pce_breakdown.csv with the latest month of every row."""
    cfg = categories["pce_breakdown"]
    rows, csv_rows = [], []
    for row in breakdown["rows"]:
        node = row["id"]
        bea = cfg["names"].get(node) if node != "xh" else None
        name = cfg["plain"].get(node) or (cfg["derived"]["xh"]["name"] if node == "xh" else display_name(bea))
        rows.append(
            {
                "id": str(node),
                "parent": None if row["parent"] is None else str(row["parent"]),
                "depth": row["depth"],
                "name": name,
                "bea": display_name(bea) if bea else None,
                "line": None if node == "xh" else node,
                "sign": row["sign"],
                "share": rounded(row["share"]),
                # six decimals: the page rounds these once, to three for m/m and two otherwise
                "share_start": {k: rounded(v) for k, v in row["share_start"].items()},
                "rate": {k: rounded(v) for k, v in row["latest"].items()},
                "contribution": {k: rounded(v) for k, v in row["contribution"].items()},
                "change": {k: rounded(v) for k, v in row["change"].items()},
                "recent": {k: [rounded(v) for _, v in pairs] for k, pairs in row["recent"].items()},
            }
        )
        csv_rows.append(
            [
                row["id"],
                name,
                row["parent"] or "",
                row["depth"],
                rounded(row["share"]),
                *(rounded(row["latest"][k]) for k in ("mm", "3m", "6m", "yy")),
                *(rounded(row["contribution"][k]) for k in ("mm", "3m", "6m", "yy")),
                *(rounded(row["change"][k]) for k in ("mm", "3m", "6m", "yy")),
            ]
        )
    months = [m for m, _ in breakdown["rows"][0]["recent"]["yy"]]
    # Every month of every row, for the panel and for any past month in the table: one array per
    # rate and the share of PCE spending, aligned on `months` (which start a year before the first
    # y/y, so a window's starting share is there). The page rebuilds contributions from these
    # (share at the start of the window times the rate), tested against the pipeline.
    every = sorted(
        {m for row in breakdown["rows"] for h in row["history"].values() for m in h}
        | set(breakdown["rows"][0]["share_history"])
    )
    write_json(
        folder / "pce_breakdown_history.json",
        {
            **stamp,
            "as_of": breakdown["as_of"],
            "months": every,
            "rows": {
                str(row["id"]): {
                    **{k: [rounded(h.get(m)) for m in every] for k, h in row["history"].items()},
                    "share": [rounded(row["share_history"].get(m)) for m in every],
                    # a row showing a published rate keeps our own rate for its contribution
                    **{
                        f"contribution_{k}": [rounded(h.get(m)) for m in every]
                        for k, h in row.get("contribution_rate", {}).items()
                    },
                }
                for row in breakdown["rows"]
            },
        },
    )
    write_json(
        folder / "pce_breakdown.json",
        {
            **stamp,
            "as_of": breakdown["as_of"],
            "months": months,
            "goal": page["goal_percent"],
            "reference": {k: rounded(v) for k, v in pce_breakdown.reference(page["goal_percent"]).items()},
            "shades": {
                "percent": page["shade_percent"],
                **{
                    k: [rounded(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]]
                    for k in pce_breakdown.reference(page["goal_percent"])
                },
            },
            "tables": {"prices": "2.4.4U", "spending": "2.4.5U"},
            "attribution": licences["bea"],
            "units": (
                "rates in percent (m/m and y/y not annualized); shares in percent of PCE spending; "
                "contributions in percentage points"
            ),
            "rows": rows,
        },
    )
    fields = [
        "row",
        "name",
        "parent",
        "depth",
        "share of PCE, %",
        "m/m",
        "3m ann.",
        "6m ann.",
        "y/y",
        "contribution m/m, pp",
        "contribution 3m ann., pp",
        "contribution 6m ann., pp",
        "contribution y/y, pp",
        "change in contribution from last month, m/m, pp",
        "change in contribution from last month, 3m ann., pp",
        "change in contribution from last month, 6m ann., pp",
        "change in contribution from last month, y/y, pp",
    ]
    write(folder / "pce_breakdown.csv", to_csv(fields, csv_rows))


def write_cpi_breakdown(
    cpi: dict, names: dict, cfg: dict, folder: Path, stamp: dict, licences: dict, page: dict
) -> None:
    """cpi_breakdown.json, its history and its CSV, in the shape of the PCE breakdown's. The
    history holds contributions too: the page cannot rebuild them from a rate and a share."""
    goal, keys = page["goal_percent"], ("mm", "3m", "6m", "yy")
    head = {**stamp, "as_of": cpi["as_of"]}
    rows, csv_rows = [], []
    for row in cpi["rows"]:
        name = cfg["plain"].get(row["id"]) or names[row["id"]]
        rows.append(
            {
                "id": row["id"],
                "parent": row["parent"],
                "depth": row["depth"],
                "name": name,
                "official": names[row["id"]],
                "sign": 1,
                # what a dash needs to be explained: when the item and its weight were published
                **{k: row[k] for k in ("adjusted", "first", "last", "gaps", "weight_from", "withheld")},
                "share": rounded(row["share"]),
                "share_start": {k: rounded(v) for k, v in row["share_start"].items()},
                "rate": {k: rounded(v) for k, v in row["latest"].items()},
                "contribution": {k: rounded(v) for k, v in row["contribution"].items()},
                "change": {k: rounded(v) for k, v in row["change"].items()},
                "recent": {k: [rounded(v) for _, v in pairs] for k, pairs in row["recent"].items()},
            }
        )
        csv_rows.append(
            [
                row["id"],
                name,
                row["parent"] or "",
                row["depth"],
                rounded(row["share"]),
                *(rounded(row[part][k]) for part in ("latest", "contribution", "change") for k in keys),
            ]
        )
    months = sorted(
        {m for row in cpi["rows"] for h in row["history"].values() for m in h}
        | set(cpi["rows"][0]["share_history"])
    )
    months = span(months[0], months[-1])
    write_json(
        folder / "cpi_breakdown_history.json",
        {
            **head,
            "months": months,
            "rows": {
                row["id"]: {
                    **{k: [rounded(h.get(m)) for m in months] for k, h in row["history"].items()},
                    "share": [rounded(row["share_history"].get(m)) for m in months],
                    "points": {
                        k: [rounded(h.get(m)) for m in months] for k, h in row["contribution_history"].items()
                    },
                }
                for row in cpi["rows"]
            },
        },
    )
    write_json(
        folder / "cpi_breakdown.json",
        {
            **head,
            "months": [m for m, _ in cpi["rows"][0]["recent"]["yy"]],
            "goal": goal,
            "reference": {k: rounded(v) for k, v in pce_breakdown.reference(goal).items()},
            "shades": {
                "percent": page["shade_percent"],
                **{k: [rounded(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]] for k in keys},
            },
            "attribution": licences["bls"],
            "units": (
                "rates in percent (m/m and y/y not annualized); shares are relative importance in percent "
                "of all items; contributions in percentage points"
            ),
            "main_gap": {
                k: rounded(v.get(cpi["as_of"])) for k, v in cpi_breakdown.main_gap(cpi, cfg).items()
            },
            "rows": rows,
        },
    )
    labels = ("m/m", "3m ann.", "6m ann.", "y/y")
    write(
        folder / "cpi_breakdown.csv",
        to_csv(
            [
                "item",
                "name",
                "parent",
                "depth",
                "relative importance, %",
                *labels,
                *(f"contribution {x}, pp" for x in labels),
                *(f"change in contribution from last month, {x}, pp" for x in labels),
            ],
            csv_rows,
        ),
    )


def display_name(name: str) -> str:
    """BEA's description without its cross-reference numbers: "Tires (58)" -> "Tires"."""
    return re.sub(r"\s*\((?:parts? of |[0-9])[^)]*\)", "", name).strip()
