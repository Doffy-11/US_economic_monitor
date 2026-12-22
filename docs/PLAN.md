# US Inflation Monitor: project plan

Dec 20, 2026 · Zo Andriantomanga

## Purpose and scope

The US Inflation Monitor is a public page, refreshed after every CPI and PCE release, that distills BLS and BEA component data into a few clear measures explained in plain words. It starts simple: arithmetic on published indexes and weights, no statistical models, and only sections that free sites do not already cover well.

- **In scope:** US CPI and PCE, headline and core; what moved each month; breadth; the path back to 2%; our own median and trimmed-mean measures; a short note after each release.
- **Out of scope for now:** model-based trend estimates (DFM-SV, UCSV), driver decompositions, the nowcast (a separate tool later), other countries, and any copyrighted or licensed data.
- **Audience:** economists, market analysts and informed readers who want one page they can trust on release day.
- **Home:** a standalone tool, linked from a Tools section on zoandriantomanga.com.

## Setup

The tool is a static website rebuilt by a scheduled Python pipeline, so there is no server to run or pay for. GitHub holds the code, runs the pipeline and hosts the page; the personal site only links to it.

```
Public data (BLS, BEA, Fed CSVs)
  -> GitHub Actions (checks release calendar daily; runs on release days)
  -> Python pipeline (fetch, store raw, compute measures, validate)
  -> only if checks pass: validated outputs (JSON and CSV, as-of stamped)
  -> static site build (Astro + Observable Plot, light and dark themes)
  -> GitHub Pages
  <- linked from the Tools section of your Google Site
```

Nothing publishes unless validation passes; there is no server to maintain\
Public data · BLS, BEA and FRED APIs · Fed CSVs, surveys, rents\
GitHub Actions · Checks the release calendar · daily; runs on release days\
Python pipeline · Fetch, store raw, compute · measures, validate\
only if validation passes\
Validated outputs · JSON and CSV files, · stamped with as-of date\
Static site build · Astro and Observable Plot · light and dark themes\
GitHub Pages · Free hosting on your · own subdomain\
links to each tool\
Personal site · Google Site with a · Tools section

- **Repository:** one public GitHub repo, `us-inflation-monitor`, with `pipeline/` (Python), `data/processed/` and a manifest of raw files (the raw files are release assets, not in git), `site/` (front end), `tests/`, and `docs/` (PLAN.md, METHODS.md), plus AGENTS.md at the root.
- **Pipeline:** Python 3.12 with pandas, numpy and requests; one command (`make update`) runs fetch, transform, compute, validate and export.
- **Schedule:** GitHub Actions checks the BLS and BEA release calendars every morning and runs the full pipeline on release days; a manual trigger is kept for revisions.
- **Front end:** a static site that reads the exported JSON and CSV files and draws the charts in the browser; it rebuilds after each successful pipeline run.
- **Hosting:** GitHub Pages on a subdomain of zoandriantomanga.com, set with one CNAME record at the domain registrar.
- **Writing:** each release note is a Markdown file in the repo, so the archive is versioned with the data.
- **Cost:** zero, apart from the domain you already own.

## Data sources

Only public-domain or freely reusable data appear on the page. Every series gets a license entry and attribution text in `config/sources.yaml`; a series without a confirmed license is not displayed.

| Source | What we use | License status | Access |
| --- | --- | --- | --- |
| BLS | CPI indexes and relative importance weights, PPI by stage, import prices, ECI, average hourly earnings, new tenant rent research index | Public domain (US government) | BLS API v2, free key |
| BEA | Detailed PCE price indexes and nominal spending by category | Public domain (US government) | BEA API, free key |
| US Treasury | Nominal and TIPS yields, used to compute breakevens ourselves | Public domain (US government) | Treasury site |
| Cleveland Fed median and trimmed-mean CPI, median PCE | Internal check on our own calculation only; never displayed or committed | CC BY-SA 4.0 | CSV downloads |
| Regional Fed business surveys | Prices paid and received (Philadelphia, New York, Richmond, Kansas City, Dallas) | Free with attribution; check each bank’s terms | CSV downloads |
| Expectations surveys | NY Fed Survey of Consumer Expectations, Philadelphia Fed SPF | Free with attribution; check terms | CSV downloads |
| Release calendars | BLS and BEA schedules | Public domain | Web pages |

**Not used on the page:** FRED (its terms forbid storing data), Federal Reserve median, trimmed-mean and sticky-price series, ISM, University of Michigan surveys, Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi, Bloomberg and other licensed sources. Public substitutes cover each need: our own median and trimmed-mean CPI and PCE instead of the Fed series, regional Fed prices paid instead of ISM, NY Fed and SPF expectations instead of Michigan, the BLS new tenant rent index instead of private rents, and breakevens computed from Treasury yields.

## Page structure

Phase 1 launches with six sections, each answered by one headline sentence and two or three charts. Each section is its own topic page with its own address, reached from tabs under the masthead; an Overview page lists the latest numbers of each topic and the latest release note. Each section was kept because free sites either do not cover it or cover it only in dense, specialist form.

| # | Section | Question it answers | What it shows | Why it adds value |
| --- | --- | --- | --- | --- |
| 1 | Pulse | What did the latest print say? | Headline and core CPI and PCE side by side, at 1, 3, 6 and 12-month annualized rates | One grouping for both indexes on one screen; most sites show only one |
| 2 | What moved this month | Which components drove the change? | Each component’s contribution, and how far its monthly change sits from its own 12-month average pace | Separates ordinary months from real surprises by component; not available publicly in a simple form |
| 3 | Breadth and acceleration | Is it broad, and is it spreading? | Share of core spending with 12-month inflation above 3%, 5% and 7% (three lines); share of spending where the 3-month pace exceeds the 12-month pace | Breadth appears in sell-side PDFs; the acceleration view is rare |
| 4 | Path to 2% | What would it take to get back to target? | Base effects in the months ahead, and the monthly pace that brings 12-month core to 2% by chosen dates | Found only in specialist tools; here as one clear chart |
| 5 | Underlying gauges | What is the signal under the noise? | Our own median and trimmed-mean CPI and PCE, plus simple splits: core goods, shelter, services ex shelter | Both indexes in one view, computed openly from public data; no modeling |
| 6 | Release note | What does it add up to? | 150 to 300 words after each CPI and PCE release, archived by date | A plain-language read on release day |

**Later, from public data only:** upstream pressures (PPI by stage, import prices, regional Fed prices paid), expectations (NY Fed SCE, SPF, breakevens from Treasury yields), and groupings such as goods vs services and tariff-exposed categories.

**Interactivity for analysts:** every setting saved in the link; CSV of exactly what is shown; CPI/PCE and headline/core switches; a pace slider and editable target in Path to 2%; any past month, sorting, group filters and a category history panel in What moved; a custom threshold line next to the fixed 3/5/7 lines, a 6 or 12-month horizon and weighted or counted shares in Breadth; a two-handle date slider on the time-series figures. All computed in the browser from precomputed data, loaded on first use, and tested to match the pipeline exactly. The default view tells the whole story without a click. Custom chart builders are not planned.

## Measures and checks

Every Phase 1 measure is arithmetic on published indexes and weights, with a written definition in METHODS.md and an automatic check. No statistical models are estimated.

| Measure | Definition | Check |
| --- | --- | --- |
| Annualized rates | Compound annualized change over 1, 3, 6 and 12 months | Matches published 1 and 12-month changes |
| Contributions | Component change times its relative importance (CPI) or nominal spending share (PCE) | Components add up to the aggregate within a stated tolerance; any residual shown as “other” |
| Deviation from own trend | This month’s contribution minus the component’s average monthly contribution over the prior 12 months | Deviations add up to the aggregate’s deviation |
| Breadth above thresholds | Spending share of components with 12-month inflation above 3%, 5% and 7% (thresholds set in config) | Shares stay between 0 and 100% and fall as the threshold rises |
| Acceleration share | Spending share of components whose 3-month annualized pace exceeds their 12-month pace | Shares add up to 100% |
| Base effects and path to 2% | Monthly changes leaving the 12-month window, and the constant monthly pace that brings 12-month core to 2% by a date | Reproduces the published 12-month rate |
| Simple splits | Core goods, shelter, services ex shelter, from BLS and BEA aggregates | Match published aggregates where they exist |
| Median and trimmed means | Our own median and trimmed means from BLS and BEA components, following the published Cleveland Fed and Dallas Fed methods with citation | Compared internally with the Cleveland Fed series (not displayed); gaps reported |

Model-based trends (DFM-SV, UCSV, survey-anchored) and driver decompositions (sticky vs flexible, cyclical, supply vs demand) are deferred. They can be added later without changing this structure.

## Design standard

The page should read like a central bank note or a Financial Times chart page, not a generated dashboard. Pages look AI-made when they use default chart themes, gradient cards, emoji, rows of identical KPI tiles, rainbow palettes, centered everything and filler text. We avoid all of these.

**Typography and layout**

- One serif for headings (for example Source Serif) and one sans for text and numbers (for example Inter or IBM Plex Sans), with tabular figures so numbers line up.
- A single reading column about 720 px wide, generous white space, left-aligned text. Mobile-first: every chart must read on a phone.
- No cards with shadows, no gradients, no icons used as decoration.

**Charts**

- Chart titles are descriptive (“Core inflation at 1, 3, 6 and 12-month annualized rates”), with a smaller subtitle for units and period. Titles never state a judgment.
- Direct labels at line ends instead of legends; light grid lines; no chart borders.
- One restrained palette: dark gray for the main series, one accent color for the series that matters, muted tones for the rest. The same color always means the same thing across the page (shelter is always the same hue).
- Source and notes line under every chart, and a CSV download.
- Recession shading and the 2% line only where they help the reading.

**Numbers and language**

- Consistent formats: one decimal for rates, “annualized” stated once in the subtitle, dates as “Nov 2026”.
- Every section opens with one automatic line of facts for the latest month: numbers only, no adjectives or verdicts. Interpretation is written by the author: in the release note, and optionally in a dated “My read” line per section that is shown only when written for the latest release.
- Light and dark themes, both checked.

**Review gate:** no section ships until it has been checked on a phone and a laptop, and compared side by side with the Atlanta Fed dashboard and an FT chart page.

## Engineering rules

These rules are non-negotiable and are copied into AGENTS.md so Codex follows them.

1. **Raw data is never edited.** Each download is saved as received, stamped with its retrieval date, and only transformed downstream.
2. **Every output carries its as-of date** and the vintage of each input it used.
3. **Published history is never rewritten silently.** When BLS or BEA revise data or seasonal factors, the page shows the revised series and logs the revision.
4. **No hard-coded numbers in charts or text.** Automatic lines state facts only; any judgment is written by hand.
5. **A failed check does not publish.** The pipeline stops and the page keeps the last good build.
6. **Tests run on every change:** unit tests for each measure, the checks in the measures table, and a check that every chart renders.
7. **One source of truth for categories:** a single mapping file defines components, weights and groupings for CPI and PCE.
8. **Secrets (API keys) live only in GitHub Secrets,** never in the code.
9. **License before display:** a series appears on the page only if `config/sources.yaml` records a confirmed license and its attribution text.

## Risks and safeguards

The main risks are workload, data quirks and data rights; each has a safeguard built into the plan.

| Risk | Safeguard |
| --- | --- |
| Too much to maintain alone | Phase 1 limited to six sections; anything new passes the review gate first |
| CPI components do not add exactly to the aggregate (rounding, seasonal adjustment) | A stated tolerance, with the residual shown as “other” |
| BEA annual revisions rewrite history | A “data revised” note on the page and a revision log |
| Missing months, such as the October 2025 CPI that was never published | One documented gap rule per measure; gaps shown, never filled silently |
| BLS API daily query limits | Batched requests and cached history |
| Third-party data rights | License field per series; no confirmed license, no display |
| Our median and trimmed-mean series mistaken for Fed series | Labeled as our own calculation, with the methods cited |
| Employer policy | Checked before launch; disclaimer on the tool |
| Looking generic | The design standard and its review gate |

## Phases and milestones

The tool goes public at the end of Phase 1 with six solid sections; every later phase adds depth only after the previous gate is passed.

| Phase | Content | Gate to pass before the next phase |
| --- | --- | --- |
| 0 · Foundation | Repo, API keys, fetchers for BLS and BEA, one category mapping file; design mock of one section on phone and laptop | Raw data reproduces published CPI and PCE totals |
| 1 · Launch: six sections, no models | Pulse, What moved, Breadth, Path to 2%, Underlying gauges, Release note; interactivity for analysts; live and linked from the personal site | All checks pass; design review passed |
| 2 · Context from public data | Upstream pressures (PPI by stage, import prices, regional Fed prices paid); expectations (NY Fed SCE, SPF, Treasury breakevens); goods vs services and tariff groupings | Each new section passes the same review |
| 3 · Routine | Release note after each CPI and PCE print; revision log and monthly data checks | The routine holds for several releases |
| 4 · Later, optional | Model-based trends (DFM-SV, UCSV) and driver decompositions; then the nowcast as a separate tool | None |

Phases are not to scale; dates are set once Phase 0 is done\
Phase 0 · Foundation · Repo, API keys, fetchers for BLS and BEA (FRED dropped: its terms forbid storing data), one category mapping file for CPI and PCE · Design mock of one section on phone and laptop, approved before any chart is built\
Gate: raw data reproduces published CPI and PCE totals\
Phase 1 · Launch: six sections, no models · Pulse, What moved, Breadth, Path to 2%, Underlying gauges, Release note, with easy interactivity · Live on the subdomain and linked from the Tools section of the personal site\
Gate: all checks pass; design review passed\
Phase 2 · Context from public data · Upstream pressures: PPI by stage, import prices, regional Fed prices paid · Expectations from the NY Fed SCE, SPF and Treasury breakevens; goods vs services and tariff groupings\
Gate: each new section passes the same review\
Phase 3 · Routine · Release note after each CPI and PCE print, archived by date · Revision log and data checks run every month\
Gate: the routine holds for several releases\
Phase 4 · Later, optional · Model-based trends (DFM-SV, UCSV) and driver decompositions · Then the nowcast, as a separate tool on the same data layer

Phase 0 is where Codex starts: it is mostly plumbing, and the design mock in it decides the look of everything after.

## Status, 22 December 2026

**Done (Phase 0 and the Phase 1 build).**
- Pipeline: BLS and BEA fetchers, raw archive with checksums, one mapping file, 12 checks that stop the run on failure, revision log; data to November 2026 (CPI) and October 2026 (PCE).
- Pages, one design system, light and dark, phone and laptop: Overview, Inflation rates, PCE breakdown (every BEA line, nested), Alternative measures (18 measures and "Make your own"), Underlying inflation (our median and trimmed mean), What moved this month, How widespread (shares or contributions, by spending or counted equally), Path to 2%, Release notes, Methods and glossary.
- Every view stored in the link, CSV of each view, numbers computed in the browser tested against the pipeline (104 pipeline tests, 81 page tests).
- Removed on review: the 2016–2019 "normal" and the 2015–2019 average; a thin 2% reference line is the only benchmark. What moved keeps its prior 12-month average; Path to 2% keeps its three-month pace scenario.

**Left before launch.**
- Repository secrets `BLS_API_KEY` and `BEA_API_KEY` (none are set yet), then one manual run of "Update data" in GitHub Actions to check the pipeline in CI.
- Turn on the daily calendar check in `update.yml` (it is manual only) and the deploy after a successful update.
- Choose the address; set `domain` in `config/page.yaml` and the DNS record if it is a custom domain.
- Make the repository public (or keep it private on a paid plan) and turn on GitHub Pages.
- Employer check and the disclaimer wording (see open decisions); the footer disclaimer is in place.
- Refresh with the 23 December 2026 PCE release and write the first release note by hand; recheck the 2027 release calendar.
- A last review of the live site on a phone and a laptop, in both themes.

**Later (Phase 2 and after), each with its terms checked first.**
- PPI by stage and import prices.
- Wages (employment cost index, average hourly earnings).
- Inflation expectations (NY Fed SCE, SPF, Treasury breakevens), after reading each source's reuse terms.
- A CPI versus PCE page (weights, scope and the gap between them).
- The source BEA uses for each PCE price; supply and demand splits.
- The nowcast, as a separate tool on the same data layer.

## Open decisions

- [x] **Front end:** Astro with Observable Plot.
- [ ] **Address:** `inflation.zoandriantomanga.com`, `tools.zoandriantomanga.com/inflation`, or a standalone name.
- [ ] **Name of the tool** (working title: US Inflation Monitor).
- [ ] **Employer check:** confirm the Bank of Canada policy on outside public work, and the disclaimer wording on the tool itself.
- [ ] **Licenses:** read the reuse terms of each Phase 2 survey source (regional Feds, New York, Philadelphia) before display; licensed third-party data stays out.
- [ ] **Release note language:** English only, or English and French.
- [ ] **Main site fix:** redirect `zoandriantomanga.com` to `www.zoandriantomanga.com` at the registrar (the bare domain currently returns an error).

## Reference sites

The benchmarks for content, method and look, all checked in December 2026.

| Site | Why it matters |
| --- | --- |
| [BNP Paribas Inflation Tracker](https://economic-research.bnpparibas.com/html/en-US/Inflation-Tracker-2026-5/28/2026,53513) | Sell-side structure: contributions, breadth buckets, alternative measures, chart of the month |
| [Atlanta Fed Underlying Inflation Dashboard](https://www.atlantafed.org/research-and-data/data/underlying-inflation-dashboard) | Target-equivalent readings across horizons |
| [NY Fed Multivariate Core Trend](https://newyorkfed.org/research/policy/mct) | DFM trend split into common and sector-specific parts |
| [SF Fed supply- and demand-driven PCE inflation](https://www.frbsf.org/research-and-insights/data-and-indicators/supply-and-demand-driven-pce-inflation) | Driver decomposition with CSV downloads |
| [Cleveland Fed inflation nowcasting](https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting) | Benchmark for the Pulse section and the future nowcast |
| [EconHeatmap (Adam Shapiro)](https://econheatmap.org/) | One-person tool suite; heatmap and ridge nowcast |
| [Adam Hale Shapiro personal site](https://adam-hale-shapiro.com/) | Model for linking tools from a personal site |
| [Inflation Monitor (Ed Al-Hussainy)](https://inflation-monitor-rust.vercel.app) | Depth of analytics: persistence, seasonality, CPI-PCE bridge |
| [Nowflation](https://nowflation.com/) | Real-time gauge and a public scoreboard against competitors |
| [Michael Kiley yield curve tracker](https://michaeltkiley.github.io/termprem/) | Real-time recursive estimation, clean single-purpose page |
| [Output gap nowcast (De Gorostiza-Roudnitski)](https://gillianedgroudnitski.github.io/output-gap.html) | Research method turned into a dashboard on GitHub Pages |
