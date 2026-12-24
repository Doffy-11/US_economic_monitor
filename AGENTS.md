# AGENTS.md: US Economic Monitor

For anyone, person or coding agent, who works on this code. How each number is made is in
[docs/METHODS.md](docs/METHODS.md); how the pages look is in [docs/DESIGN.md](docs/DESIGN.md).

A scheduled Python pipeline downloads published data, calculates, checks and writes data files. A static
front end draws the site from those files. There is no server. The site's own measures are arithmetic on
published indexes and weights: no statistical models, forecasts or nowcasts.

## Layout

```
config/
  sources.yaml           # every source and series: address, units, terms of use, credit, tolerances, known gaps
  categories.yaml        # components of the CPI and PCE: groupings and weights
  industries.yaml        # industries of the jobs report
  labor.yaml, activity.yaml  # indicators of the Labor market and Real activity monitors
  page.yaml              # author, address, reference values and thresholds shown on the site
  release_calendar.yaml  # release dates and FOMC meetings; add the next year's each December
pipeline/
  run.py                 # runs each monitor on its own
  monitors/              # one module per monitor: downloads, checks, export
  fetch/                 # one module per source; releases.py is `make raw`
  measures/              # one module per measure
  validate/              # checks against published figures
  export/                # writes data/processed/
  months.py              # month arithmetic on "YYYY-MM"
  due.py, changed.py, summary.py, archive.py  # used by the automatic update
data/
  raw/                   # downloads as received; not in git, US government files are in the GitHub releases
  raw_manifest.csv       # those files, with their release and SHA-256
  processed/             # what the site reads
  validation/            # revisions.csv, and a report of each run (not in git)
notes/                   # the author's dated "My read" notes, written by hand
site/                    # Astro and Observable Plot; content/methods.md is the readers' version of docs/METHODS.md
tests/
.github/workflows/       # update.yml (data), deploy.yml (GitHub Pages), checks.yml (every pull request)
```

## Commands

- `make update`: fetch, transform, compute, validate, export (stops on any failure)
- `make outside`: fetch the outside sources alone (`ONLY="michigan richmond"` for some), then recompute from stored BLS and BEA files
- `make raw`: download the public raw files from this project's GitHub releases and check their SHA-256; no API key needed
- `make recompute`: check and export from the files in `data/raw`, and name what differs from the last commit
- `make check`: the code itself, with ruff (Python) and Prettier (site); `make format` puts it in shape
- `make test`: unit tests (pytest)
- `make validate`: run only the checks (sums, published aggregates, licences)
- `make site`: test the site and build it into `site/dist/`; `make preview` also serves it at http://localhost:4321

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
   non-zero, the monitor it belongs to exports nothing and keeps its last good
   data. The other monitors still update.
   Missing months (for example the October 2025 CPI, never published) follow the documented
   gap rule for each measure; never fill a gap silently.
6. **No hard-coded numbers** in charts, headline sentences or captions. Everything shown comes
   from `data/processed/`.
7. **One mapping file.** Component lists, groupings and weights live only in
   `config/categories.yaml` (prices), `config/industries.yaml` (jobs) and `config/activity.yaml` (GDP).
   Do not redefine categories inside modules.
8. **Do not change a method silently.** Any change to how a measure is computed updates
   `docs/METHODS.md` in the same commit, with a one-line reason.
9. **Browser numbers match the pipeline.** Every number computed in the browser must equal the
   pipeline's to the published precision, with a test for each control that compares them.

## Making a change

- A page: `make check` and `make site`, then look at it on a desktop and a phone, in light and dark.
- Data or a calculation: also `make test` and `make validate`.
- Use the shared components (settings bar, dates, tables, charts, panels) before writing a new one.
- Generated text states facts only. Interpretation is written by the author, in `notes/`.
- `site/test/browser/` holds longer browser tests, run by hand: `npm run test:browser`.
