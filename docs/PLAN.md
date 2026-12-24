# US Economic Monitor: project plan

Dec 20, 2026, updated Dec 23, 2026 · Zo Andriantomanga

## Purpose and scope

The US Economic Monitor is one public site with three monitors, Inflation, Labor market and Real activity. It turns published data into a few clear measures explained in plain words, and updates itself after each release. Our own numbers are arithmetic on published data, with no statistical models; series of the Federal Reserve Banks and other publishers are shown beside them, as published and credited.

- **Inflation** is live. **Labor market** is live, with 232 of its 233 indicators and jobs by industry. **Real activity** is live with 81 of its 85 indicators; the Chicago Fed’s 3 and the mortgage rate are left out. Their indicators are listed in `config/labor.yaml` and `config/activity.yaml`: topics only, with every number from its original publisher.
- **Not used:** ADP, CBO, ISM, the Conference Board, consensus forecasts, FRED, and any source whose terms are unclear after a short look. Such a series is left out and reported.
- **Out of scope:** our own models and driver decompositions, forecasts, other countries.
- **Text:** no verdicts, active titles, gauges or KPI tiles. Notes explain the calculation.
- **Audience:** economists, market analysts and informed readers.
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

- **Repository:** one public GitHub repo, `us-economic-monitor`, with `pipeline/` (Python), `data/processed/` and a manifest of raw files (the raw files are release assets, not in git), `site/` (front end), `tests/`, and `docs/` (plan, methods, design, playbook, decisions), plus AGENTS.md at the root.
- **Pipeline:** Python 3.12 with pandas, numpy and requests; one command (`make update`) runs fetch, transform, compute, validate and export.
- **Schedule:** automatic. GitHub Actions reads the release calendar every morning and updates on release days; every weekday evening it checks every source. The site is published only when a number or a month changed. It can also be started by hand.
- **Front end:** a static site that reads the exported JSON and CSV files and draws the charts in the browser; it rebuilds after each successful pipeline run.
- **Hosting:** GitHub Pages, live at doffy-11.github.io/US_economic_monitor with search listing off; later on a subdomain of zoandriantomanga.com, set with one CNAME record at the domain registrar.
- **Cost:** zero, apart from the domain you already own.

## Data sources

Only public-domain or freely reusable data appear on the page. Every series gets a license entry and attribution text in `config/sources.yaml`; a series without a confirmed license is not displayed.

| Source | What we use | License status | Access |
| --- | --- | --- | --- |
| BLS | CPI indexes and relative importance weights, PPI by stage, import prices, ECI, average hourly earnings, new tenant rent research index | Public domain (US government) | BLS API v2, free key |
| BLS, labor market | Payroll jobs, household survey, JOLTS, labor force flows, hours, hourly and weekly earnings, employment cost index, real earnings, labor costs | Public domain (US government) | BLS API v2, same key |
| Census Bureau; San Francisco Fed; Federal Reserve Board | Plant capacity survey; weather-adjusted payrolls; longer-run unemployment rate | Public domain; the Bank's terms, with credit; public domain | Each publisher's own files |
| Atlanta Fed Wage Growth Tracker; Indeed Wage Tracker | Wage growth of the same people; wages in job ads | The Bank's terms, with credit; CC BY 4.0, credit Indeed Hiring Lab | Each publisher's own files |
| BEA, real activity | Real GDP and its components, contributions, real consumer spending, income, saving, government, trade; first estimates of GDP | Public domain (US government) | BEA API, same key; BEA's file of every estimate |
| Census Bureau, retail sales | Retail and food services sales, divided by the CPI | Public domain (US government) | Zip file |
| Atlanta Fed GDPNow; New York Fed Staff Nowcast | Estimates of real GDP growth | The Banks' terms, with credit; GDPNow is shown without a download | Each Bank's own files |
| Census Bureau, housing and factories | Permits, starts, completions, homes under construction, new home sales; manufacturers' shipments and orders | Public domain (US government) | Zip files |
| Federal Reserve Board, G.17 | Industrial production, capacity utilization | Public domain | The Board's text files |
| Federal Housing Finance Agency | Purchase-only house price index | Public domain, with the notice it asks for | Its own file |
| San Francisco Fed | Total factor productivity | The Bank's terms, with credit and citation | Its own file |
| Freddie Mac mortgage rate | | Not used: the content policy refers to syndication terms the site does not give, and the terms of use forbid publishing data without a written agreement | |
| Chicago Fed National Activity Index | | Not used: the Bank's legal notices cover copies of written materials only and do not mention data | |
| Department of Labor | Weekly initial claims | Not used: its site refuses automated downloads | |
| BEA | Detailed PCE price indexes and nominal spending by category | Public domain (US government) | BEA API, free key |
| US Treasury | Nominal and TIPS yields, used to compute breakevens ourselves | Public domain (US government) | Treasury site |
| Cleveland Fed median and trimmed-mean CPI, median PCE | Internal check on our own calculation only; never displayed or committed | CC BY-SA 4.0 | CSV downloads |
| Federal Reserve Banks and Board; University of Michigan; Treasury | Published series on Compare inflation measures, PCE and Inflation expectations (`docs/METHODS.md`) | Terms or permission recorded in `config/sources.yaml`; credited, outside our CC BY license | Each publisher's own files |
| Regional Fed business surveys | Prices paid and received: Richmond, New York and Dallas (used); Kansas City (not used) | Recorded for those used | Each Bank's own files |
| Surveys, forecasts and models of expected inflation | New York Fed, Michigan, Cleveland Fed, Atlanta Fed, Philadelphia Fed (shown without a download), FOMC projections, Cleveland Fed and Board models | Recorded for each; CBO and the CFO Survey left out | Each publisher's own files |
| Release calendars | BLS and BEA schedules | Public domain | Web pages |

**Not used on the page:** FRED (its terms forbid storing data); Federal Reserve Bank series unless the Bank's terms allow non-commercial reuse with credit (recorded in `config/sources.yaml`); ISM, Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi, Bloomberg and other licensed sources. Public substitutes cover each need: our own median and trimmed-mean CPI and PCE instead of the Fed series, regional Fed prices paid instead of ISM, the BLS new tenant rent index instead of private rents, and breakevens computed from Treasury yields.

## Page structure

A top bar on every page: the site's name, the monitors with live pages, Build a chart, Methods and the theme button. The left menu shows the active monitor's pages. Each topic gets the pages it needs: the look, the controls and the components are shared, the menus do not have to match. On phones, one Menu button. Addresses are `/inflation/…`, `/labor/…`, `/activity/…`, with `/chart-builder/` and `/methods/` at the top; every old address redirects and keeps its settings. The home page holds the latest main figures of each live monitor, the next releases, what is tracked and the tools.

| Monitor | Data | Breakdown | Tools |
| --- | --- | --- | --- |
| Inflation: Overview | Compare inflation measures, PCE, CPI, Inflation expectations | What moved this month, Inflation breadth | Path to 2%, Make your own measure |
| Labor market: Overview | Compare labor market measures, Jobs, Unemployment and participation, Openings, hiring and quits, Wages and labor costs | What moved this month, Breadth of hiring | |
| Real activity: Overview | Compare real activity measures, GDP, GDP nowcasts, Consumers, Housing, Business and industry | What moved this month, Breadth of production | |

What belongs under each heading is in [DESIGN.md](DESIGN.md), "Layout".

**Rules for every page**

- Settings, then dates, then one main chart with a switch, then the table or notes, source and download. Names that open a chart look clickable.
- **Compare pages** use one table: groups closed at first with their key rows in view, search, sort, one month or By month, a chart for any row, download. Long sets of cuts (Atlanta Fed, Indeed) stay closed.
- **By month colors** of Labor market and Real activity: where a value sits in its series' own history at the same rate, since 2000 or its first month. Top tenth and next 15 percent in two oranges, bottom tenth and next 15 percent in two blues, the middle half without color; none, with the reason, under 10 years of history. One line says that orange is high and blue is low for this series, neither good nor bad. "No colors" is an option. Inflation keeps its own colors.
- **Rates and units:** indexes and dollars: m/m, 3m ann., 6m ann., y/y (quarterly: q/q ann., y/y). Jobs: change in thousands over one month, 3-month and 12-month averages. Percentages: the level, and the change in percentage points. A series published only as a rate is shown as published. Each value shows its own month or quarter.
- **Reference lines:** zero for changes; the FOMC longer-run median for the unemployment rate and real GDP growth; 2% for inflation only.

**Rules for the data**

- Each monitor is downloaded, checked and exported on its own (`pipeline/monitors/`): one that fails keeps its last good data, and the others still update.
- New series start in 2000 where they exist; Inflation keeps its own start. The BLS reader must learn quarterly data. No new API key: Census indicators come as zip files (https://www.census.gov/econ_datasets).
- Checks: our changes against the published ones; industries add up to total nonfarm; GDP contributions add up to GDP growth.
- Missing months are never filled. October 2025 has no household survey: check on the BLS site which series are affected and which later rates cannot be computed, and say so on the page.
- January household survey levels include new population estimates: the January change in household employment carries a note.
- `config/release_calendar.yaml` gets the releases of each new source, from official schedules.

**The Inflation monitor and the shared pages, all live**

| Group | Page | What it shows | State |
| --- | --- | --- | --- |
| | Overview | What the site tracks and its tools; latest rates of headline and core CPI and PCE (the only place this table appears), core and headline PCE over any dates, what moved, next releases, links to the other pages | Live |
| Data | Compare inflation measures | Every measure in one table, by month or over a run of months | Live |
| | PCE inflation; CPI inflation | A page each, with a switch. Contributions over time: food and energy, core goods, housing and other core services to headline; the last three to core; on PCE also supply and demand, and cyclical and acyclical, the San Francisco Fed's, exactly as published. By category: every category, nested, with rate, share, contribution, history, By month, and Change between two dates | Live |
| | Inflation expectations | One chart with a switch, "Who": Overview of latest values, households, businesses, forecasters and the Fed, models, bond markets | Live |
| Breakdown | What moved this month | Each component's contribution against its prior 12 months | Live |
| | Inflation breadth | Share of spending or categories at or above 3%, 5% and 7%, and the share speeding up | Live |
| Shared | Build a chart | Any series of the site, up to eight at once, at any valid rate and dates; opens on headline PCE; ready-made charts by monitor and across topics | Live |
| Tools | Path to 2% | The monthly pace that brings y/y to a target, as arithmetic scenarios | Live |
| | Make your own inflation measure | PCE inflation without the categories the reader leaves out, beside core PCE | Live |
| Shared | Methods and glossary | How each number is built | Live |

**The Labor market monitor, live**

| Group | Page | What it shows |
| --- | --- | --- |
| | Overview | Latest main figures, jobs added or the unemployment rate over any dates, what moved, what is tracked, next releases |
| Data | Compare labor market measures | All 232 measures in one table, for a month or a run of months, colored by each one's own history |
| | Jobs | One page with a switch: contributions over time (goods, private services and government; or health care, other private and government); or every industry of the jobs report, nested, with jobs, share, changes, y/y, contribution, history, By month, and Change between two dates |
| | Unemployment and participation | One chart with a switch: unemployment rate, U-1 to U-6, groups of people, long-term unemployed, participation, employment ratios, Sahm rule |
| | Openings, hiring and quits | One chart with a switch: openings, openings per unemployed person, hires, quits and layoffs, labor force flows, openings against unemployment |
| | Wages and labor costs | One chart with a switch: main wage measures, hourly earnings, employment cost index, Atlanta Fed tracker, posted wages, real earnings, weekly earnings distribution, labor costs |
| Breakdown | What moved in jobs this month | Each industry's change against its prior 12 months, for any month |
| | Breadth of hiring | The BLS diffusion index, total private or manufacturing, over 1, 3, 6 or 12 months |

**The Real activity monitor**

| Page | What it shows | State |
| --- | --- | --- |
| Overview | Latest main figures, the two nowcasts, one chart with a switch, what is tracked, next releases | Live |
| Compare real activity measures | All 85 measures in one table, for one period or by month or quarter, colored by each one's own history | Live |
| GDP | One page with a switch: contributions to real GDP growth over time, split two ways; or every component, nested, for one quarter or by quarter, with its history | Live |
| GDP nowcasts | One page with a switch: how the Atlanta Fed's and New York Fed's estimates of the current quarter moved; or their last estimates of past quarters beside BEA's first | Live |
| Consumers | One chart with a switch: real spending, spending by category, real retail sales, real income, saving rate | Live |
| Housing | One chart with a switch: permits, starts and completions; homes under construction; new home sales; residential investment; house prices | Live |
| Business and industry | One chart with a switch: business investment, orders and shipments (current dollars or after inflation), industrial production, capacity utilization, sales, productivity, plant capacity survey | Live |
| What moved in consumer spending this month | Each category's contribution to the m/m of real consumer spending against its prior 12 months, with its own m/m in real spending and in prices, for any month | Live |
| Breadth of production | The Federal Reserve Board's diffusion indexes, over 1, 3 or 6 months | Live |

**Interactivity for analysts:** every setting saved in the link; CSV of exactly what is shown; numbers computed in the browser are tested against the pipeline. Larger data load on first use. The default view tells the whole story without a click.

**Build a chart rules:** each rate is offered only where it is valid for the series; units and Fed series follow [DECISIONS.md](DECISIONS.md).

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
| CPI breakdown | BLS's own item structure; contributions use the relative importance that applies to each window | One-month contributions against the effects BLS publishes; the gap between the sum of the main parts and the total is shown |
| Contributions over time | Contributions of food and energy, core goods, housing and other core services to headline PCE or CPI, and of the last three to core | The gap between the sum and the published rate is stated |
| Consumer spending contributions | Contributions of each category's real spending to the m/m of real consumer spending, with BEA's formula | They add up to BEA's m/m; the gap is stated |

Our own model-based trends (DFM-SV, UCSV, survey-anchored) and driver decompositions are deferred. The Federal Reserve Banks' published ones (sticky and flexible, cyclical and acyclical, supply and demand) are shown as published, with credit.

## Design standard

The page should read like a central bank note or a Financial Times chart page, not a generated dashboard. The design system is in [DESIGN.md](DESIGN.md), what to reuse for a new page in [PLAYBOOK.md](PLAYBOOK.md), and past choices in [DECISIONS.md](DECISIONS.md).

**Review gate:** no page ships until it has been looked at on a phone and a laptop.

## Engineering rules

The rules that must never be broken (raw data, as-of dates, licences, revisions, failed checks, no hard-coded numbers, one mapping file) are in [AGENTS.md](../AGENTS.md).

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

Each step is one pull request, checked and live before the next begins. The owner starts a step with "Do step N of docs/PLAN.md". Search listing stays off until step 9.

| Step | Content | State |
| --- | --- | --- |
| 1 · One site | New name and address, top bar and per-monitor menus, Inflation pages under `/inflation/`, monitors run on their own, the Compare table reads its settings | Done, 23 Dec 2026 |
| 2 · Labor market opens | Its data except wages. Overview, Compare, Unemployment and participation, Openings, hiring and quits (with openings against unemployment as one of the charts). The home page: latest main figures of each live monitor, next releases, what is tracked, the tools | Done, 23 Dec 2026, without initial claims |
| 3 · Wages and labor costs | Data, page, rows in Compare. Indeed's posted wages only if the license with the wage tracker data itself is CC BY 4.0; credit Indeed Hiring Lab | Done, 23 Dec 2026 |
| 4 · Labor breakdown | By industry (nested: change, average change, share of jobs), Contributions over time (goods, private services, government), What moved this month (each industry against its prior 12 months), breadth of hiring (the diffusion indexes BLS publishes; a view of Contributions over time since step 5) | Done, 23 Dec 2026 |
| 5 · Real activity opens | GDP, consumers, government, trade, nowcasts. Overview, Compare, GDP (contributions over time, by component), GDP nowcasts, Consumers | Done, 23 Dec 2026, without the Chicago Fed index |
| 6 · Housing, and Business and industry | Data, pages, rows in Compare. Mortgage rate: Freddie Mac's content use policy, no download if the terms do not cover one. Shipments and orders: nominal, and price-adjusted where a matching BLS producer price exists, naming it | Done, 23 Dec 2026, without the mortgage rate |
| 7 · Real activity breakdown | By GDP component, Contributions over time and What moved this quarter are on the GDP page; there is no page on the breadth of growth | Dropped, covered by step 5 |
| 8 · Across the three | Build a chart with every series and ready-made charts mixing topics (wages and services inflation; unemployment and core inflation; jobs and GDP); jobs as first reported against the latest estimate, if BLS's file can be downloaded | Done, 23 Dec 2026, without the first estimates of jobs: BLS refuses automated downloads |
| Menus by topic | Data, Breakdown and Tools on the three monitors. New pages: PCE, CPI, Jobs, Breadth of hiring, What moved in consumer spending, Breadth of production, Make your own measure. Old addresses redirect with their settings | Done, 23 Dec 2026 |
| 9 · Cleanup and public launch | GitHub cleanup, search listing on. Only when the owner says so | |

**Later project, after step 9:** the inflation nowcast. It needs its own plan first.

New series join Build a chart in the step that adds them. Our own calculations in step 2 are openings per unemployed person, the labor force flow rates, and the Sahm rule on current data, crediting Claudia Sahm and stating how the missing October 2025 is treated. Initial claims per 1,000 payroll jobs wait until the Department of Labor's data can be downloaded.

## Status, 23 December 2026

**Done.**
- Pipeline: BLS and BEA fetchers, Federal Reserve Bank and Treasury fetchers, raw archive with checksums, one mapping file, 14 checks that stop the run on failure, revision log; data to November 2026 (CPI and PCE).
- Real activity: nine pages, 85 measures (four of them orders and shipments after inflation) and 26 GDP components, with their own downloads and 8 checks.
- Labor market: eight pages, 232 measures and 176 industries, with their own downloads and 8 checks; the home page; the labor series in Build a chart.
- Live, with search listing off: Overview, Build a chart, Compare inflation measures, PCE, CPI, Make your own measure, What moved this month, Inflation breadth, Inflation expectations, Path to 2%, Methods and glossary.
- Design and usability pass: one file of design values, shared components, WCAG 2.2 AA checks on every page, light and dark, phone and laptop.
- Browser tests in Chrome, Firefox and WebKit at seven widths, run before launch or on request; decisions recorded with their reasons (`docs/DECISIONS.md`); one date control above every chart; Build a chart on headline PCE.
- Every view stored in the link, CSV of each view, browser numbers tested against the pipeline.
- Reuse terms read and recorded in `config/sources.yaml` for every outside series shown.

**Updates are automatic. The public launch is still to come:** search listing is off (`noindex: true` in `config/page.yaml`).

## Open decisions

- [x] **Front end:** Astro with Observable Plot.
- [ ] **Address:** `inflation.zoandriantomanga.com`, `tools.zoandriantomanga.com/inflation`, or a standalone name.
- [x] **Name:** US Economic Monitor.
- [x] **Licenses:** terms read, or written permission recorded, for every outside source shown (`config/sources.yaml`). Any other source is read before display; licensed third-party data stays out.
- [ ] **Main site fix:** redirect `zoandriantomanga.com` to `www.zoandriantomanga.com` at the registrar (the bare domain currently returns an error).

## Reference sites

The benchmarks for content, method and look, all checked in December 2026.

| Site | Why it matters |
| --- | --- |
| [BNP Paribas Inflation Tracker](https://economic-research.bnpparibas.com/html/en-US/Inflation-Tracker-2026-5/28/2026,53513) | Sell-side structure: contributions, breadth buckets, alternative measures, chart of the month |
| [Atlanta Fed Underlying Inflation Dashboard](https://www.atlantafed.org/research-and-data/data/underlying-inflation-dashboard) | Target-equivalent readings across horizons |
| [NY Fed Multivariate Core Trend](https://newyorkfed.org/research/policy/mct) | DFM trend split into common and sector-specific parts |
| [SF Fed supply- and demand-driven PCE inflation](https://www.frbsf.org/research-and-insights/data-and-indicators/supply-and-demand-driven-pce-inflation) | Driver decomposition with CSV downloads |
| [Cleveland Fed inflation nowcasting](https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting) | Benchmark for the future nowcast |
| [EconHeatmap (Adam Shapiro)](https://econheatmap.org/) | One-person tool suite; heatmap and ridge nowcast |
| [Adam Hale Shapiro personal site](https://adam-hale-shapiro.com/) | Model for linking tools from a personal site |
| [Inflation Monitor (Ed Al-Hussainy)](https://inflation-monitor-rust.vercel.app) | Depth of analytics: persistence, seasonality, CPI-PCE bridge |
| [Nowflation](https://nowflation.com/) | Real-time gauge and a public scoreboard against competitors |
| [Michael Kiley yield curve tracker](https://michaeltkiley.github.io/termprem/) | Real-time recursive estimation, clean single-purpose page |
| [Output gap nowcast (De Gorostiza-Roudnitski)](https://gillianedgroudnitski.github.io/output-gap.html) | Research method turned into a dashboard on GitHub Pages |
