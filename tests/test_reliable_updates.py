"""What can go wrong in an automatic update, and what happens then. Each test is one case."""

import json
import os
import subprocess
import sys
from datetime import datetime
from pathlib import Path

import pytest

from pipeline import changed, config, due, run, summary
from pipeline.fetch import bea, bls
from pipeline.fetch.common import EASTERN, FetchError
from pipeline.measures import external as ext
from pipeline.validate import bea_tables

SCRIPTS = config.ROOT / ".github" / "scripts"
CALENDAR = config.load("release_calendar")
GOOD = {
    "plan": "success",
    "update": "success",
    "publish": "success",
    "commit": "true",
    "to_publish": "true",
    "failed": "",
}


# --- no raw data


@pytest.mark.parametrize("command", ["validate", "recompute", "outside"])
def test_no_raw_data_is_said_in_plain_words(monkeypatch, tmp_path, capsys, command):
    monkeypatch.setattr(config, "RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr(sys, "argv", ["run", command])
    assert run.main() == 1
    said = capsys.readouterr().err
    assert (
        "There is no raw data" in said
        and "make raw" in said
        and "make update" in said
        and "Error" not in said
    )


# --- a month repeated, a value that is absurd


def test_a_month_with_two_values_stops_the_monitor():
    def reply(*values):
        rows = [{"year": "2026", "period": "M11", "value": v} for v in values]
        return {"Results": {"series": [{"seriesID": "S", "data": rows}]}}

    assert bls.parse(reply("1.0", "1.0"))["S"]["2026-11"]["value"] == 1.0
    with pytest.raises(FetchError, match="S has two values for 2026-11"):
        bls.parse(reply("1.0", "2.0"))

    def table(*values):
        return {
            "BEAAPI": {
                "Results": {
                    "Data": [{"SeriesCode": "C", "TimePeriod": "2026M11", "DataValue": v} for v in values]
                }
            }
        }

    assert bea.parse(table("1.0", "1.0")) == {"C": {"2026-11": 1.0}}  # a code on two lines of a table
    with pytest.raises(FetchError, match="C has two values for 2026-11"):
        bea.parse(table("1.0", "2.0"))


def months(*values, start=2024):
    return {f"{start + i // 12}-{i % 12 + 1:02d}": {"value": v} for i, v in enumerate(values)}


def test_an_absurd_outside_value_is_held_back():
    usual = [3.0 + 0.1 * (i % 3) for i in range(30)]  # steps of 0.2 at most
    before = {"x": {"months": months(*usual)}}
    assert ext.jump({"x": months(*usual, 4.9)}, before, 10) is None  # large, not absurd
    assert "x goes from 3.2 to 32 in 2026-07" in ext.jump(
        {"x": months(*usual, 32.0)}, before, 10
    )  # a slipped decimal
    assert "nan" in ext.jump({"x": months(*usual, float("nan"))}, before, 10)
    assert (
        ext.jump({"x": months(*[v * 100 for v in usual])}, before, 10) is None
    )  # a new base changes the past too
    assert ext.jump({"x": months(1, 90)}, {"x": {"months": months(1)}}, 10) is None  # too short to tell


def test_a_source_with_an_absurd_value_keeps_its_last_good_data(tmp_path):
    spec = {
        "id": "ny_mct",
        "licence": "ny_fed",
        "page": "p",
        "publisher": "New York Fed",
        "format": "csv",
        "url": "u",
    }
    sources = {"external": [spec], "checks": {"outside": {"largest_step": 10}}}
    head = "x,,,,\nc,,,,\ncolumn name,Date,MCT,MCT,MCT\n"
    rows = [f",{2024 + i // 12}-{i % 12 + 1:02d}-01,3,{3 + 0.1 * (i % 2):.1f},3\n" for i in range(30)]
    previous = tmp_path / "external.json"

    def read(day, *more):
        folder = tmp_path / "raw" / "ny_mct" / day
        folder.mkdir(parents=True)
        (folder / "ny_mct.csv").write_text(head + "".join([*rows, *more]))
        out = ext.collect(sources, tmp_path / "raw", previous, today=day)
        previous.write_text(json.dumps(out))
        return out

    good = read("2026-12-22")
    bad = read("2026-12-23", ",2026-07-01,3,31,3\n")
    assert (
        bad["sources"]["ny_mct"]["status"] == "stale" and "widest step" in bad["sources"]["ny_mct"]["problem"]
    )
    assert bad["series"] == good["series"]
    assert read("2026-12-24", ",2026-07-01,3,3.1,3\n")["sources"]["ny_mct"]["status"] == "ok"


def test_a_gap_or_a_jump_in_a_bea_table_stops_the_monitor():
    index = {
        f"{y}-{m:02d}": 100 * 1.002 ** (12 * (y - 2020) + m) * (1.004 if m == 1 else 1)
        for y in range(2020, 2027)
        for m in range(1, 13)
    }
    limits = {"largest_step": 10, "indexes": ["U"]}

    def check(values, table="U"):
        return bea_tables.check({table: {"P": values}}, limits)["problems"]

    assert check(index) == []
    assert check({k: v for k, v in index.items() if k != "2026-08"}) == ["U P: no value for 2026-08"]
    assert check(index | {"2026-08": None}) == ["U P: no value for 2026-08"]
    assert "2026-08" in check(index | {"2026-08": index["2026-08"] * 10})[0]
    assert (
        check(index | {"2026-12": 0.0}) and check(index | {"2026-08": index["2026-08"] * 10}, "other") == []
    )
    assert bea_tables.missing({"2025Q3": 1.0, "2026Q1": 1.0}) == ["2025Q4"]


# --- GitHub starts late, or not at all


def test_a_start_that_was_skipped_is_made_up_for_by_the_next():
    have = dict.fromkeys(due.NAMES, "2099-12") | {"cpi": "2026-11"}

    def at(text):
        return due.missing(CALENDAR, have, datetime.fromisoformat(text).replace(tzinfo=EASTERN))

    assert at("2027-01-13T08:29") == []
    assert at("2027-01-13T08:47") == at("2027-01-14T08:47") == at("2027-01-19T18:37") == ["CPI for 2026-12"]
    assert at("2027-01-21T08:47") == []  # after a week the evening run and its issue remain


# --- main moves during the run


def git(folder, *args):
    who = {
        "GIT_AUTHOR_NAME": "t",
        "GIT_AUTHOR_EMAIL": "t@t",
        "GIT_COMMITTER_NAME": "t",
        "GIT_COMMITTER_EMAIL": "t@t",
    }
    return subprocess.run(
        ["git", *args], cwd=folder, check=True, capture_output=True, text=True, env=os.environ | who
    ).stdout.strip()


@pytest.fixture
def clones(tmp_path):
    """A repository on a server, the run's copy of it (its last commit alone, as on GitHub) and someone
    else's."""
    git(tmp_path, "init", "-q", "--bare", "-b", "main", "server")
    server = f"file://{tmp_path / 'server'}"
    git(tmp_path, "clone", "-q", server, "other")
    (tmp_path / "other" / "data").write_text("1\n")
    (tmp_path / "other" / "page").write_text("a\n")
    git(tmp_path / "other", "add", ".")
    git(tmp_path / "other", "commit", "-qm", "first")
    git(tmp_path / "other", "push", "-q", "origin", "HEAD:main")
    git(tmp_path, "clone", "-q", "--depth", "1", server, "run")
    return tmp_path


def commit(folder, file, text):
    (folder / file).write_text(text)
    git(folder, "commit", "-qam", f"{file} {text}")


def push(clones):
    who = {"GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
    return subprocess.run(
        [SCRIPTS / "push.sh", "main"], cwd=clones / "run", capture_output=True, env=os.environ | who
    ).returncode


def test_the_data_go_on_top_of_a_change_made_during_the_run(clones):
    commit(clones / "run", "data", "2\n")
    commit(clones / "other", "page", "b\n")
    git(clones / "other", "push", "-q", "origin", "HEAD:main")
    assert push(clones) == 0
    assert (
        git(clones / "server", "show", "main:data") == "2"
        and git(clones / "server", "show", "main:page") == "b"
    )


def test_a_conflict_stops_the_push_and_overwrites_nothing(clones):
    commit(clones / "run", "data", "2\n")
    commit(clones / "other", "data", "3\n")
    git(clones / "other", "push", "-q", "origin", "HEAD:main")
    assert push(clones) == 1
    assert git(clones / "server", "show", "main:data") == "3"


# --- publishing fails


def test_a_site_that_lacks_saved_numbers_is_published_again(monkeypatch, tmp_path):
    for file in changed.SERVED.values():
        (tmp_path / file).parent.mkdir(exist_ok=True)
        (tmp_path / file).write_text("id,yy\nx,2.5\n")
    online = {"text": "id,yy\nx,2.50000000001\n"}
    monkeypatch.setattr(changed, "http", lambda *_, **__: online["text"].encode())
    assert changed.behind(tmp_path) is False
    online["text"] = "id,yy\nx,2.4\n"
    assert changed.behind(tmp_path) is True

    def down(*_, **__):
        raise FetchError("down")

    monkeypatch.setattr(changed, "http", down)
    assert changed.behind(tmp_path) is False
    assert changed.address().startswith("https://")


# --- the line that ends a run


@pytest.mark.parametrize(
    "jobs, missing, starts, good",
    [
        ({}, [], "New data saved and published.", True),
        (
            {"commit": "false", "to_publish": "false", "publish": "skipped"},
            [],
            "Nothing new: everything was downloaded",
            True,
        ),
        ({"to_publish": "false", "publish": "skipped"}, [], "Saved, not published", True),
        ({"commit": "false"}, [], "Nothing new in the data; the site was behind", True),
        ({"publish": "skipped"}, [], "New data saved on this branch", True),
        (
            {"update": "skipped", "publish": "skipped", "commit": "", "to_publish": ""},
            [],
            "Nothing new: no release is due",
            True,
        ),
        ({"publish": "failure"}, [], "New data saved, but publishing the site failed", False),
        ({"update": "failure", "publish": "skipped"}, [], "Failed: the update stopped", False),
        (
            {"plan": "failure", "update": "skipped", "publish": "skipped"},
            [],
            "Failed before any download",
            False,
        ),
        (
            {"failed": "Inflation (a check failed)"},
            [],
            "New data saved and published. Not updated, last good data kept: Inflation",
            False,
        ),
        (
            {"commit": "false", "to_publish": "false", "publish": "skipped"},
            ["CPI for 2026-12"],
            "Nothing new",
            False,
        ),
    ],
)
def test_a_green_tick_never_hides_what_was_not_saved(jobs, missing, starts, good):
    text, well = summary.line(GOOD | jobs, missing, ["ny_mct"])
    assert (
        text.startswith(starts)
        and well is good
        and "\n" not in text
        and "ny_mct" in text
        or jobs.get("plan") == "failure"
    )
    assert not missing or "CPI for 2026-12" in text


def test_the_workflow_gives_the_line_all_it_reads():
    text = (config.ROOT / ".github" / "workflows" / "update.yml").read_text()
    step = text[text.index("- name: The run in one line") :]
    assert (
        all(f"{name.upper()}:" in step for name in GOOD) and "AT:" in step and "GITHUB_STEP_SUMMARY" in step
    )


# --- the issue


@pytest.fixture
def issue(tmp_path):
    """issue.sh with a stand-in for GitHub's command: `open` holds the number and text of the open issue."""
    log, state = tmp_path / "log", tmp_path / "open"
    (tmp_path / "gh").write_text(f"""#!/usr/bin/env bash
echo "$1 $2" >> {log}
case "$2" in
  list) [ -f {state} ] && echo 45 ;;
  view) cat {state} ;;
  close) rm {state} ;;
  create|edit) while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" {state}; shift; done ;;
esac
exit 0
""")
    (tmp_path / "gh").chmod(0o755)

    def report(text) -> list[str]:
        log.write_text("")
        (tmp_path / "news").write_text(text)
        env = os.environ | {"PATH": f"{tmp_path}:{os.environ['PATH']}", "GITHUB_REPOSITORY_OWNER": "o"}
        subprocess.run(
            [SCRIPTS / "issue.sh", "Automatic update failed", tmp_path / "news"], check=True, env=env
        )
        return log.read_text().split("\n")[1:-1]

    return report


def test_the_issue_opens_once_and_closes_after_the_next_good_run(issue):
    assert issue("") == []
    assert issue("Not updated: Inflation.\n") == ["issue create"]
    assert issue("Not updated: Inflation.\n") == ["issue view"]  # the same news: nothing sent
    assert issue("Not updated: Labor market.\n") == ["issue view", "issue edit", "issue comment"]
    assert issue("") == ["issue close"]
    assert issue("") == []


def test_the_scripts_are_programs():
    assert all(os.access(path, os.X_OK) for path in Path(SCRIPTS).glob("*.sh"))
