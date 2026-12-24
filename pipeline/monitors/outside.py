"""Downloads the outside sources of a monitor (Federal Reserve, Treasury, Census Bureau and others)."""

import sys
from concurrent.futures import ThreadPoolExecutor

from pipeline import config
from pipeline.fetch import external
from pipeline.fetch.common import redact_all


def download(specs: list[dict], refresh: bool) -> None:
    """Outside files: a failure, of any kind, is reported and never stops the BLS and BEA update."""

    def one(spec):
        try:
            return len(external.fetch(spec, config.RAW_DIR, refresh)), None
        except Exception as exc:  # noqa: BLE001 - another publisher's site can fail in any way
            return 0, redact_all(f"{type(exc).__name__}: {exc}")

    with ThreadPoolExecutor(6) as pool:  # a site that does not answer holds up only its own source
        for spec, (count, problem) in zip(specs, pool.map(one, specs)):
            if problem:
                print(
                    f"fetch: {spec['id']}: not updated, the last good data stay ({problem})", file=sys.stderr
                )
            else:
                print(f"fetch: {spec['id']}: {count} file{'s' if count > 1 else ''}")
