"""`make raw`: the public raw files, checked against the manifest."""

import tarfile
from datetime import date

import pytest

from pipeline import archive, config
from pipeline.fetch import releases
from pipeline.fetch.common import RawStore


@pytest.fixture
def released(tmp_path):
    """One BEA table downloaded on two days, each in its own release."""
    raw, manifest, out = tmp_path / "raw", tmp_path / "manifest.csv", tmp_path / "archive"
    old = RawStore(raw, "bea", date(2026, 12, 20)).save("T1", {}, b"old")
    archive.build(raw, manifest, out, "raw-2026-12-20", {"bea"})
    new = RawStore(raw, "bea", date(2026, 12, 21)).save("T1", {}, b"new")
    archive.build(raw, manifest, out, "raw-100-1", {"bea"})
    return (
        tmp_path,
        [p.relative_to(raw).as_posix() for p in (old, new)],
        list(archive.read_manifest(manifest).values()),
    )


def test_the_newest_copy_is_downloaded_and_checked(released):
    folder, (old, new), rows = released
    [row] = releases.wanted(rows)
    assert (row["file"], row["release"]) == (new, "raw-100-1")
    assert {r["file"] for r in releases.wanted(rows, everything=True)} == {old, new}
    assert releases.unpack(folder / "archive" / "raw-100-1.tar.gz", [row], folder / "mine") == (1, [])
    assert (folder / "mine" / new).read_bytes() == b"new" and (folder / "mine" / new).with_suffix(
        ".meta"
    ).exists()
    assert len(RawStore(folder / "mine", "bea").latest()) == 1


def test_a_file_that_is_not_the_one_listed_is_not_written(released):
    folder, _, rows = released
    [row] = releases.wanted(rows)
    good, [problem] = releases.unpack(
        folder / "archive" / "raw-100-1.tar.gz", [row | {"sha256": "0" * 64}], folder / "mine"
    )
    assert good == 0 and "SHA-256" in problem and not (folder / "mine").exists()
    good, [problem] = releases.unpack(folder / "archive" / "raw-2026-12-20.tar.gz", [row], folder / "mine")
    assert good == 0 and "not in the release" in problem


def test_a_file_already_there_is_never_replaced(released):
    folder, (_, new), rows = released
    mine = folder / "mine" / new
    mine.parent.mkdir(parents=True)
    mine.write_bytes(b"my own download")
    good, [problem] = releases.unpack(
        folder / "archive" / "raw-100-1.tar.gz", releases.wanted(rows), folder / "mine"
    )
    assert good == 0 and "kept" in problem and mine.read_bytes() == b"my own download"


def test_copies_of_a_day_are_put_in_order():
    def row(file, release):
        return {
            "file": f"bls/2026-12-24/{file}",
            "source": "bls",
            "retrieved": "2026-12-24",
            "sha256": file + release,
            "release": release,
        }

    rows = [
        row("t_a_r2.json", "raw-9-1"),
        row("t_a.json", "raw-10-1"),
        row("t_a_r10.json", "raw-9-1"),
        row("t_a.json", "raw-2026-12-24"),
    ]
    assert [r["sha256"] for r in releases.wanted(rows)] == [
        "t_a.jsonraw-10-1"
    ]  # the later run wins, 10 after 9
    assert releases.wanted(rows[::2])[0]["file"].endswith("_r10.json")


def test_the_manifest_names_a_release_for_every_file_and_the_publishers_left_out_are_named():
    rows = list(archive.read_manifest(config.MANIFEST).values())
    assert rows and all(r["release"].startswith("raw-") and len(r["sha256"]) == 64 for r in rows)
    sources = config.load("sources")
    assert {r["source"] for r in rows} == archive.allowed(sources) - unread(sources)
    named = " ".join(releases.left_out(sources))
    assert "Michigan" in named and "Atlanta" in named and "Treasury" not in named


def unread(sources):
    """Sources that read the files of another one (`folder`), and so have none of their own."""
    return {
        s["id"]
        for part in ("external", "labor_external", "activity_external")
        for s in sources[part]
        if s.get("folder", s["id"]) != s["id"]
    }


def test_a_release_that_is_gone_is_said_plainly(monkeypatch, tmp_path):
    import io

    import requests

    response = requests.Response()
    response.status_code, response.raw = 404, io.BytesIO()
    monkeypatch.setattr(requests, "get", lambda *_, **__: response)
    with pytest.raises(releases.FetchError, match="HTTP 404"):
        releases.download("https://x.test/repo", "raw-1", tmp_path)
    assert not list(tmp_path.iterdir())


def test_an_archive_holds_what_was_downloaded(released):
    folder, (_, new), _ = released
    with tarfile.open(folder / "archive" / "raw-100-1.tar.gz") as tar:
        assert new in tar.getnames()
