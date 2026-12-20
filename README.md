# US Inflation Monitor

A data pipeline, and later a public page, that tracks US CPI and PCE inflation from BLS and
BEA component data. Plan: `docs/PLAN.md`. Methods: `docs/METHODS.md`.

```
python3.12 -m venv .venv && .venv/bin/pip install -e ".[dev]"
export BLS_API_KEY=... BEA_API_KEY=...
make update     # fetch, compute, validate, export (REFRESH=1 to download again today)
make test
make validate
make preview    # build the page and serve it at http://localhost:4321 (needs Node)
```

Raw downloads are not in git. Each run of the update workflow attaches them to a GitHub
release with its validation report, and `data/raw_manifest.csv` lists every file with its SHA-256.

Code: MIT (`LICENSE`). Site text and charts: CC BY 4.0 (`LICENSE-CONTENT.md`).
