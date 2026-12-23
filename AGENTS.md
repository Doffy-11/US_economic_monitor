# AGENTS.md: US Inflation Monitor

Instructions for coding agents (Codex and others) working in this repository.
Read this file fully before every task. The full project plan is in `docs/PLAN.md`;
method details and references are in `docs/METHODS.md`; what every page must meet is in
`docs/STANDARDS.md`; past choices and their reasons are in `docs/DECISIONS.md`.

## What this project is

A public, static website that monitors US inflation. It is refreshed after every CPI
and PCE release. It distills BLS and BEA component data into clear measures,
using arithmetic on published indexes and weights only, beside Federal Reserve Bank and Treasury
series shown as published. Its pages are grouped by short topics; `docs/PLAN.md` lists them, their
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
  categories.yaml        # single source of truth for CPI and PCE components, groupings, weights
  sources.yaml           # every series ID, its source, units and frequency
  page.yaml              # reference values, breadth thresholds and marker rules used on the page
  release_calendar.yaml  # BLS and BEA release dates for the current year
pipeline/
  fetch/                 # one module per source: bls.py, bea.py, external.py (Fed Banks, Treasury); fed_csv.py is for internal checks only
  transform/             # cleaning, seasonal adjustment checks, rebasing, annualizing
  measures/              # one module per measure: rates.py, contributions.py, deviation.py, breadth.py ...
  validate/              # checks: sums, published aggregates, tolerances
  export/                # writes data/processed/*.json and *.csv for the site
data/
  raw/<source>/<YYYY-MM-DD>/   # files as downloaded, never edited; git-ignored, kept as release assets
  raw_manifest.csv             # every archived raw file: source, retrieval date, SHA-256
  internal/                    # Cleveland Fed comparison data; git-ignored, never displayed
  processed/                   # outputs read by the site, each with an as_of field
  validation/                  # revisions.csv; one report per run (git-ignored, kept as release assets)
notes/                   # release notes (release-YYYY-MM-DD.md) and dated "My read" notes, by hand
site/                    # static front end (Astro + Observable Plot)
tests/
docs/
  PLAN.md
  METHODS.md              # developer reference; site/content/methods.md is the readers' version: keep both in step
  DESIGN.md              # design system: type, colours, layout, shared parts
  STANDARDS.md           # what every page must meet, with the test for each line
  DECISIONS.md           # each choice: what, why, what it replaced
  permission-requests.md # drafts, not sent
.github/workflows/
  update.yml             # started by hand until launch; then a daily calendar check
  deploy.yml             # builds the site and deploys to GitHub Pages; started by hand until launch
```

## Commands

- `make update`: fetch, transform, compute, validate, export (stops on any failure)
- `make outside`: fetch the outside sources alone (`ONLY="michigan richmond"` for some), then recompute from stored BLS and BEA files
- `make test`: unit tests (pytest)
- `make validate`: run only the checks (sums, published aggregates, licences)
- `make site`: build the static site locally into `site/dist/`

Run `make test` and `make validate` before you finish any task that touches the pipeline.
Run `make site` and check the affected page before you finish any task that touches the front end.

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
   non-zero, nothing is exported, and the site keeps the last good build.
   Missing months (for example the October 2025 CPI, never published) follow the documented
   gap rule for each measure; never fill a gap silently.
6. **No hard-coded numbers** in charts, headline sentences or captions. Everything shown comes
   from `data/processed/`.
7. **One mapping file.** Component lists, groupings and weights live only in
   `config/categories.yaml`. Do not redefine categories inside modules.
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
| Inflation by goods, housing and services: contributions to core | measures/core_parts.py | The gap between the sum and published core stays within tolerance and is stated on the page |
| Deviation from own trend | measures/deviation.py | Component deviations add up to the aggregate's deviation |
| Breadth above thresholds (share of core spending with 12-month inflation above 3%, 5% and 7%; thresholds in config/page.yaml) | measures/breadth.py | Shares stay between 0 and 100% and fall as the threshold rises |
| Acceleration share (3-month pace above 12-month pace) | measures/breadth.py | Spending shares add up to 100% |
| Base effects and path to 2% | measures/path.py | Reproduces the published 12-month rate; labelled on the page as arithmetic scenarios, not forecasts |
| Simple splits: core goods, shelter, services ex shelter | measures/splits.py | Match published aggregates where they exist; CPI services ex shelter is derived (docs/METHODS.md) |
| Median and trimmed-mean CPI and PCE (own calculation, Cleveland Fed and Dallas Fed methods cited) | measures/trimmed.py | Compared internally with the Cleveland Fed series, which is never displayed; gaps reported |

Tolerances are defined in `config/sources.yaml`. Do not loosen a tolerance to make a test pass;
report the gap instead.

## Page rules

**Read `docs/STANDARDS.md` before any page work.** It lists what every page must meet and the test
for each line. `docs/DESIGN.md` holds the look, the page template and the shared parts. Do not
restate their rules here or anywhere else: link to them.

- **Add an entry to `docs/DECISIONS.md` whenever a choice changes:** what, why, what it replaced.
  If the reason is not known, write "reason not recorded"; never invent one.
- Use the shared components (settings bar, dates, tables, charts, panels) before writing a new one.
- Code never writes interpretation. It is written by the author only: the release note, and an
  optional dated "My read" line per page, stored as Markdown in `notes/` and shown only if dated
  for the latest release.
- Interactivity is optional for the reader: the default view must tell the whole story without a
  click. Build a chart is the only page where readers choose their own series. Larger data for
  a control is loaded the first time it is used, never with the default view.

## How to work on a task

1. Read the task, this file, the relevant section of `docs/PLAN.md` and, for page work,
   `docs/STANDARDS.md`.
2. Keep each change small and focused on one measure, one fetcher or one page section.
3. Write or update tests for what you change.
4. Run the relevant `make` commands and include their results in your summary.
5. In your summary, state: what changed, what you tested, any validation gaps, and anything
   you were unsure about. Do not claim a measure matches its published counterpart unless the
   checks show it.

## Definition of done

- Tests pass and every check for the affected measures is within tolerance.
- Every displayed series has a confirmed licence and attribution in `config/sources.yaml`.
- `docs/METHODS.md` is updated if a method changed.
- Front-end changes meet `docs/STANDARDS.md`, and `docs/DECISIONS.md` has an entry for any choice that changed.
- No secrets, no hard-coded figures, no edits to `data/raw/`.

## Out of scope unless a task says otherwise

- Our own model-based trends (DFM-SV, UCSV, survey-anchored) and driver decompositions. Those the
  Federal Reserve Banks publish may be shown as published, under rule 3, and never transformed.
- Nowcasting or forecasting models (last step of the plan).
- Countries other than the United States.
- Paid, copyrighted or licence-restricted data of any kind, unless written permission is
  recorded in `config/sources.yaml`.
- Any backend server, database or user accounts.
