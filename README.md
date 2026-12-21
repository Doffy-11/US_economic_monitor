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

## Publishing (not yet live)

`.github/workflows/deploy.yml` builds `site/` and deploys it to GitHub Pages, run by hand from
the Actions tab. Before the first run: make the repository public (or use a paid plan), and set
Settings > Pages > Source to "GitHub Actions". For a custom domain, set `domain` in
`config/page.yaml`, add a DNS CNAME record for it pointing to `doffy-11.github.io`, and enter the
same domain under Settings > Pages > Custom domain.

