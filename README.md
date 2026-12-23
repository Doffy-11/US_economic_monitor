# US Inflation Monitor

A public, static site that tracks US inflation from BLS and BEA component data (with credited
Federal Reserve Bank and Treasury series, shown as published), refreshed after
every CPI and PCE release. It uses arithmetic on published indexes and spending weights only: no
models, no forecasts. Plan: `docs/PLAN.md`. Methods: `docs/METHODS.md`. Design: `docs/DESIGN.md`.

## Pages

- **Overview:** the latest rates, core and headline PCE, what moved, the next releases and the latest release note.
- **Compare inflation measures:** every measure in one table, for any month or a run of months: PCE and CPI,
  their parts, core with more left out, our median and trimmed means, inflation
  breadth, producer and import prices, and the GDP price indexes; and "Make your own".
- **Build a chart:** up to eight of the site's series in one view, at any rate they have, monthly
  or quarterly, with one chart per unit, and CSV and PNG downloads.
- **Inflation by category:** every category of PCE or CPI that BEA or BLS publishes, nested, with its rate, weight
  and contribution, as bars, by month or as the change between two dates, and a history panel for each category.
- **Inflation by goods, housing and services:** what each adds to core inflation, month by month.
- **Inflation by supply and demand:** the San Francisco Fed's supply-driven, demand-driven and ambiguous
  contributions, and its cyclical and acyclical core PCE, as published.
- **What moved this month:** each component's contribution against its prior 12 months.
- **Inflation breadth:** the share of core spending, or of categories, at or above 3%, 5% and 7%, or
  those categories' contribution, and the share that is speeding up.
- **Inflation expectations:** households, businesses, forecasters, Fed officials, models and bond markets: the
  latest value of each, then the history.
- **Path to 2%:** the monthly pace that brings 12-month inflation to a target, as scenarios.
- **Release notes**, and **Methods and glossary**.

Every view is stored in the link and can be downloaded as CSV (except the Philadelphia Fed survey). Numbers computed in the browser
are tested against the pipeline.

## Run it

```
python3.12 -m venv .venv && .venv/bin/pip install -e ".[dev]"
export BLS_API_KEY=... BEA_API_KEY=...
make update     # fetch, compute, validate, export (REFRESH=1 to download again today)
make test
make validate
make preview    # build the site and serve it at http://localhost:4321 (needs Node)
```

A failed check stops `make update`, and nothing is exported.

## Data and updates

`.github/workflows/update.yml` runs the pipeline in GitHub Actions with the repository secrets
`BLS_API_KEY` and `BEA_API_KEY`. It commits the outputs only if the data changed, and attaches
the raw downloads (API keys removed) and the validation report to a GitHub release;
`data/raw_manifest.csv` lists every raw file with its SHA-256. `.github/workflows/deploy.yml`
builds `site/` from the committed data and publishes it to GitHub Pages (Settings > Pages >
Source: "GitHub Actions"). For a custom domain, set `domain` in `config/page.yaml`, add a DNS
CNAME record pointing to `doffy-11.github.io`, and enter the domain under Settings > Pages. `noindex: true` in `config/page.yaml` asks search engines not to index any page (on for the
quiet launch); set it to `false` to allow indexing.

Only public-domain data from the U.S. Bureau of Labor Statistics and the U.S. Bureau of Economic
Analysis is shown. The median and trimmed-mean series are our own calculation, not Federal
Reserve series.

## License

Code: MIT (`LICENSE`). Site text and charts: CC BY 4.0 (`LICENSE-CONTENT.md`).
