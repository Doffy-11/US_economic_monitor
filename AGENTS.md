# AGENTS.md: US Economic Monitor

Instructions for coding agents (Codex and others) working in this repository.
Read this file fully before every task. The full project plan is in `docs/PLAN.md`;
method details and references are in `docs/METHODS.md`; what worked, what did not and what to reuse
for a new page is in `docs/PLAYBOOK.md`; past choices and their reasons are in `docs/DECISIONS.md`.

## What this project is

A public, static website with three monitors: Inflation, Labor market and Real activity (live;
Real activity grows one step at a time, in `docs/PLAN.md`). It is updated automatically after each release. It distills
BLS and BEA data into clear measures, using arithmetic on published indexes and weights only, beside
Federal Reserve Bank, Treasury and other series shown as published. Its pages are grouped by short topics; `docs/PLAN.md` lists them, their
state and the order of work (`site/src/lib/topics.js` is the list the site uses). There is no server: a scheduled Python pipeline writes data files, and a
static front end draws the charts from those files.

Our own measures have no statistical models. Do not add model-based trends (DFM-SV, UCSV),
driver decompositions, forecasting or nowcasting code unless a task explicitly asks for it.

## Repository layout

```
AGENTS.md
Makefile                 # make update, make test, make validate, make site
pyproject.toml
config/
  labor.yaml, activity.yaml  # the indicators of the Labor market and Real activity monitors, one line each
  industries.yaml        # the industries of the jobs report: codes, names, nesting; the diffusion indexes
  categories.yaml        # single source of truth for CPI and PCE components, groupings, weights
  sources.yaml           # every series ID, its source, units and frequency
  page.yaml              # reference values, breadth thresholds and marker rules used on the page
  release_calendar.yaml  # release dates and FOMC meetings; read by pipeline/due.py (releases only) and the site; add the next year's each December
pipeline/
  fetch/                 # one module per source: bls.py, bea.py, external.py (Fed Banks, Treasury); fed_csv.py is for internal checks only; releases.py is `make raw`
  run.py                 # runs each monitor on its own
  months.py              # month arithmetic on "YYYY-MM", used by every module
  due.py                 # what the release calendar says is out and not in the data yet
  changed.py             # what a run changed: decides what is saved and published
  summary.py             # the one line that ends each automatic run
  archive.py             # packs the raw files that may be public for a release
  monitors/              # one module per monitor: its downloads, checks and export
  measures/              # one module per measure: rates.py, contributions.py, breadth.py ...
  validate/              # checks: sums, published aggregates, tolerances
  export/                # writes data/processed/*.json and *.csv for the site
data/
  raw/<source>/<YYYY-MM-DD>/   # files as downloaded, never edited; git-ignored; those of the US government are release assets
  raw_manifest.csv             # every raw file in a public release: source, retrieval date, SHA-256, release
  internal/                    # Cleveland Fed comparison data; git-ignored, never displayed
  processed/                   # outputs read by the site, each with an as_of field; labor/ and activity/ hold the other monitors'
  validation/                  # revisions.csv; one report per run (git-ignored, kept as release assets)
notes/                   # dated "My read" notes, by hand
site/                    # static front end (Astro + Observable Plot)
tests/
docs/
  PLAN.md
  METHODS.md              # developer reference; site/content/methods.md is the readers' version: keep both in step
  DESIGN.md              # design system: type, colours, layout, shared parts
  PLAYBOOK.md            # what worked, what did not, what to reuse for a new page
  DECISIONS.md           # each choice: what, why, what it replaced
  permission-requests.md # drafts, not sent
.github/workflows/
  update.yml             # automatic: BLS and BEA on release mornings, every source on weekday evenings; or by hand
  checks.yml             # on every pull request and push to main: `make check`, all tests and the site build
  deploy.yml             # builds the site and deploys to GitHub Pages; started by update.yml, or by hand after a page change
```

## Commands

- `make update`: fetch, transform, compute, validate, export (stops on any failure)
- `make outside`: fetch the outside sources alone (`ONLY="michigan richmond"` for some), then recompute from stored BLS and BEA files
- `make raw`: download the public raw files from this project's GitHub releases and check their SHA-256; no API key needed
- `make recompute`: check and export from the files in `data/raw`, and name what differs from the last commit
- `make check`: the code itself, with ruff (Python) and Prettier (site); `make format` puts it in shape
- `make test`: unit tests (pytest)
- `make validate`: run only the checks (sums, published aggregates, licences)
- `make site`: build the static site locally into `site/dist/`

## Stack

- Python 3.12, pandas, numpy, requests, pyyaml, pytest. Add a dependency only if a
  task needs it, and pin it in `pyproject.toml`.
- Front end: Astro with Observable Plot. Plain CSS with the variables in `site/src/styles/tokens.css`.
  No UI component libraries, no CSS frameworks, no chart themes from other libraries.
- API keys (BLS, BEA) come from environment variables `BLS_API_KEY` and `BEA_API_KEY`. In CI
  they come from GitHub Secrets. Never write a key into code, config or logs.

## Rules that must never be broken

1. **Raw data is never edited.** Save every download as received under
   `data/raw/<source>/<retrieval date>/`. All changes happen downstream.
2. **Every output carries its as-of date** and the retrieval date of each input it used.
3. **Licence before display.** A series may appear on the page only if `config/sources.yaml`
   records a confirmed licence and its attribution text. Never add ISM, University of Michigan,
   Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi, Bloomberg or other licensed data
   without written permission recorded there. Do not use FRED as a source: its terms forbid
   storing its data. Federal Reserve Bank data may be shown when the Bank's own terms allow
   non-commercial reuse with credit: record the terms, the link and the date checked in
   `config/sources.yaml`, credit the Bank by name, and fetch from the Bank, never from FRED.
   Third-party data keep their own terms: they are excluded from our CC BY license
   (`LICENSE-CONTENT.md`), and the page says so.
4. **Revisions are logged, not hidden.** When BLS or BEA revise data or seasonal factors,
   the processed series is replaced and the change is written to `data/validation/revisions.csv`.
5. **A failed check stops the run.** If any check misses its tolerance, `make update` exits
   non-zero, the monitor it belongs to exports nothing, and that monitor keeps its last good data. The other
   monitors still update (`docs/DECISIONS.md`).
   Missing months (for example the October 2025 CPI, never published) follow the documented
   gap rule for each measure; never fill a gap silently.
6. **No hard-coded numbers** in charts, headline sentences or captions. Everything shown comes
   from `data/processed/`.
7. **One mapping file.** Component lists, groupings and weights live only in
   `config/categories.yaml` (prices), `config/industries.yaml` (jobs) and `config/activity.yaml` (GDP). Do not redefine categories inside modules.
8. **Do not change a method silently.** Any change to how a measure is computed updates
   `docs/METHODS.md` in the same commit, with a one-line reason.
9. **Browser numbers match the pipeline.** Every number computed in the browser must equal the
   pipeline's to the published precision, with a test for each control that compares them.

## Measures and their checks

All our own measures are arithmetic on published indexes and weights. No models are estimated.

| Measure | Module | Check |
| --- | --- | --- |
| Annualized rates (1, 3, 6, 12 months) | measures/rates.py | Matches published 1 and 12-month changes |
| Contributions to CPI and PCE | measures/contributions.py | Components add up to the aggregate within tolerance; residual shown as "other" |
| CPI breakdown: weights, rates and contributions of every item | measures/cpi_breakdown.py | Contributions match the effects BLS publishes; a number further off than the tolerance is not shown |
| Contributions over time on the PCE and CPI pages: food and energy, core goods, housing and other core services to headline, the last three to core | measures/core_parts.py | The gap between the sum and the published rate stays within tolerance and is stated on the page |
| What moved this month: each component's contribution against its average over the prior 12 months | measures/contributions.py | The differences add up to the aggregate's difference |
| Breadth above thresholds (share of core spending with 12-month inflation above 3%, 5% and 7%; thresholds in config/page.yaml) | measures/breadth.py | Shares stay between 0 and 100% and fall as the threshold rises |
| Acceleration share (3-month pace above 12-month pace) | measures/breadth.py | Spending shares add up to 100% |
| Base effects and path to 2% | measures/path.py | Reproduces the published 12-month rate; labelled on the page as arithmetic scenarios, not forecasts |
| Simple splits: core goods, shelter, services ex shelter | measures/splits.py | Match published aggregates where they exist; CPI services ex shelter is derived (docs/METHODS.md) |
| Labor market: changes in jobs, percentages, hours, wages and labor costs, flow rates, openings per unemployed person, Sahm rule | measures/labor.py | Changes match those BLS publishes; industries add up to total nonfarm; rates and ratios match the published ones |
| Jobs by industry: changes, shares, contributions, the calculated "Other" | measures/industries.py | Changes match those BLS publishes; the parts of each industry add up to it within rounding |
| Real activity: growth rates of BEA's real series; real retail sales, real personal income, real orders and shipments (a published amount divided by a price index) | measures/activity.py | q/q ann. of real GDP and its components matches BEA's, last 24 quarters; labor productivity matches BLS's, last 24 quarters; industrial production matches the changes in the Board's release |
| Contributions to the m/m of real consumer spending, by category | measures/spending.py | They add up to BEA's m/m within tolerance, stated on the page; they match the ones BEA publishes, last 24 months |
| Contributions to real GDP growth, as BEA publishes them, summed into two splits | measures/activity.py | Each split adds up to the published growth within BEA's rounding |
| Median and trimmed-mean CPI and PCE (own calculation, Cleveland Fed and Dallas Fed methods cited) | measures/trimmed.py | Compared internally with the Cleveland Fed series, which is never displayed; gaps reported |

Tolerances are defined in `config/sources.yaml`. Do not loosen a tolerance to make a test pass;
report the gap instead.

## Page rules

`docs/DESIGN.md` holds the look, the page template, the shared parts and the number formats. Do not
restate its rules here or anywhere else: link to it.

- **Add an entry to `docs/DECISIONS.md` whenever a choice changes:** what, why, what it replaced.
  If the reason is not known, write "reason not recorded"; never invent one.
- Use the shared components (settings bar, dates, tables, charts, panels) before writing a new one.
- Code never writes interpretation. It is written by the author only: an
  optional dated "My read" line per page, stored as Markdown in `notes/` and shown only if dated
  for the latest release.
- Interactivity is optional for the reader: the default view must tell the whole story without a
  click. Build a chart is the only page where readers choose their own series. Larger data for
  a control is loaded the first time it is used, never with the default view.

## Working steps

- Page change: `make site`, look at the changed page on desktop and phone, merge, deploy, one look
  live.
- Data or calculation change: also `make test` and `make validate`.
- The browser tests and Lighthouse stay in the repo, but run only before launch or when the owner
  asks.
- Do not add new processes, documents or checklists unless the owner asks.

## Out of scope unless a task says otherwise

- Our own model-based trends (DFM-SV, UCSV, survey-anchored) and driver decompositions. Those the
  Federal Reserve Banks publish may be shown as published, under rule 3, and never transformed.
- Nowcasting or forecasting models of our own.
- Countries other than the United States.
- Paid, copyrighted or licence-restricted data of any kind, unless written permission is
  recorded in `config/sources.yaml`.
- Any backend server, database or user accounts.
