# US Economic Monitor

A public, static site with three monitors of the US economy: Inflation, the Labor market and
Real activity. Inflation is tracked from BLS and BEA component data, with credited Federal Reserve Bank
and Treasury series shown as published. The site uses arithmetic on published indexes and weights
only: no models, no forecasts. It updates itself after each release. Address:
https://doffy-11.github.io/US_economic_monitor/. Plan: `docs/PLAN.md`. Methods: `docs/METHODS.md`. Design:
`docs/DESIGN.md`.

## Pages

The home page has the latest figures of each monitor. Labor market (`/labor/`):

- **Overview:** the latest figures, jobs added and the unemployment rate, and the next releases.
- **Compare labor market measures:** 232 measures in one table, for any month or a run of months.
- **Unemployment and participation**, **Openings, hiring and quits**, and **Wages and labor costs:** one chart each, with a switch.
- **Jobs:** how many jobs each part of the economy adds, month by month; or every industry of the BLS jobs report, nested, with its
  jobs, changes and contribution, by month or between two dates, and its history.
- **What moved in jobs this month:** each industry's change against its prior 12 months.
- **Breadth of hiring:** the BLS diffusion index.

Real activity (`/activity/`):

- **Overview:** the latest figures, the two GDP nowcasts, and one chart with a switch.
- **Compare real activity measures:** 85 measures in one table, for one period or by month or quarter.
- **GDP:** contributions to real GDP growth, and every component by quarter, with its history.
- **GDP nowcasts:** the Atlanta Fed's and the New York Fed's estimates of this quarter, and of past quarters beside BEA's first estimate.
- **Consumers:** real spending, by category too, retail sales, income and the saving rate.
- **Housing:** permits, starts, completions, homes under construction, new home sales, residential investment and house prices.
- **Business and industry:** investment, orders and shipments, industrial production, capacity utilization, sales, productivity and the plant capacity survey.
- **What moved in consumer spending this month:** each category's contribution to real consumer spending, with its own change in spending and in prices.
- **Breadth of production:** the Federal Reserve Board's diffusion indexes.

Inflation (`/inflation/`), and Build a chart and Methods, which every monitor shares:

- **Overview:** the latest rates, core and headline PCE, what moved and the next releases.
- **Compare inflation measures:** every measure in one table, for any month or a run of months: PCE and CPI,
  their parts, core with more left out, our median and trimmed means, inflation
  breadth, producer and import prices, and the GDP price indexes.
- **PCE** and **CPI**, a page each: what each part adds to inflation, month by month, split by food and energy, core goods, housing
  and other core services, or for core alone, and for PCE by supply and demand and by cyclical and acyclical (the last two from the
  San Francisco Fed, as published); or every category BEA or BLS publishes, nested, with its rate, weight and contribution, as
  bars, by month or as the change between two dates, with its history.
- **Build a chart:** up to eight of the site's series in one view, at any rate they have, monthly
  or quarterly, with one chart per unit, and CSV and PNG downloads.
- **What moved in prices this month:** each component's contribution against its prior 12 months.
- **Inflation breadth:** the share of core spending, or of categories, at or above 3%, 5% and 7%, or
  those categories' contribution, and the share that is speeding up.
- **Inflation expectations:** households, businesses, forecasters, Fed officials, models and bond markets: the
  latest value of each, then the history.
- **Path to 2%:** the monthly pace that brings 12-month inflation to a target, as scenarios.
- **Make your own inflation measure:** PCE inflation without the categories you leave out.
- **Methods and glossary.**

Every view is stored in the link and can be downloaded as CSV (except the Philadelphia Fed survey and GDPNow). Numbers computed in the browser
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

Updates are automatic. `.github/workflows/update.yml` runs in GitHub Actions with the repository secrets
`BLS_API_KEY` and `BEA_API_KEY`: on the mornings of CPI, PPI, import price, GDP, PCE, jobs, job openings, retail sales, housing, factory orders, industrial production, house prices, employment cost, weekly earnings and productivity releases
(`config/release_calendar.yaml`), and every weekday evening for every source. It checks and tests the
new data, then commits and publishes only if a number or a month changed; if anything fails, the site
keeps its last good data and a GitHub issue says so (each monitor is checked on its own). When BLS or BEA data change, their raw files and those of
the Census Bureau, the Treasury, the Federal Reserve Board and the FHFA go in a GitHub release (API keys removed), with the validation
report; `data/raw_manifest.csv` lists them with their SHA-256. `.github/workflows/deploy.yml`
builds `site/` from the committed data and publishes it to GitHub Pages (Settings > Pages >
Source: "GitHub Actions"). For a custom domain, set `domain` in `config/page.yaml`, add a DNS
CNAME record pointing to `doffy-11.github.io`, and enter the domain under Settings > Pages. `noindex: true` in `config/page.yaml` asks search engines not to index any page (on for the
quiet launch); set it to `false` to allow indexing.

Data come from BLS, BEA and the Census Bureau (public domain) and, under their publishers' own terms and with credit, from Federal
Reserve Banks, the Federal Reserve Board, the University of Michigan, Indeed Hiring Lab and the Treasury
(`config/sources.yaml`). The median and trimmed-mean series are our own calculation, not Federal
Reserve series.

## License

Code: MIT (`LICENSE`). Site text and charts: CC BY 4.0 (`LICENSE-CONTENT.md`).
