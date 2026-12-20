import json
from datetime import date

import pytest
import requests

from pipeline.fetch import bea, bls, common, fred
from pipeline.fetch.common import FetchError, RawStore

KEY = "SECRET-KEY-123"
BLS = {
    "url": "https://bls.test",
    "history_start": 2007,
    "history_max_age_days": 365,
    "limits": {
        "registered": {"queries_per_day": 500, "series_per_query": 50, "years_per_query": 20},
        "unregistered": {"queries_per_day": 25, "series_per_query": 25, "years_per_query": 10},
    },
}
BEA = {"url": "https://bea.test", "tables": [{"table": "T1", "dataset": "NIPA", "history_start": 2025}]}
FRED = {"url": "https://fred.test", "storage_permitted": True}


class Server:
    """Stands in for requests.request and records every call."""

    def __init__(self, monkeypatch, reply):
        self.calls, self.reply = [], reply
        monkeypatch.setattr(requests, "request", self)
        monkeypatch.setattr(common.time, "sleep", lambda _: None)

    def __call__(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        result = self.reply(url, kwargs)
        if isinstance(result, Exception):
            raise result
        status, body = result
        response = requests.Response()
        response.status_code = status
        response._content = body if isinstance(body, bytes) else json.dumps(body).encode()
        return response


def store(tmp_path, source="bls", day=date(2026, 12, 20)):
    return RawStore(tmp_path, source, day)


def bls_row(value="100.0", **extra):
    return {"year": "2026", "period": "M11", "value": value, "footnotes": [{}], **extra}


def bls_reply(url, kwargs):
    series = [{"seriesID": s, "data": [bls_row()]} for s in kwargs["json"]["seriesid"]]
    return 200, {"status": "REQUEST_SUCCEEDED", "message": [], "Results": {"series": series}}


def bea_payload(key=KEY):
    row = {"SeriesCode": "DPCERG", "TimePeriod": "2026M10", "DataValue": "1,234.5"}
    return {"BEAAPI": {"Request": {"UserID": key}, "Results": {"Data": [row, {**row, "TimePeriod": "2026M09", "DataValue": "---"}]}}}


# --- raw store


def test_save_never_overwrites(tmp_path):
    s = store(tmp_path)
    first, second = s.save("x", {"a": 1}, b"one"), s.save("x", {"a": 1}, b"two")
    assert first.read_bytes() == b"one" and second.read_bytes() == b"two"
    assert first.parent == tmp_path / "bls" / "2026-12-20"
    assert s.latest() == [second]


def test_revisions_sort_numerically(tmp_path):
    s = store(tmp_path)
    paths = [s.save("x", {}, str(i).encode()) for i in range(11)]
    assert s.latest() == [paths[-1]]


def test_body_is_stored_byte_for_byte(tmp_path):
    body = b'{"a":  1,\r\n "b": "\xc3\xa9"}'
    assert store(tmp_path).save("x", {}, body, KEY).read_bytes() == body


def test_cache_respects_age(tmp_path):
    store(tmp_path, day=date(2026, 1, 1)).save("x", {}, b"1")
    later = store(tmp_path, day=date(2026, 1, 11))
    assert later.cached("x", {}, 10) and not later.cached("x", {}, 9)
    assert not later.cached("x", {"other": 1}, 10)


# --- HTTP


def test_errors_do_not_leak_the_key(monkeypatch):
    server = Server(monkeypatch, lambda *_: requests.ConnectionError(f"failed: /?UserID={KEY}"))
    with pytest.raises(FetchError) as error:
        common.http("GET", "https://x.test", secret=KEY)
    assert KEY not in str(error.value) and len(server.calls) == 3


def test_client_errors_are_not_retried(monkeypatch):
    server = Server(monkeypatch, lambda *_: (403, b"no " + KEY.encode()))
    with pytest.raises(FetchError, match="403") as error:
        common.http("GET", "https://x.test", secret=KEY)
    assert KEY not in str(error.value) and len(server.calls) == 1


# --- BLS


def test_year_windows():
    assert bls.year_windows(2007, 2026, 10) == [(2007, 2016), (2017, 2026)]
    assert bls.year_windows(2007, 2027, 10) == [(2007, 2007), (2008, 2017), (2018, 2027)]


def test_bls_batches_and_caches(monkeypatch, tmp_path):
    server = Server(monkeypatch, bls_reply)
    ids = [f"S{i:02d}" for i in range(60)]
    bls.fetch(BLS, ids, store(tmp_path), None)
    assert len(server.calls) == 6  # 3 batches, 2 windows
    assert max(len(c[2]["json"]["seriesid"]) for c in server.calls) == 25
    bls.fetch(BLS, ids, store(tmp_path), None)
    assert len(server.calls) == 6  # same day: nothing new
    bls.fetch(BLS, ids, store(tmp_path), None, refresh=True)
    assert len(server.calls) == 9  # refresh: current window only
    bls.fetch(BLS, ids, store(tmp_path, day=date(2026, 12, 21)), None)
    assert len(server.calls) == 12  # next day: current window only


def test_bls_key_is_sent_but_not_saved(monkeypatch, tmp_path):
    server = Server(monkeypatch, bls_reply)
    bls.fetch(BLS, ["S1"], store(tmp_path), KEY)
    sent = server.calls[0][2]["json"]
    assert sent["registrationkey"] == KEY and sent["calculations"] is True
    assert all(KEY not in p.read_text() for p in tmp_path.rglob("*") if p.is_file())


def test_bls_daily_limit():
    with pytest.raises(FetchError, match="daily limit"):
        bls.plan(BLS, [f"S{i}" for i in range(1000)], 2026, False)


@pytest.mark.parametrize(
    "payload",
    [
        {"status": "REQUEST_NOT_PROCESSED", "message": ["daily threshold reached"], "Results": {}},
        {"status": "REQUEST_SUCCEEDED", "message": ["Series does not exist"], "Results": {"series": [{"seriesID": "S1", "data": []}]}},
        {"status": "REQUEST_SUCCEEDED", "message": ["Year range has been reduced"], "Results": {"series": [{"seriesID": "S1", "data": [bls_row()]}]}},
    ],
)
def test_bls_bad_responses_are_rejected_and_not_saved(monkeypatch, tmp_path, payload):
    Server(monkeypatch, lambda *_: (200, payload))
    with pytest.raises(FetchError):
        bls.fetch({**BLS, "history_start": 2020}, ["S1"], store(tmp_path), None)
    assert not list(tmp_path.rglob("*.json"))


def test_bls_parse():
    rows = [
        bls_row("-", footnotes=[{"code": "X", "text": "Data unavailable"}]),
        {**bls_row("101.5"), "period": "M10",
         "calculations": {"pct_changes": {"1": "0.3", "12": "-"}},
         "aspects": [{"name": "Relative Importance", "value": "35.6"}]},
        {**bls_row(), "period": "M13"},
    ]
    out = bls.parse({"Results": {"series": [{"seriesID": "S1", "data": rows}]}})["S1"]
    assert set(out) == {"2026-10", "2026-11"}
    assert out["2026-11"]["value"] is None and out["2026-11"]["footnotes"] == ["Data unavailable"]
    assert out["2026-10"]["pct_changes"] == {1: 0.3, 12: None}
    assert out["2026-10"]["aspects"] == {"Relative Importance": "35.6"}


# --- BEA


def test_bea_removes_the_echoed_key_only(monkeypatch, tmp_path):
    server = Server(monkeypatch, lambda *_: (200, bea_payload()))
    [path] = bea.fetch(BEA, store(tmp_path, "bea"), KEY)
    assert path.read_bytes() == json.dumps(bea_payload("REDACTED")).encode()
    meta = path.with_suffix(".meta").read_text()
    assert KEY not in meta and json.loads(meta)["api_key_redacted"] is True
    assert server.calls[0][2]["params"]["Year"] == "2025,2026"
    bea.fetch(BEA, store(tmp_path, "bea"), KEY)
    assert len(server.calls) == 1


@pytest.mark.parametrize(
    "payload",
    [
        {"BEAAPI": {"Results": {"Error": {"APIErrorDescription": "bad table"}}}},
        {"BEAAPI": {"Error": {"APIErrorDescription": "bad key"}}},
        {"BEAAPI": {"Results": {"Data": []}}},
    ],
)
def test_bea_errors_inside_a_200_response(monkeypatch, tmp_path, payload):
    Server(monkeypatch, lambda *_: (200, payload))
    with pytest.raises(FetchError):
        bea.fetch(BEA, store(tmp_path, "bea"), KEY)
    assert not list(tmp_path.rglob("*.json"))


def test_bea_needs_a_key(tmp_path):
    with pytest.raises(FetchError, match="BEA_API_KEY"):
        bea.fetch(BEA, store(tmp_path, "bea"), None)


def test_bea_parse():
    assert bea.parse(bea_payload()) == {"DPCERG": {"2026-10": 1234.5, "2026-09": None}}


# --- FRED


def fred_reply(notes):
    def reply(url, _):
        if url.endswith("observations"):
            return 200, {"observations": [{"date": "2026-10-01", "value": "1.5"}, {"date": "2026-11-01", "value": "."}]}
        return 200, {"seriess": [{"id": "X", "notes": notes}]}

    return reply


def test_fred_fetch_and_parse(monkeypatch, tmp_path):
    server = Server(monkeypatch, fred_reply("Public domain"))
    paths = fred.fetch(FRED, ["X"], store(tmp_path, "fred"), KEY)
    assert fred.parse(json.loads(paths[1].read_bytes())) == {"2026-10-01": 1.5, "2026-11-01": None}
    fred.fetch(FRED, ["X"], store(tmp_path, "fred"), KEY)
    assert len(server.calls) == 2


def test_fred_refuses_copyrighted_series(monkeypatch, tmp_path):
    Server(monkeypatch, fred_reply("Copyright, Some Company"))
    with pytest.raises(FetchError, match="copyright"):
        fred.fetch(FRED, ["X"], store(tmp_path, "fred"), KEY)
    assert not list(tmp_path.rglob("*.json"))


def test_fred_refuses_to_store_without_permission(monkeypatch, tmp_path):
    server = Server(monkeypatch, fred_reply(""))
    with pytest.raises(FetchError, match="not permitted"):
        fred.fetch({**FRED, "storage_permitted": False}, ["X"], store(tmp_path, "fred"), KEY)
    assert not server.calls
