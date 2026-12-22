# US Inflation Monitor: project plan

Dec 20, 2026, updated Dec 22, 2026 · Zo Andriantomanga

## Purpose and scope

The US Inflation Monitor is a public page, refreshed after every CPI and PCE release, that distills BLS and BEA component data into a few clear measures explained in plain words. Our own numbers are arithmetic on published indexes and weights, with no statistical models. Federal Reserve Bank and Treasury series are shown beside them, as published and credited.

- **In scope:** US CPI and PCE, headline and core, down to the lowest published category; a chart builder for every series on the site; what moved each month; breadth; supply and demand contributions as the San Francisco Fed publishes them; expectations; the path back to 2%; our own median and trimmed-mean measures; a short note after each release.
- **Out of scope for now:** our own model-based trends (DFM-SV, UCSV) and driver decompositions, other countries, and any copyrighted or licensed data. The nowcast comes last in the order below.
- **Audience:** economists, market analysts and informed readers who want one page they can trust on release day.
- **Home:** a standalone tool, linked from a Tools section on zoandriantomanga.com.

## Setup

The tool is a static website rebuilt by a scheduled Python pipeline, so there is no server to run or pay for. GitHub holds the code, runs the pipeline and hosts the page; the personal site only links to it.

```
Public data (BLS, BEA, Fed Banks, Treasury)
  -> GitHub Actions (checks release calendar daily; runs on release days)
  -> Python pipeline (fetch, store raw, compute measures, validate)
  -> only if checks pass: validated outputs (JSON and CSV, as-of stamped)
  -> static site build (Astro + Observable Plot, light and dark themes)
  -> GitHub Pages
  <- linked from the Tools section of your Google Site
```

Nothing publishes unless validation passes; there is no server to maintain\
Public data · BLS and BEA APIs · Fed Bank and Treasury files\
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
- **Schedule (off until launch; updates are started by hand):** GitHub Actions checks the BLS and BEA release calendars every morning and runs the full pipeline on release days; a manual trigger is kept for revisions.
- **Front end:** a static site that reads the exported JSON and CSV files and draws the charts in the browser; it rebuilds after each successful pipeline run.
- **Hosting:** GitHub Pages, live at doffy-11.github.io/US_inflation_monitor with search listing off; later on a subdomain of zoandriantomanga.com, set with one CNAME record at the domain registrar.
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
| Dallas, San Francisco, New York and Atlanta Feds; Treasury | Published series on All measures (`docs/METHODS.md`) | Terms recorded in `config/sources.yaml`; credited, outside our CC BY license | Each publisher's own files |
| Regional Fed business surveys (not used yet) | Prices paid and received (Philadelphia, New York, Richmond, Kansas City, Dallas) | Free with attribution; check each bank’s terms | CSV downloads |
| Expectations surveys | NY Fed Survey of Consumer Expectations and Atlanta Fed Business Inflation Expectations (used); Philadelphia Fed SPF (not used yet) | Recorded for the two used; check terms for SPF | CSV downloads |
| Release calendars | BLS and BEA schedules | Public domain | Web pages |

**Not used on the page:** FRED (its terms forbid storing data); Federal Reserve Bank series unless the Bank's terms allow non-commercial reuse with credit (recorded in `config/sources.yaml`); ISM, University of Michigan surveys, Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi, Bloomberg and other licensed sources. Public substitutes cover each need: our own median and trimmed-mean CPI and PCE instead of the Fed series, regional Fed prices paid instead of ISM, NY Fed and SPF expectations instead of Michigan, the BLS new tenant rent index instead of private rents, and breakevens computed from Treasury yields.

## Page structure

Each page answers one question and has its own address. The sidebar lists a page only once it
exists, and every old address redirects, keeping its settings.

| Group | Page | What it shows | State |
| --- | --- | --- | --- |
| | Overview | Latest rates of headline and core CPI and PCE (the only place this table appears), core and headline PCE over five years, what moved, next releases, links to the pages, the latest release note | Live |
| How high is inflation? | Chart builder | Any series of the site, up to eight at once, at any valid rate and dates; ready-made charts | Next; replaces Inflation rates |
| | All measures | Every measure in one table, by month or over a run of months; Make your own | Live |
| What is behind it? | Breakdown | Every PCE category, nested, with rate, share, contribution, history and By month; then the same for CPI, with a switch | PCE live; CPI to build |
| | Goods, housing and services | What core goods, housing and core services excluding housing each add to core inflation, month by month | To build |
| | What moved this month | Each component's contribution against its prior 12 months | Live |
| | How widespread | Share of spending or categories at or above 3%, 5% and 7%, and the share speeding up | Live |
| | Supply and demand | The San Francisco Fed's supply-driven, demand-driven and ambiguous contributions, and its cyclical and acyclical core PCE, exactly as published | To build |
| What could come next? | Expectations | Three separate charts: households (New York Fed), firms' unit costs (Atlanta Fed), bond markets (Treasury breakevens) | To build |
| | Path to 2% | The monthly pace that brings y/y to a target, as arithmetic scenarios | Live |
| Reference | Release notes | The author's notes, by hand | Live |
| | Methods and glossary | How each number is built | Live |

**Interactivity for analysts:** every setting saved in the link; CSV of exactly what is shown; numbers computed in the browser are tested against the pipeline. Larger data load on first use. The default view tells the whole story without a click.

**Chart builder rules:** each rate is offered only where it is valid for the series; Federal Reserve Bank series are never transformed; series in different units go in separate charts, one above the other with the same dates, never on two vertical axes.

## Measures and checks

Every measure of our own is arithmetic on published indexes and weights, with a written definition in METHODS.md and an automatic check. No statistical models are estimated.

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
| CPI breakdown (to build) | BLS's own item structure; contributions use the relative importance that applies to each window | One-month contributions against the effects BLS publishes; the gap between the sum of the main parts and the total is shown |
| Goods, housing and services (to build) | Contributions of core's three parts to the core rate | The gap between the sum and the published core rate is stated |

Our own model-based trends (DFM-SV, UCSV, survey-anchored) and driver decompositions are deferred. The Federal Reserve Banks' published ones (sticky and flexible, cyclical and acyclical, supply and demand) are shown as published, with credit.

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
| Too much to maintain alone | One step at a time, in the order below; anything new passes the review gate first |
| CPI components do not add exactly to the aggregate (rounding, seasonal adjustment) | A stated tolerance, with the residual shown as “other” |
| BEA annual revisions rewrite history | A “data revised” note on the page and a revision log |
| Missing months, such as the October 2025 CPI that was never published | One documented gap rule per measure; gaps shown, never filled silently |
| BLS API daily query limits | Batched requests and cached history |
| Third-party data rights | License field per series; no confirmed license, no display |
| Our median and trimmed-mean series mistaken for Fed series | Labeled as our own calculation, with the methods cited |
| Looking generic | The design standard and its review gate |

## Phases and milestones

The order from December 2026. Each step is finished, checked and live before the next begins.

| Step | Content | Gate |
| --- | --- | --- |
| Done | Foundation; the first pages; All measures and the PCE breakdown; Federal Reserve Bank and Treasury series; the design and usability pass | Passed |
| 1 · Chart builder and navigation | Sidebar grouped by question; Chart builder replaces Inflation rates; Add to chart from every panel | Builder values equal the pipeline's for every series and rate; three browsers, phone, themes, accessibility |
| 2 · New pages | CPI in the Breakdown; Goods, housing and services; Supply and demand; Expectations | CPI contributions match BLS's published effects; same tests |
| 3 · Launch | Search listing on (`noindex: false`), scheduled updates on, address chosen, first release note | A scheduled run completes in CI; a last review on phone and laptop |
| 4 · CPI and PCE compared | Weights, scope and the gap between the two, using BEA Tables 9.1U (reconciliation) and 2.4.4U-D | Their terms and timeliness are checked first |
| 5 · Inflation nowcast | On the same data layer | Its own plan and method note first |

Every release: update the data, run the checks, write the note by hand, keep the revision log.

## Status, 22 December 2026

**Done.**
- Pipeline: BLS and BEA fetchers, Federal Reserve Bank and Treasury fetchers, raw archive with checksums, one mapping file, 12 checks that stop the run on failure, revision log; data to November 2026 (CPI) and October 2026 (PCE).
- Live, with search listing off: Overview, Inflation rates, PCE breakdown, All measures (with Make your own), What moved this month, How widespread, Path to 2%, Release notes, Methods and glossary.
- Design and usability pass: one file of design values, shared components, WCAG 2.2 AA checks on every page, light and dark, phone and laptop.
- Every view stored in the link, CSV of each view, browser numbers tested against the pipeline.
- Reuse terms read and recorded in `config/sources.yaml` for every Bank and Treasury series shown.
- Removed on review: the 2016–2019 "normal" and the 2015–2019 average; a thin 2% reference line is the only benchmark.

**Off on purpose until launch:** search listing (`noindex: true` in `config/page.yaml`) and scheduled updates (`update.yml` and `deploy.yml` are started by hand).

**Soon:** refresh with the 23 December 2026 PCE release; recheck the 2027 release calendar.

## Open decisions

- [x] **Front end:** Astro with Observable Plot.
- [ ] **Address:** `inflation.zoandriantomanga.com`, `tools.zoandriantomanga.com/inflation`, or a standalone name.
- [ ] **Name of the tool** (working title: US Inflation Monitor).
- [x] **Licenses:** terms read for the San Francisco, New York, Dallas and Atlanta Feds and the Treasury (`config/sources.yaml`). Any other source is read before display; licensed third-party data stays out.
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
