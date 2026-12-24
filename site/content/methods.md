## Glossary

The same short labels are used on every page, in every CSV file and here.

- **m/m:** percent change from the previous month, seasonally adjusted, not annualized. This is
  the monthly change BLS and BEA print in their releases.
- **3m ann.:** percent change over 3 months, annualized: (index now / index 3 months ago)^4 − 1.
- **6m ann.:** percent change over 6 months, annualized: (index now / index 6 months ago)^2 − 1.
- **y/y:** percent change over 12 months. For CPI it uses the index that is not seasonally
  adjusted, as BLS publishes it; PCE is always seasonally adjusted.
- **q/q ann.:** percent change of a quarter's average index from the previous quarter,
  annualized: (average this quarter / average last quarter)^4 − 1. Seasonally adjusted.
- **2q ann. and 4q:** for quarterly series, the change over two quarters, annualized, and over
  four quarters.
- **pp:** percentage points, used for contributions.
- **Headline and core:** headline covers all items; core leaves out food and energy, whose prices
  swing most.
- **Contribution:** an item's weight times its price change, in percentage points of the total's
  change. Contributions of all items add up to the total.
- **Median and trimmed mean:** each month, items are ranked by their price change. The median is
  the change at which half of spending is below and half above; a trimmed mean cuts a share of
  spending from each end and averages the rest.
- **Breadth:** how widely price increases are spread. Here it is the share of core spending, or of
  categories, with y/y at or above a threshold such as 3%.
- **Breakeven inflation:** the difference between the yield of an ordinary Treasury note and the
  yield of an inflation-protected one (TIPS) of the same maturity.
- **Prices paid and received:** what firms pay for their inputs, and what they charge. Some surveys
  ask by how many percent; others publish an index.
- **Prices paid or received index:** the percent of firms reporting a rise less the percent reporting
  a fall. Above zero, more firms report a rise. It is not a rate of inflation.
- **Median projection (Fed officials):** the middle one of the forecasts that Federal Reserve Board
  members and Bank presidents publish four times a year.
- **Preliminary:** a first value that its publisher replaces with a final one.
- **2% reference:** the Federal Reserve's goal is 2% a year for headline PCE over 12 months. The
  site draws it as a reference line on other measures too; it is not a target for each category.
  On m/m it is the monthly pace that adds up to 2% a year, (1.02)^(1/12) − 1, about 0.17%.

## Data sources

- **U.S. Bureau of Labor Statistics (BLS):** the consumer price index (CPI) and its components,
  their spending weights (relative importance), producer price indexes (PPI) and import prices;
  payroll jobs, unemployment, participation, openings, hires, separations, flows and hours.
- **U.S. Bureau of Economic Analysis (BEA):** the price index for personal consumption
  expenditures (PCE) and its components, PCE spending, and the GDP price indexes; real GDP and its
  components, real consumer spending, income, saving, government purchases and trade.
- **U.S. Census Bureau:** the survey of plant capacity, retail sales, housing construction and new home sales (with the U.S. Department of Housing and Urban
  Development), and manufacturers' shipments and orders.
- **Federal Housing Finance Agency:** the purchase-only house price index. This product uses FHFA data but is neither endorsed nor certified by FHFA.
- **Federal Reserve Banks and Board, the University of Michigan and the U.S. Department of the
  Treasury:** the series credited to them (see "Series from other publishers" below).

BLS, BEA, Census Bureau, Federal Reserve Board and FHFA data are public domain. The others are shown under each publisher's
terms, with the credit those terms ask for, and are not covered by this site's license. Every
series is downloaded from its publisher's own site and kept as received; nothing is copied from
data aggregators.

Every number the site calculates is arithmetic on these published indexes and weights: percent
changes, weighted sums and sorting. The site estimates no statistical model and makes no
forecasts. Some of the Federal Reserve series it shows come from the Banks' own statistical
models; those are the Banks' numbers, shown as published.

### Rounding and revisions

Rates show one decimal, except m/m, which shows two, as monthly changes are small. Each number is
rounded once, from full precision, half up: 4.4453 shows as 4.4 and 4.45 as 4.5. A value that
rounds to zero shows no sign. CSV files carry eight decimals.

When BLS or BEA revise their data or seasonal factors, the site replaces its numbers with the
revised ones and logs each change; a past number on the site can therefore differ from an earlier
visit.

## Our calculations, page by page

<span id="chart-builder"></span>

### Build a chart

The rates above for every measure and PCE category that has them, from the published indexes. An
index is the published one divided by its value in the chosen month, times 100; series with no
published index have none. Series from other publishers are shown only as published:
never averaged, annualized or indexed. Household surveys, breakevens, firms' own costs and prices,
and price indexes are drawn in separate charts. For headline and core CPI and PCE, the 1-month
and 12-month changes are checked against those BLS and BEA publish, to their one decimal, for
each of the last 24 months.

Labor market series keep their own units: thousands of jobs, percent, a ratio, or percentage points, each unit in a chart
of its own. Jobs can be shown as added in the month, as the average per month over 3 or 12 months, as the change from a year earlier in percent (y/y), or as the level; a percentage
as the rate or its change in points.

Percent changes at a yearly rate (y/y and annualized) share a chart, whatever they measure: prices, pay, jobs, spending or output. m/m has its own. The 2% line
shows only on inflation, alone or with pay and labor costs. Numbers of homes at a yearly rate, homes under construction and each kind of level have charts of
their own. Monthly and quarterly series can share a chart, each at its own dates; all charts of a view have the same dates. GDPNow is drawn but is in no file.

Quarterly rates use the average index of the quarter's three months, and only quarters with all
three months published. CPI has no average for the fourth quarter of 2025, because October 2025
was never published, so it has no q/q ann. for 2025Q4 or 2026Q1.

<span id="breakdown"></span>

<span id="inflation-by-category"></span>

### PCE and CPI, by category

**PCE.** Every PCE category from BEA Tables 2.4.4U (price indexes) and 2.4.5U (spending), nested as BEA
nests them.

- **Top levels:** PCE = food and drink at home + energy + core PCE. Core = core goods + housing +
  core services excluding housing.
- **Lines left out or replaced:** net spending abroad and net foreign travel have no price index,
  so each is replaced by its two parts. Lines that repeat another are left out, as is the detail
  of nonprofit institutions' gross output (nonprofits stay as one row). Lines BEA subtracts
  ("Less:") enter with a negative weight.
- **Share:** the row's spending as a share of total PCE spending.
- **Contribution:** share at the start of the window times the rate, in percentage points of PCE.
- **Change from last month:** this month's contribution minus last month's, at the same rate.
- **Core services excluding housing:** the rate shown is BEA's published index for PCE services
  excluding energy and housing (Table 2.8.4). Its contribution is our calculation: core services'
  change with housing taken out by its spending share s at the start of the window,
  (change of core services − s × change of housing) / (1 − s), times its share, so that the
  parts of core add up. For this row only, share times rate differs slightly from the
  contribution.
- **Change between two dates:** For each row, at the rate chosen:
  change = contribution at To − contribution at From, with the contributions of this page, each with
  its own window. The parts of a row add up to its change as closely as their contributions
  add up at the two dates; the page states the gap of food, energy and core, and the largest among the
  other open rows. A contribution can change because the row's inflation changed or because its weight
  did; the panel shows both weights. All is worked out before rounding. A date without a published
  value gives a dash with its reason; no month is filled in.
  Worked example, y/y, PCE, November 2025 to October 2026, from BEA's Tables 2.4.4U and 2.4.5U: energy
  was 3.59% of spending in November 2024 with a rate of 4.08%, a contribution of 0.147; and 3.59% in
  October 2025 with a rate of 22.45%, a contribution of 0.806. Its change is +0.659 point.
- **By month colors:** three shades of orange for rates above 2%, 3% and 5% (on m/m, above the
  monthly paces that add up to 2%, 3% and 5% a year), blue when prices fell, no color from 0 to
  2%. Each cell is compared as displayed.
- **Known limitation, sums are approximate:** BEA's totals are chained (Fisher) indexes, and
  adding their parts with fixed shares does not reproduce them exactly. The three parts of PCE
  give a y/y within about 0.01 point of the published one; core's parts give it exactly; energy
  within 0.05. A few small rows with very large price swings (fuel oil; spending in the United
  States by nonresidents) do not add up closely to their parts: about one parent row in seven is
  more than 0.1 point off.

**CPI.** Every CPI item BLS publishes for the U.S. city average, nested as BLS nests them.

- **Top levels:** CPI = food + energy + core CPI. Core = core goods + core services.
- **Rates:** m/m, 3m ann. and 6m ann. use the seasonally adjusted index where BLS publishes one;
  y/y uses the unadjusted index, as BLS does.
- **Relative importance:** BLS's weight of the item, in percent of all items, at the start of the
  window. Where BLS printed none for a month, the last one is carried forward by prices within the
  same calendar year. The lowest rows have no published weight, so they show a rate only.
- **Contribution:** each month's price change times that month's own weight, added up over the
  window. A window that crosses January uses the old weights before it and the new ones after.
  BLS changes the weights
  every January, which alone separates weight times rate from the contribution: energy in November
  2026 had a weight of 6.3 at the start and a rate of 13.9%, which give 0.88, and contributes 0.91.
- **Checks:** our 12-month contributions, in every month, and one-month contributions of the
  current year are compared with the effects BLS publishes. One that differs by more than 0.0015
  percentage point is not shown. 3m ann. and 6m ann. contributions have no published counterpart.
- **Main parts and the total:** the line under the table adds up food, energy and core and gives
  the gap to the total. The parts lower down can add up to less than their row, because BLS does not
  publish every item.
- **Dashes:** the reason for each one is given under the table, on the cell and in the panel.

<span id="goods-housing-and-services"></span>
<span id="inflation-by-goods-housing-and-services"></span>
<span id="supply-and-demand"></span>
<span id="inflation-by-supply-and-demand"></span>

### Contributions over time

On the PCE and CPI pages: what each part adds to inflation, month by month.

**Food and energy, core goods, housing, other core services** (headline PCE or CPI, our calculation):

- **PCE, y/y:** a part's share of PCE spending at the start of the window times its rate; the four are rows of the table by category, with food
  and energy added together. At 3m ann., the share times the part's change over the three months, scaled by the ratio of the total's yearly
  rate to its own change over the three months, because energy prices can move so fast that a yearly rate no longer adds up.
- **CPI:** the arithmetic of the CPI breakdown.
- **Food is not the same in both.** In PCE it is food and drink bought to have at home; restaurant meals are in core services. In the CPI
  it includes restaurant meals.
- **Gap:** at y/y at most 0.06 point for PCE and 0.001 for the CPI since the series start; at 3m ann. 0.31 (December 2008) and 0.15.

**Core goods, housing, other core services** (core PCE or core CPI, our calculation):

- **PCE:** a part's share of core PCE spending at the start of the window times its rate.
- **CPI:** the arithmetic of the CPI breakdown, with weights in core CPI. Housing is BLS's shelter
  index; other services are core services less shelter, which BLS does not publish.
- **Gap:** the three contributions do not add up exactly to the published core rate. For PCE the gap
  comes from BEA's chained index; for 3m ann., from annualizing and from seasonal adjustment.

**Supply and demand** (headline or core PCE) and **cyclical and acyclical** (core PCE) are San Francisco
Fed series, as published. For the first, the Bank compares each PCE category's price and quantity in a
month with what a statistical model expected. If both moved the same way, the category is demand-driven
that month; if they moved opposite ways, supply-driven; if either moved too little to tell, ambiguous.
For the second, cyclical covers the core categories whose prices have moved with the state of the job
market, and acyclical the others; the Bank publishes each group's own rate and its contribution.

For every split, the page gives the gap between the sum of the parts and the published rate, for the
latest month and the largest one shown.

<span id="expectations"></span>

### Inflation expectations

One chart at a time, chosen under "Who". The Overview puts the latest value of each source on one
line, grouped by how far ahead it looks; past price changes, single items and indexes are left to the
other views, which show the history. The sources ask different people about different things (CPI,
PCE, unit costs, firms' own prices), so gaps between them are not errors. Percent and index values are
never on one chart. Quarterly and yearly surveys keep their own dates, marked with dots; no month is
filled in. Some surveys cover one region only, which the note under the chart names. The Philadelphia
Fed survey is shown but not offered as a download. Each series is defined under
[Series from other publishers](#series-from-other-publishers).

<span id="all-measures"></span>

### Compare inflation measures

Each measure is shown at its own latest month by default, as the indexes are released on
different days. Rates come from each index's seasonally adjusted series for m/m, 3m ann. and
6m ann. where one exists, and from the unadjusted series for y/y. Producer price indexes for
industries and import prices are published unadjusted only.

- **Core excluding more items** (core PCE excluding housing, health care, both, or housing and
  used vehicles): the published total with lines taken out by their share of its spending at the
  start of each window: (change of total − Σ sᵢ × change of line i) / (1 − Σ sᵢ), on cumulative
  changes, then annualized. Taking lines out of the published total keeps the result as close
  as possible to BEA's chained index, but it does not match a chained index exactly.
- **Make your own measure,** a page of its own: the same arithmetic on any PCE lines of the table by category. It starts from
  published PCE, or from PCE excluding food, excluding energy, or core PCE when food, energy or
  both are left out, so that leaving nothing out gives published PCE and leaving out food and
  energy gives published core PCE exactly. The page shows the result beside core PCE with the
  difference, your measure minus core PCE in percentage points, from unrounded values.
- **CPI services excluding shelter:** BLS publishes no such index, so it is chained from core
  services and shelter: between two published months, (w × change of core services − s × change
  of shelter) / (w − s), with their weights w and s for the first month. Known limitation: BLS's
  closest published index, services less rent of shelter, keeps energy services and tenants'
  insurance; its 12-month rate differed from ours by up to 0.6 point over the last two years and
  by 1.5 points in 2022, when energy prices moved most.
- **Median and trimmed means:** described below.
- **Inflation breadth rows:** the share of spending, or of categories counted once, with y/y at or
  above a threshold, or below zero (see Inflation breadth).
- **GDP prices (quarterly):** each quarter is labeled by quarter. The 3m ann. column holds
  q/q ann., the 6m ann. column two quarters annualized, and y/y four quarters; there is no m/m.
- **By month:** up to twelve months at y/y or m/m, ending by default at the latest month with CPI
  or PCE data, colored as on the PCE and CPI pages, by category.
- **2016–2019 average:** an optional column with each measure's average y/y over those years.
- A dash means a value cannot be computed; its reason is given: the month was not published,
  the rate needs a month that was not, or the series starts later.

### Median and trimmed-mean inflation

Each month, components are sorted by their one-month price change. The median is the change of
the component at which cumulative weight reaches 50%. A trimmed mean cuts a fixed share of weight
from each tail and averages the rest; a component on a cut point keeps the part of its weight
inside. Rates over 3, 6 and 12 months compound the monthly changes. These are our calculations,
not the Federal Reserve Banks' series.

**CPI** follows the Federal Reserve Bank of Cleveland's method: 45 components and 8% of weight cut
from each tail (the 16% trimmed mean), using seasonally adjusted indexes where BLS publishes them,
from 2012, when BLS weights begin. Owners' equivalent rent is split into its four regions, as in
the Cleveland Fed's method. BLS publishes the regional indexes but not their weights, so the
weights are solved from the published indexes: within a calendar year the national index is a
fixed-weight average of the regional ones, measured from the previous December,

    national(t) / national(Dec) = Σ over regions of share(r) × index(r, t) / index(r, Dec),

with shares that add up to one. Least squares is used only because the indexes are rounded to
three decimals; the result reproduces the national index to about 0.0003%. A year needs four
published months to be solved, so from January to March the previous year's shares are carried
forward, and the first months of a year can be revised slightly in April. Known limitation: the
Cleveland Fed seasonally adjusts the regional rent indexes with a statistical model; we use them
unadjusted.

**PCE** follows the Federal Reserve Bank of Dallas's trimmed mean: 24% of weight cut from the lower
tail and 31% from the upper, over its published list of 178 components, less one because BEA has
since merged two tenant-occupied housing lines. These cover all of PCE, food and energy included.
A component's weight is the average of two spending shares, both at last month's prices, one with
last month's quantities and one with this month's (quantity is spending divided by price). The
median uses the same components and weights; the Cleveland Fed's median PCE uses a longer list.

**How close they are:** our median and trimmed-mean CPI and median PCE are compared each run with
the Cleveland Fed's published series, which are not shown on the site. Average absolute gaps over
every common month, in percentage points, on 20 December 2026:

| Series | Change | Average gap | Largest gap |
| --- | --- | --- | --- |
| Median CPI | 1-month | 0.018 | 0.104 |
| Median CPI | 12-month | 0.062 | 0.322 |
| Trimmed-mean CPI | 1-month | 0.011 | 0.036 |
| Trimmed-mean CPI | 12-month | 0.022 | 0.103 |
| Median PCE | 1-month | 0.007 | 0.119 |
| Median PCE | 12-month | 0.037 | 0.310 |

<span id="what-moved-this-month"></span>

### What moved in prices this month

- **Contribution:** a component's weight times its one-month price change, in percentage points
  of the index's monthly change; for core, weights are shares of core. For CPI, last month's
  relative importance times the seasonally adjusted change, with each weight adjusted by the
  item's ratio of adjusted to unadjusted index relative to the same ratio for the total; this
  reproduces the effects BLS publishes. For PCE, the weight is the average of two spending shares
  at last month's prices, as for the trimmed mean.
- **Average and range:** this month's contribution is compared with the average, lowest and
  highest of the prior 12 months. Months with no published change are left out, not filled; the
  page names any item averaged over fewer than 11 months.
- **Solid dot:** a component is marked when this month is outside that range and more than 0.02
  point from its average. It is a visual marker, not a statistical test.
- **Not published separately:** what the listed components leave over (for CPI, mostly household
  operations, which has a weight but no published index). Because it is the remainder,
  contributions always add up to the total.
- **Check:** CPI contributions match the effects BLS publishes for every item and month of the
  current year, to rounding (earlier years are not compared, as BLS does not restate them after
  revising seasonal factors); PCE contributions match BEA Table 2.8.8 over 24 months.

<span id="how-widespread"></span>

### Inflation breadth

The finest published categories of core that do not overlap: BLS item strata for CPI (or the
expenditure class where no stratum is published), and the lowest lines of BEA Table 2.4.4U for PCE.

- **At or above a threshold:** the share of core spending on categories whose 12-month inflation
  is at or above 3%, 5% and 7%, or a threshold the reader chooses from 1% to 10%.
- **3m ann. above y/y:** the share of core spending on categories whose 3-month annualized rate is
  above their 12-month rate.
- **Weighted by spending or counted equally:** shares of spending (default), or the number of
  categories at or above the threshold out of all categories with a y/y that month.
- **Contribution:** the sum, over the categories at or above the threshold, of their share of the
  spending covered times their y/y, in percentage points. All categories together give the covered
  spending's weighted y/y, close to but not the published core rate. Always weighted by spending.
- **Owners' equivalent rent (CPI)** is split into its four regions, as for the median CPI, so that
  no single item is a third of core. Regional indexes are not seasonally adjusted, so their
  3-month rates are unadjusted.
- **Weights:** CPI relative importance of the previous month; PCE that month's spending. Shares
  are percent of the spending covered; lines BEA subtracts are left out, so PCE coverage is
  slightly above 100%.
- **Missing categories:** BLS does not publish every stratum every month. When one is missing and
  its parent is published, the parent replaces all its children that month at the parent's weight;
  otherwise the category is left out and named on the page.
- **Large moves:** when a share moves by more than 10 points in a month, the page names the
  category whose crossing of the threshold accounts for more than half of the move.

### Path to 2%

Arithmetic scenarios, not forecasts.

- **Changes leaving the window:** over the next 12 months, each month's y/y drops the seasonally
  adjusted monthly change of a year earlier.
- **Scenarios:** every month after the latest grows at one constant pace in the seasonally
  adjusted index: the average monthly change of the latest 3 months (geometric), the pace equal
  to 2% a year, (1.02)^(1/12) − 1, or a pace the reader chooses.
- **From adjusted to published y/y:** each projected adjusted level is turned into an unadjusted
  one with the seasonal factor (unadjusted ÷ adjusted) of the same calendar month a year earlier,
  or two years earlier if that month was not published, so a CPI scenario continues exactly from
  the published y/y. PCE is published adjusted only, so its factors are 1.
- **Pace needed:** the constant monthly pace g that puts y/y at the target h months after the
  latest month T, for h = 3, 6 and 9: (1 + g)^h = (1 + target) × NSA(T + h − 12) ÷ (SA(T) ×
  factor(T + h)). A negative pace means prices would have to fall every month until then.

## Labor market

232 measures, from 2000 or the first month published. They are seasonally adjusted where their publisher
adjusts them; the exceptions are named below.

**How changes are shown.** It depends on what is measured.

| Measure | Level | 1 month | 3 and 12 months |
| --- | --- | --- | --- |
| Payroll and household employment | Thousands of people or jobs | Change in thousands | Average monthly change in thousands: the change over the period ÷ 3 or 12 |
| Percentages, such as the unemployment rate | The percentage, as published | Change in percentage points | Change in percentage points over the period |
| Wages and labor costs, published as a level or an index | Not shown | m/m: percent change | 3m ann. and 6m ann.: percent change at a yearly rate. y/y: percent change. Quarterly: q/q ann. and y/y |
| Wages, published only as a growth rate (Atlanta Fed, Indeed) | The rate, as published | Change in percentage points | Change in percentage points over the period |
| Openings per unemployed person; Sahm rule | The ratio; percentage points | Difference | Difference over the period |
| Hours | Not shown | Percent change | 3 months: percent change at a yearly rate. 12 months: percent change |
| Weather-adjusted payroll jobs | Not published | Change in thousands, as published | None |

A quarterly series has no 1-month change; its "3 months" is the change from the quarter before.
For all BLS series, the 1-, 3- and 12-month changes are checked against those BLS publishes, for each of
the last 24 months. Changes at a yearly rate are our calculation, except that those
of labor costs are checked against the ones BLS publishes.

**Payroll jobs** come from the survey of employers (Current Employment Statistics). The main industries
must add up to total nonfarm; the update stops if they do not. BLS revises the first two
estimates of each month, and all of them once a year. **Household employment**, unemployment, participation
and employment ratios come from the survey of households (Current Population Survey). In January
it takes in new population estimates, and earlier months are not revised, so the January change in
household employment is not only a change in the number of people with a job.

**U-1 to U-6** are six definitions of unemployment that BLS publishes. U-3 is the official rate.

**Openings, hires, quits, layoffs and other separations** are rates from the Job Openings and Labor
Turnover Survey. Openings are a share of employment plus openings; the others are a share of employment.

**Openings per unemployed person** = job openings ÷ unemployed people, both in thousands, for the same month. BLS publishes
the inverse, with one decimal; ours must agree with it.

**Labor force flows.** BLS publishes how many people moved between employed, unemployed and not in the
labor force from one month to the next. The rate from state A to state B = people who went from A to B ÷ all people
counted in A a month earlier (the three flows that start in A). The three rates from a state add up to 100%.

**Sahm rule on current data** = the average unemployment rate of the latest three months − the lowest of
the three-month averages of the 12 months before. The rule is by the economist Claudia Sahm, and marks
0.50 percentage points. We calculate it on the unemployment rate as it stands today, not as first published.

**Hours.** Aggregate weekly hours of production and nonsupervisory employees, private sector, monthly; and hours worked in the
nonfarm business sector, quarterly.

**Average hourly and weekly earnings** come from the survey of employers: total pay ÷ hours, or ÷ jobs. They change when the mix
of jobs changes, not only when pay does. Series for all employees start in March 2006; those for production and nonsupervisory
employees are older.

**Employment cost index.** Quarterly; the cost of wages and benefits for a fixed mix of jobs. q/q ann. uses the seasonally
adjusted index, and y/y the unadjusted one, as BLS does.

**Usual weekly earnings** of full-time wage and salary workers, from the household survey, quarterly. The 10th percentile is the
amount that 10 percent of them earn less than. The median is seasonally adjusted for q/q ann., and its y/y uses the unadjusted
series; the other percentiles are not adjusted, so they have y/y only.

**Real earnings** are BLS's own series: earnings divided by the CPI, for all urban consumers (all employees) or for urban
wage earners and clerical workers (production and nonsupervisory employees).

**Labor costs** come from Productivity and Costs, quarterly. Hourly compensation is wages, benefits and other pay per hour; unit labor
costs are hourly compensation ÷ output per hour, so they fall when output per hour grows faster than compensation.

### Jobs, by industry

The pages Jobs, with its two views, and What moved in jobs this month use the payroll jobs of every
industry BLS publishes with the jobs report (Table B-1), seasonally adjusted and nested as BLS nests them. The two
industries of the specialty trades that separate residential from nonresidential work start in 2001, the others in 2000.
Finer industries come out a month later and are left out.

**Each column,** in thousands of jobs unless it says otherwise:

- 1m change = jobs this month − jobs the month before.
- 3m avg = (jobs this month − jobs 3 months before) ÷ 3, an average per month. 12m avg is the same over 12 months.
- Share = the industry's jobs ÷ total nonfarm jobs × 100.
- y/y = (jobs this month ÷ jobs 12 months before − 1) × 100.
- Contribution to y/y = the industry's change over 12 months ÷ total nonfarm jobs 12 months before × 100, in percentage
  points. The contributions of an industry's parts add up to its own.

**Other.** BLS does not publish every part of transportation equipment, of depository credit intermediation and of employment
services. What is left there is shown as "Other", our calculation: the industry less its published parts.

**Rounding.** BLS rounds each industry, the finer ones to a hundred jobs and the main ones to a thousand, so parts can differ
from their total by the rounding. The site checks that they never differ by more.

**Contributions over time** shows the changes above for the parts of total nonfarm: goods-producing, private service-providing
and government; or health care and social assistance, all other private industries (total private less health care and social
assistance) and government. Each split holds every job once, so the parts add up to the total.

**What moved in jobs this month** compares each industry's 1m change with the average, the lowest and the highest of its prior 12
changes. Its industries hold every job once; the row "Rounding" is the total less their sum. BLS revises
the last two months with each report, and every month once a year.

**Breadth of hiring** is the BLS diffusion index, as published: the percent of industries with more jobs than 1, 3, 6 or 12 months before, plus half of
the percent with no change. At 50, as many industries add jobs as cut them. BLS counts 4-digit industries, finer than the ones
shown here. The index over 12 months is not seasonally adjusted.

### Labor market series from other publishers

**Shown as published, with credit:**

- **Federal Reserve Bank of Atlanta,** Wage Growth Tracker: the median 12-month change in the hourly wage of the same people, a year
  apart, from the household survey. The Bank publishes 3-month averages, and 12-month averages for the finer groups, such as occupation or
  division, whose samples are small; Compare keeps the two apart. The "alternative version" is a second set the Bank publishes. It is not under this site's license.
- **Indeed Hiring Lab,** Indeed Wage Tracker (CC BY 4.0): the yearly growth of wages in job ads on Indeed, for the United
  States and by job category, from 2019; each month and its 3-month average.

- **Federal Reserve Bank of San Francisco:** the change in payroll jobs without the effect of unusual
  weather. The value is the official change less the weather effect in the Bank's file, for its model in which
  weather has the same effect in all regions. It is not under this site's license.
- **U.S. Census Bureau,** Quarterly Survey of Plant Capacity Utilization: the share of manufacturing plants running below full
  capacity that name insufficient supply of labor as a reason, from 2013.
- **Board of Governors of the Federal Reserve System:** the median of the longer-run unemployment rate in the
  latest projections, the gray line on the unemployment rate.

**Colors in the By month table** compare a value with its own series at the same rate, since 2000 or its
first month: the highest tenth and the next 15 percent in two oranges, the lowest tenth and the next 15 percent in two
blues, the middle half with no color. A series with fewer than 10 years of values has none. Orange is high and blue is low;
neither means good or bad.

**October 2025.** The household survey was not taken that month, because of the lapse in government
funding, and BLS did not collect it later. The gap is never filled:

| Measures | Months with no value | Changes that cannot be calculated |
| --- | --- | --- |
| Unemployment, participation, employment ratios, household employment, openings per unemployed person | October 2025 | 1 month: November 2025. 3 months: January 2026. 12 months: October 2026 |
| Labor force flows, which compare two months | October and November 2025 | 1 month: December 2025. 3 months: January and February 2026. 12 months: October and November 2026 |
| Atlanta Fed Wage Growth Tracker, which compares people a year apart | October 2025 and October 2026, as the Bank publishes it | 1 month: November 2025 and 2026. 3 months: January 2026 and 2027. 12 months: October 2026 and 2027 |
| Real earnings: no CPI for the month | October 2025 | m/m: November 2025. 3m ann.: January 2026. 6m ann.: April 2026. y/y: October 2026 |
| Usual weekly earnings, quarterly | Fourth quarter of 2025 | q/q ann.: first quarter of 2026. y/y: fourth quarter of 2026 |
| Sahm rule | October, November and December 2025, whose three-month averages need October | 1 month: January 2026. 3 months: January to March 2026. 12 months: October to December 2026 |

From January to December 2026, the Sahm rule compares with the lowest of the averages that exist: 9 to 11 of
them, not 12. Payroll jobs, hours, hourly and weekly earnings, the employment cost index, labor costs, openings, hires, quits and
layoffs were published for October 2025. Indeed's data have no gap.

**Not shown:** initial claims for unemployment insurance per 1,000 payroll jobs. The Department of Labor's
website refuses automated downloads.

## Real activity

Each group of the Compare table says whether it is after inflation, in current dollars, a count, an index or a rate. Data start in 2000, or when the series does. Everything is seasonally adjusted by its publisher, except the plant capacity survey. Each measure's panel names its BEA table and line.

**Rates:**

- q/q ann. = ((this quarter ÷ the quarter before)⁴ − 1) × 100, for quarterly series.
- m/m = (this month ÷ the month before − 1) × 100. 3m ann. = ((this month ÷ 3 months before)⁴ − 1) × 100. 6m ann. is the same
  over 6 months, squared. y/y = (this period ÷ a year before − 1) × 100.
- The saving rate is saving as a percent of disposable income, as BEA publishes it, with changes in points.

The q/q ann. rates of real GDP and its components are checked against the ones BEA publishes, for the last 24 quarters.

**GDP.** Contributions are BEA's (Table 1.1.2): how many percentage points of real GDP growth come from each component. They add up
to the growth of real GDP, apart from rounding. Imports count against GDP, because they are bought here and not produced here, so
their contribution is below zero when they rise. Inventories and net exports can be above or below zero and have no growth rate. The two splits
add BEA's contributions:

- Consumers; private investment, with inventories; government; net exports.
- Private domestic demand, which is consumer spending and private fixed investment (BEA's "final sales to private domestic purchasers");
  government; trade and inventories, which is net exports and the change in private inventories.

**Our calculations:**

- Real retail sales = the Census Bureau's retail and food services sales, seasonally adjusted, ÷ the CPI for all items, seasonally adjusted. The
  Bureau publishes sales in dollars only.
- Real orders and shipments of all factories = the Census Bureau's dollars, seasonally adjusted, ÷ the producer price index for total manufacturing industries (BLS
  series PCUOMFG--OMFG--, which is not seasonally adjusted).
- Real new orders of nondefense capital goods, and real shipments of those excluding aircraft = the Bureau's dollars ÷ the producer price index for private capital
  equipment (BLS series WPSFD41312, seasonally adjusted). It is the closest match, not the same list of goods: it covers aircraft too.
- Durable goods, with and without transportation, are in current dollars only: BLS publishes no producer price index for them.
- Real personal income = BEA's personal income ÷ the PCE price index. The other income measures are BEA's own real series.

**Housing.** The Census Bureau's numbers of homes, as published, in thousands. Permits, starts, completions and sales are at a yearly rate: the month's number,
seasonally adjusted, times 12. Homes under construction are a stock at the end of the month, never drawn with the others. Real residential investment is BEA's (Table
1.1.3, line 13). House prices are the change in the FHFA HPI® (purchase-only, seasonally adjusted, nominal): repeat sales of the same single-family homes with
mortgages owned or backed by Fannie Mae or Freddie Mac, not adjusted for inflation. This product uses FHFA data but is neither endorsed nor certified by FHFA.

**Business and industry:**

- Real business investment is BEA's (Table 1.1.3). Data centers are BEA's too, after inflation (Table 5.4.6U, from 2020): the buildings, which are part of structures.
- Orders and shipments are the Census Bureau's, in current dollars. Durable goods come out first in the advance report. Until the full report, the newest month and
  the month before are taken from it, and the newest is marked "advance"; the change over the month is then the one the Bureau publishes.
- Industrial production (2022 = 100) and capacity utilization are the Federal Reserve Board's G.17 release. Production measures the volume of output.
- Real manufacturing and trade sales are BEA's (Table 2BU).
- Labor productivity is BLS's index of output per hour; its q/q ann. and y/y are checked against those BLS publishes, for the last 24 quarters. Industrial production is
  checked against the changes in the Board's release, which holds the last six months and y/y.
- Total factor productivity is shown as the Federal Reserve Bank of San Francisco publishes it: 400 times the quarterly change in the logarithm. Citation: John G. Fernald, "A
  Quarterly, Utilization-Adjusted Series on Total Factor Productivity," [FRBSF Working Paper 2012-19](https://www.frbsf.org/wp-content/uploads/wp12-19bk.pdf)
  (updated March 2014). It is not under this site's license.
- Plant capacity: the share of manufacturing plants running below full capacity that name insufficient materials, or insufficient orders, from the Census Bureau's
  quarterly survey, from 2013, not seasonally adjusted.

<span id="what-moved-in-consumer-spending"></span>

**What moved in consumer spending** splits the m/m of real consumer spending into the contributions of its categories, the same ones as What
moved this month in Inflation, headline PCE. It covers consumer spending, not all of GDP.

- **Contribution** = the category's weight × its m/m in real spending, our calculation with BEA's formula. The weight is its spending in
  the month before, at the average of that month's prices and this month's, with the change of the overall price level taken out, as a share of the sum
  of all the weights.
- **Real spending and prices:** the m/m of the category's quantity index (Table 2.4.3U) and of its price index (Table 2.4.4U), seasonally adjusted.
- **Gap:** the formula is exact for BEA's finest categories. Ours are groups of them, so the sum can miss BEA's m/m: by at most
  0.03 point since February 2020 (May 2020), and by less than 0.005 over the last 24 months. The page gives the gap of the month shown.
- **Check:** where BEA publishes a category's contribution (Table 2.8.2), ours matches it to rounding over the last 24 months.
- **Average, range and solid dot:** as on What moved in prices this month.

<span id="breadth-of-production"></span>

**Breadth of production** is the Federal Reserve Board's diffusion indexes, as published (G.17, Table 6): the percent of the series of
industrial production that rose over 1, 3 or 6 months, plus half of the percent with no change. At 50, as many rise as fall. They cover factories,
mines and utilities only.

**October 2025** has no CPI, so real retail sales have no value that month, and the rates that need it are empty: m/m for November 2025, 3m
ann. for January 2026, 6m ann. for April 2026, and y/y for October 2026. BEA's series have no gap.

**GDP nowcasts** are shown as published, with credit, and are not under this site's license:

- **Federal Reserve Bank of Atlanta, [GDPNow](https://www.atlantafed.org/research-and-data/data/gdpnow):** from the third quarter of 2011. The estimates before the second
  quarter of 2014 were made before the Bank published them on its site. It is shown here but not in any download: get it from the Bank.
- **Federal Reserve Bank of New York, [Staff Nowcast](https://www.newyorkfed.org/research/policy/nowcast):** from the first quarter of 2016. The Bank stopped publishing in
  September 2021 and resumed on 8 September 2023: the third quarter of 2021 to the fourth quarter of 2022 have no estimate. The estimates it rebuilt for
  earlier years are left out. © Federal Reserve Bank of New York. Content from the New York Fed subject to the Terms of Use at
  newyorkfed.org.

For past quarters, the site shows each model's last estimate made before the day of BEA's first estimate, next to that first estimate; the
difference is the model's less BEA's, before rounding. BEA revised the quarters afterwards. In the Compare table and in Build a chart, a nowcast has the same value for a past
quarter and its latest estimate for the current one.

**The FOMC line** on the y/y of real GDP is the median longer-run growth rate in the latest projections of the Board of Governors of the Federal Reserve
System, with its date.

**Colors** By month and By quarter follow the same rule as on the Labor market pages, against each series' own history since 2000.

**Not shown:** the 30-year mortgage rate. Freddie Mac's content policy refers to syndication terms that its site does not give, and its terms of use do not allow
publishing its data without a written agreement. Nor the Chicago Fed National Activity Index. The Bank's legal notices cover non-commercial copies of written materials only, and do
not mention data.

## Series from other publishers

Shown on Compare inflation measures, PCE, Inflation expectations and in Build a chart. They are shown as published; breakevens are our
calculation from Treasury yields. All are credited as their publishers ask (the full credit
is in each measure's panel and in the CSV), and not covered by this site's license. They are never
mixed into our calculations. If a source cannot be read, its last good data stay, with the date
they were retrieved, in US Eastern time.

- **Federal Reserve Bank of Dallas:** trimmed mean PCE inflation (6-month annualized and 12-month),
  beside our own.
- **Federal Reserve Bank of San Francisco:** cyclical and acyclical core PCE inflation (y/y) and
  their contributions to it; supply-driven, demand-driven and ambiguous contributions to headline and core PCE y/y, in
  percentage points; the Inflation Shock Momentum Index. Some of these rest on the Bank's
  statistical models.
- **Federal Reserve Bank of New York:** Multivariate Core Trend inflation (the estimate of a
  statistical model, without its band). Survey of Consumer Expectations, a sample of US household
  heads: the median expected inflation 1, 3 and 5 years ahead (the last two are the 12 months that
  start two and four years from now); one year ahead by age, education and income; and the expected
  one-year change in the prices of gas, food, rent, medical care, college and homes. Empire State
  Manufacturing Survey (New York State) and Business Leaders Survey (service firms in New York State,
  northern New Jersey and southwestern Connecticut): prices paid and received indexes, against the
  month before and six months ahead.
- **Federal Reserve Bank of Atlanta:** sticky-price, core sticky, flexible and core flexible CPI
  (3-month annualized and 12-month). Business Inflation Expectations, firms in the Bank's district:
  mean expected growth of their own unit costs over the next 12 months and, each quarter, per year
  over the next 5 to 10 years.
- **University of Michigan, Surveys of Consumers:** US households' median expected change in prices
  over the next year, and per year over the next 5 to 10 years. The first value of a month is
  preliminary, and marked so.
- **Federal Reserve Bank of Richmond:** firms in the Bank's district, manufacturing and
  non-manufacturing: the average percent change in the prices they paid and received over the last
  12 months, and the change they expect over the next 12. Not seasonally adjusted.
- **Federal Reserve Bank of Cleveland:** the mean CPI inflation that chief executives of US firms
  expect over the next 12 months, each quarter, and on average over the next 5 years, each October;
  and the Bank's model of expected inflation over 1, 5 and 10 years.
- **Federal Reserve Bank of Dallas, business surveys:** Texas manufacturers and service firms: indexes
  of prices paid and received (inputs and selling prices), against the month before and six months ahead.
- **Federal Reserve Bank of Philadelphia, Survey of Professional Forecasters:** medians, each quarter:
  CPI over the next year and 10 years, PCE for the next quarter and 10 years, core PCE for the next
  quarter. Not offered as a download here.
- **Federal Open Market Committee:** the median projection of PCE and core PCE inflation for each
  year, fourth quarter to fourth quarter, and of PCE inflation in the longer run.
- **Federal Reserve Board:** the staff's TIPS model (D'Amico, Kim and Wei), expected inflation over 5
  and 10 years, on the last day published in each month; and its index of
  common inflation expectations, one quarterly index on a forecasters' scale and a households' scale.
- **U.S. Department of the Treasury, our calculation:** 5- and 10-year breakeven inflation, the
  par nominal yield less the par real (TIPS) yield, each day, averaged over the month; and the
  5-year forward, starting in 5 years, ((1 + b10)^10 / (1 + b5)^5)^(1/5) − 1, where b5 and b10 are the
  5- and 10-year breakevens. The current month is labeled "to date". There is no 1-year
  breakeven: Treasury's real yield curve starts at 5 years.

Rates sit in the matching columns; expectations, indexes and contributions are levels in their own
units, in the last column.

## Missing months

A change needs both of its months. If one was never published, the change is left empty and
labeled, never filled. October 2025 CPI was never published, so no CPI rate can start or end
there: for example the one-month changes for October and November 2025, the three-month rate for
January 2026, and the twelve-month changes for October 2025 and October 2026.

Our median and trimmed-mean CPI follow the Cleveland Fed's published rule for that gap:

| Month | Change used for each component | Motor vehicle insurance |
| --- | --- | --- |
| October 2025 | Average monthly pace from September to November | Left out |
| November 2025 | The same average pace | Left out |
| December 2025 | November to December, as usual | Left out: no November index |

When motor vehicle insurance is left out, the other components keep their relative weights.

CPI weights: BLS prints on each month's row the weight for the previous month, which applies to
the change into this month. September 2025's weight, whose row would be October 2025, is August's
weight updated by the item's price change relative to all items.

## References

- Bryan, M. F. and S. G. Cecchetti (1994), "Measuring Core Inflation", in N. G. Mankiw (ed.),
  *Monetary Policy*, University of Chicago Press.
- Federal Reserve Bank of Cleveland (2007), "Methodological Adjustments to the Median and 16
  Percent Trimmed-Mean CPI Estimators".
- Federal Reserve Bank of Cleveland, ["Median Consumer Price Index"](https://doi.org/10.26509/frbc-mediancpi)
  (doi:10.26509/frbc-mediancpi); ["16 Percent Trimmed-Mean Consumer Price Index"](https://doi.org/10.26509/frbc-trimmedmeancpi)
  (doi:10.26509/frbc-trimmedmeancpi); ["Median PCE Inflation"](https://doi.org/10.26509/frbc-mpce)
  (doi:10.26509/frbc-mpce).
- Federal Reserve Bank of Cleveland (2025), "Methodological Approach to Interpolating Missing
  October 2025 CPI Data".
- Dolmas, J. (2005), "Trimmed Mean PCE Inflation", Federal Reserve Bank of Dallas Working
  Paper 0506.
- Dolmas, J. (2009), "The 2009 revision to the trimmed mean PCE inflation series", Federal
  Reserve Bank of Dallas.
