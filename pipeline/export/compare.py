"""The files of Compare inflation measures and Make your own inflation measure."""

from pathlib import Path

from pipeline.export.files import PRECISION, rounded, to_csv, write, write_json
from pipeline.measures import pce_breakdown


def write_alternatives(
    alt: dict,
    custom: dict,
    outside: dict,
    folder: Path,
    stamp: dict,
    licences: dict,
    page: dict,
    categories: dict,
    licences_of: dict,
) -> None:
    """pce_alternatives.json (latest values), its monthly history for the panel, the inputs of
    "Make your own", and pce_alternatives.csv."""
    every = sorted({m for g in alt["groups"] for r in g["rows"] for h in r["history"].values() for m in h})
    cfg_years = alt["average_years"]
    groups, history, csv_rows = [], {}, []
    # a series its publisher lets us show but not offer as a file (`download: false` in
    # config/sources.yaml) goes to display_only.json alone: no CSV and no file the site serves has it
    held = {"groups": {}, "history": {}}
    for g in alt["groups"]:
        rows = []
        for place, r in enumerate(g["rows"]):
            shown_only = not r.get("download", True)
            target = held["groups"].setdefault(g["id"], []) if shown_only else rows
            target.append(
                ({"place": place} if shown_only else {})
                | {
                    k: r[k]
                    for k in (
                        "id",
                        "name",
                        "explain",
                        "source",
                        "family",
                        "as_of",
                        "frequency",
                        "only",
                        "unit",
                    )
                }
                | {
                    k: r[k]
                    for k in (
                        "credit",
                        "page",
                        "retrieved",
                        "status",
                        "unit_label",
                        "digits",
                        "publisher",
                        "through",
                        "to_date",
                        "published",
                        "index",
                        "preliminary",
                    )
                    if r.get(k) not in (None, False) or k in ("through", "to_date") and k in r
                }
                | {"rate": {k: rounded(v) for k, v in r["latest"].items()}, "average": rounded(r["average"])}
            )
            if shown_only:
                held["history"][r["id"]] = {
                    m: round(v, PRECISION) for m, v in sorted(r["history"]["yy"].items())
                }
                continue
            history[r["id"]] = {k: [rounded(h.get(m)) for m in every] for k, h in r["history"].items()}
            # quarterly rows name their quarter, and say what the 3m and 6m columns hold
            period = (
                f"Q{(int(r['as_of'][5:7]) + 2) // 3} {r['as_of'][:4]}"
                if r.get("frequency") == "quarterly" and r.get("as_of")
                else r["as_of"]
            )
            source = (
                (
                    f"{r['source']}; quarterly: 3m ann. column is q/q ann., 6m ann. column two quarters "
                    "annualized"
                )
                if r.get("frequency") == "quarterly"
                else r["source"]
            )
            status = "to date" if r.get("to_date") else "preliminary" if r.get("preliminary") else ""
            csv_rows.append(
                [
                    g["label"],
                    r["id"],
                    r["name"],
                    period,
                    status,
                    *(rounded(r["latest"][k]) for k in ("mm", "3m", "6m", "yy")),
                    rounded(r["average"]),
                    source,
                    r.get("credit", ""),
                ]
            )
        groups.append({"id": g["id"], "label": g["label"], "section": g["section"], "rows": rows})
    write_json(
        folder / "pce_alternatives.json",
        {
            **stamp,
            "as_of": alt["as_of"],
            "attribution": licences["bea"],
            "goal": page["goal_percent"],
            "average_years": cfg_years,
            "sections": alt["sections"],
            "key_rows": alt["key_rows"],
            "publishers": {k: v["publisher"] for k, v in outside["sources"].items()},
            "pages": {k: v["page"] for k, v in outside["sources"].items()},
            "reference": {k: rounded(v) for k, v in pce_breakdown.reference(page["goal_percent"]).items()},
            "shades": {
                "percent": page["shade_percent"],
                **{
                    k: [rounded(pce_breakdown.reference(p)[k]) for p in page["shade_percent"]]
                    for k in pce_breakdown.reference(page["goal_percent"])
                },
            },
            # what our median and trimmed mean are built from: all of PCE, food and energy included
            "middle": {
                "components": len(categories["pce"]["underlying"]["components"]),
                "trims": categories["pce"]["underlying"]["trims"]["trimmed_mean"],
            },
            "groups": groups,
        },
        indent=1,
    )
    write_json(
        folder / "pce_alternatives_history.json", {"as_of": alt["as_of"], "months": every, "rows": history}
    )
    items = {k: [[s, None if c is None else round(c, 9)] for s, c in v] for k, v in custom["items"].items()}
    write_json(folder / "pce_custom.json", {**custom, "items": items})
    write(
        folder / "pce_alternatives.csv",
        to_csv(
            [
                "group",
                "id",
                "measure",
                "month",
                "status",
                "m/m",
                "3m ann.",
                "6m ann.",
                "y/y",
                f"average y/y {cfg_years[0]}-{cfg_years[1]}",
                "source",
                "credit (third-party data, not under our CC BY license)",
            ],
            csv_rows,
        ),
    )
    # the Bank and Treasury series as read, with each source's status and retrieval date: the
    # last good copy that a failed source falls back on
    free = {k: licences_of[v["licence"]].get("download", True) for k, v in outside["sources"].items()}
    write_json(
        folder / "display_only.json",
        {
            "notice": (
                "Shown in the site's charts and tables with credit to the publisher. Not offered as a "
                "download, not under this site's CC BY license, and kept here only because the site is "
                "built from this folder. Get the data from the publisher."
            ),
            **stamp,
            "sources": {k: v for k, v in outside["sources"].items() if not free[k]},
            "series": {
                k: {
                    "source": v["source"],
                    "months": {
                        m: {kk: round(vv, PRECISION) for kk, vv in r.items()}
                        for m, r in sorted(v["months"].items())
                    },
                }
                for k, v in sorted(outside["series"].items())
                if not free[v["source"]]
            },
            **held,
        },
    )
    write_json(
        folder / "external.json",
        {
            **stamp,
            "sources": {k: v for k, v in outside["sources"].items() if free[k]},
            "series": {
                k: {
                    "source": v["source"],
                    "months": {
                        m: {kk: round(vv, PRECISION) for kk, vv in r.items()}
                        for m, r in sorted(v["months"].items())
                    },
                }
                for k, v in sorted(outside["series"].items())
                if free[v["source"]]
            },
        },
    )
