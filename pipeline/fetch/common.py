"""HTTP access and the raw data store shared by all fetchers.

Raw files are write-once: data/raw/<source>/<retrieval date>/<name>_<request id>.json,
with a .meta sidecar. A second download on the same day gets an _r2, _r3... suffix.
The one change ever made to a response is removing an API key the server echoed back.
"""

import hashlib
import json
import os
import re
import time
from datetime import UTC, date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

REDACTED = b"REDACTED"
_NAME = re.compile(r"^(?P<stem>.+_[0-9a-f]{10})(?:_r(?P<rev>\d+))?\.json$")


class FetchError(RuntimeError):
    """A download failed, or gave something other than the data asked for."""

    pass


def redact_all(text: str) -> str:
    """Remove every configured key from text about to be printed."""
    for name in ("BLS_API_KEY", "BEA_API_KEY"):
        text = redact(text.encode(), os.environ.get(name)).decode()
    return text


def redact(text: bytes, secret: str | None) -> bytes:
    """The text without the key, in capitals or not."""
    if not secret:
        return text
    return re.sub(re.escape(secret.encode()), REDACTED, text, flags=re.IGNORECASE)


def in_words(body: bytes) -> str:
    """The start of an error answer without the tags of a web page: it is read in an issue or a log."""
    text = re.sub(r"<style.*?(</style>|$)|<[^>]*(>|$)", " ", body.decode(errors="replace"), flags=re.S | re.I)
    return " ".join(text.split())


def http(method: str, url: str, *, secret: str | None = None, retries: int = 3, **kwargs) -> bytes:
    """Return the response body. Errors never include the key, which may be in the URL."""
    problem, wait = "", 0
    for attempt in range(retries):
        if attempt:
            time.sleep(wait)
        wait = 2 ** (attempt + 1)
        try:
            response = requests.request(method, url, timeout=120, **kwargs)
        except requests.RequestException as exc:
            problem = redact(str(exc).encode(), secret).decode()
            continue
        if response.status_code == 200:
            return response.content
        problem = f"HTTP {response.status_code}: {in_words(redact(response.content[:300], secret))}"
        if response.status_code == 429 and str(after := response.headers.get("Retry-After", "")).isdigit():
            wait = min(int(after) + 1, 90)  # the publisher says how long to wait
        if response.status_code != 429 and response.status_code < 500:
            break
    raise FetchError(f"{url}: {problem}") from None


def parse_json(body: bytes, label: str) -> dict:
    """The answer as data; stops when it is not JSON, such as an error page."""
    try:
        return json.loads(body)
    except ValueError:
        raise FetchError(f"{label}: response is not JSON") from None


def retrieved_at(path: Path) -> str:
    """When a raw file was downloaded, from the .meta file beside it."""
    return json.loads(path.with_suffix(".meta").read_text(encoding="utf-8"))["retrieved_at"]


EASTERN = ZoneInfo("America/New_York")


def retrieved_on(path: Path) -> str:
    """The day a raw file was downloaded, in US Eastern time, as shown on the site. Folders are
    named by the UTC day, which is a day ahead in the evening. The time is the one recorded beside
    the file; for a file with none, the file's own time, when it fits the folder's day. A copy
    whose time was lost keeps the date of its folder."""
    folder = date.fromisoformat(path.parent.name)
    if path.with_suffix(".meta").exists():
        return datetime.fromisoformat(retrieved_at(path)).astimezone(EASTERN).date().isoformat()
    saved = datetime.fromtimestamp(path.stat().st_mtime, UTC)
    return (saved.astimezone(EASTERN).date() if saved.date() == folder else folder).isoformat()


class RawStore:
    """The downloads of one source, in data/raw/<source>/<day>/. A file is written once and never changed."""

    def __init__(self, root: Path, source: str, today: date | None = None):
        self.dir = Path(root) / source
        self.today = today or datetime.now(UTC).date()

    @staticmethod
    def stem(name: str, request: dict) -> str:
        """The name of a download: what was asked, and a short code of the exact question."""
        digest = hashlib.sha256(json.dumps(request, sort_keys=True).encode()).hexdigest()
        return f"{name}_{digest[:10]}"

    def files(self) -> list[tuple[date, int, str, Path]]:
        """Every stored download, oldest first: (retrieval date, revision, stem, path)."""
        found = []
        for path in self.dir.glob("*/*.json"):
            match = _NAME.match(path.name)
            if match:
                day = date.fromisoformat(path.parent.name)
                found.append((day, int(match["rev"] or 1), match["stem"], path))
        return sorted(found)

    def latest(self) -> list[Path]:
        """Newest copy of each distinct request, oldest first."""
        newest = {stem: path for _, _, stem, path in self.files()}
        return sorted(newest.values(), key=lambda p: (retrieved_at(p), p.name))

    def cached(self, name: str, request: dict, max_age_days: int) -> Path | None:
        """The newest copy of a download, if it is at most `max_age_days` old."""
        stem = self.stem(name, request)
        hits = [(day, path) for day, _, s, path in self.files() if s == stem]
        if hits and (self.today - hits[-1][0]).days <= max_age_days:
            return hits[-1][1]
        return None

    def save(self, name: str, request: dict, body: bytes, secret: str | None = None) -> Path:
        """Write a new file; never touches an existing one. `request` must not hold a key."""
        clean = redact(body, secret)
        folder = self.dir / self.today.isoformat()
        folder.mkdir(parents=True, exist_ok=True)
        stem = self.stem(name, request)
        temporary = folder / f".{stem}.{os.getpid()}.tmp"
        temporary.write_bytes(clean)
        try:
            rev = 1
            while True:
                path = folder / (f"{stem}.json" if rev == 1 else f"{stem}_r{rev}.json")
                try:
                    os.link(temporary, path)  # fails if the file exists
                    break
                except FileExistsError:
                    rev += 1
        finally:
            temporary.unlink()
        meta = {
            "retrieved_at": datetime.now(UTC).isoformat(timespec="microseconds"),
            "request": request,
            "sha256": hashlib.sha256(clean).hexdigest(),
            "api_key_redacted": clean != body,
        }
        path.with_suffix(".meta").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        return path
