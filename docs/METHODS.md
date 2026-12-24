# Methods

The full detail behind the numbers: files, settings and checks. The Methods page
on the site is written for readers (`site/content/methods.md`); keep the two in step, with every
formula and known limitation in both.

Every number the site calculates is arithmetic on published indexes and weights. No statistical
model is estimated. Some Federal Reserve Bank series shown on this site come from the Banks'
own models; they are shown as published and never enter our calculations. Component lists, trims
and weight sources are in `config/categories.yaml`; tolerances and known gaps are in
`config/sources.yaml`.

## Glossary

The same short labels are used on every page, in CSV headers and here.

- **m/m:** percent change from the previous month, seasonally adjusted, not annualized.
  This is the monthly change BLS and BEA print in their releases.
- **3m ann.:** percent change over 3 months, annualized: `(index now / index 3 months ago) ^ 4 - 1`.
- **6m ann.:** percent change over 6 months, annualized: `(index now / index 6 months ago) ^ 2 - 1`.
- **y/y:** percent change over 12 months. Not seasonally adjusted for CPI, as BLS publishes it.
- **q/q ann.:** percent change of the quarterly average index from the previous quarter,
  annualized: `(average this quarter / average last quarter) ^ 4 - 1`. Seasonally adjusted.
- **Quarterly y/y:** percent change of the quarterly average index from the same quarter a year
  earlier.
- **pp:** percentage points, used for contributions.

## Check against published changes

One-month changes use seasonally adjusted indexes. Twelve-month CPI changes use indexes that
are not seasonally adjusted, as BLS does; PCE is always seasonally adjusted. The unrounded
change must be within the tolerance of the published one-decimal figure, for each of the last
24 months. Both sides come from the current vintage. Changes that BLS printed earlier and
later revised go to the revision log and never fail the check.

## Rates

m/m and y/y are plain percent changes; 3m ann. and 6m ann. are compounded to an annual rate,
`(index now / index n months ago) ^ (12 / n) - 1`. The exported m/m and y/y are checked against
the published changes. Until 2026-12-21 the 1-month change was exported annualized; it is now
m/m, not annualized, to match the BLS and BEA releases.

Quarterly rates use the average index of the quarter's three months, and only quarters with
all three months published: CPI has no 2025Q4, because October 2025 is not available, so it
has no q/q ann. for 2025Q4 or 2026Q1.

The 2015–2019 average once shown beside each measure was removed in December 2026: the page
compares rates with the 2% reference line only, so that no past period reads as a norm.

## Build a chart

`pipeline/measures/chart_series.py` exports, for each series with a published price index, the
index as published, its quarterly averages, q/q ann. and quarterly y/y (`chart_series.json`).
Monthly rates are those already exported for Compare inflation measures and By category on PCE and CPI. In the browser,
an index is the published one divided by its value in the chosen month, times 100. Medians,
trimmed means and measures that leave items out have no published index, so none is offered.
Federal Reserve Bank series are never averaged, annualized or indexed. Added in December 2026,
when Build a chart replaced Inflation rates; no existing rate changed.

The y/y of payroll jobs is the `yy` of `pipeline/measures/industries.py`, checked against the percent changes BLS publishes; it is offered to compare
jobs with GDP. Yearly percent changes of prices, pay, jobs and volumes are one unit and share a chart; levels never join them.

## Contributions and what is unusual

**Contribution.** A component's weight times its one-month price change, in percentage points of
the monthly change in the index. It is not annualized. For core, weights are shares of core.

- **CPI:** last month's relative importance times the seasonally adjusted change. BLS publishes
  relative importance for unadjusted indexes, so each weight is multiplied by the item's ratio of
  adjusted to unadjusted index, relative to the same ratio for the total. This reproduces the
  effects BLS publishes.
- **PCE:** the weight is the average of two spending shares at last month's prices, as for our
  trimmed mean. Lines BEA subtracts (spending by foreign visitors, gifts sent abroad) enter with a
  minus sign.

**Average and range.** This month's contribution is compared with the mean, lowest and highest of
the prior 12 months. Months with no published change are left out, never filled: for November 2026
CPI the average uses 11 months, and 10 for motor vehicle insurance. The page names any item
averaged over fewer than 11 months.

**Solid dot.** A component is marked when this month is outside that range and more than 0.02
points from its average (`moved.marker_points` in `config/page.yaml`). The second condition keeps
out small items that leave a narrow range. It is a visual marker, not a statistical test.

**Not published separately.** What the listed components leave over. For CPI this is mostly
household operations, which has a weight but no published index. Because it is the remainder,
contributions and differences from average always add up to the total.

**Checks.** CPI contributions to all items must match the effect BLS publishes for every item and
month of the current year, to rounding. Earlier years are not compared, because BLS does not
restate effects when it revises seasonal factors. PCE contributions must match BEA Table 2.8.8
over 24 months. The remainder and the sum of groups have their own limits. On 2026-12-20, 429 CPI
and 504 PCE contributions matched.

## Breadth and acceleration

Covers core CPI and core PCE, and both excluding shelter.

- **Categories:** the finest published categories of core that do not overlap, listed in
  `config/categories.yaml` under `breadth`: 118 for CPI (BLS item strata, or the expenditure class
  where it has no published strata) and 186 for PCE (the lowest lines of BEA Table 2.4.4U). These
  are finer than the groups of "What moved this month", which keep their own list.
- **At or above thresholds:** the share of core spending on categories whose unrounded 12-month
  inflation is at or above 3%, 5% and 7% (`breadth.above_percent` in `config/page.yaml`). The
  check: each share lies between 0 and 100% and the shares fall as the threshold rises.
- **3-month above 12-month:** the share of core spending on categories whose 3-month annualized
  rate is above their 12-month rate. The same share counting each category once is in the table
  under the chart.
  CPI 3-month rates are seasonally adjusted where BLS publishes an adjusted index; 12-month CPI
  rates are not adjusted.
- **Count (page setting):** weighted by spending (default), or counted equally: the number of
  categories at or above the threshold out of all categories with a y/y that month.
- **Show (page setting):** the share at or above each threshold (default), or the contribution of the
  categories at or above it to the covered spending's y/y, in percentage points: the sum of share of
  the spending covered times y/y. "Counted equally" applies to shares only; contributions are
  always weighted by spending (the equal-count version was removed in December 2026, as it has
  no clear meaning as a contribution). All categories together give the covered spending's
  weighted y/y, close to but not the published core rate. Added so a reader can see how much of inflation,
  not only how much of spending, comes from fast-rising categories. The check covers both:
  counted shares stay between 0 and 100%, and both fall as the threshold rises, since every
  threshold is above zero. These columns load only when the setting is first changed.
- **Owners' equivalent rent (CPI):** split into its four published regions, as for our median
  CPI, so that no single item is a third of core. Each region's weight is the national weight
  times its share, solved from the published indexes. Regional indexes are not seasonally
  adjusted, so their 3-month rates are unadjusted. The page states the total size of owners'
  equivalent rent.
- **Default view:** PCE, which has finer categories, no single dominant item, and the same
  categories every month.
- **A reader's own threshold:** the pipeline also computes the share at or above every threshold from
  1% to 10% in 0.5-point steps (`breadth.custom_percent`), in the same pass as 3/5/7, and the order
  check covers all of them. The page loads these (`breadth_custom.json`, about 40 KB compressed)
  only when the control is first used, and shows them as published; it computes nothing itself.
- **Notes on large moves:** when a share moves by more than 10 points from one month to the next
  (`breadth.move_note_points`), the page names the category whose crossing of the threshold
  accounts for more than half of the move, or says that several categories crossed. Facts only.
- **Weights:** CPI relative importance from that month's row, which is the previous month's
  weight (November 2025, which has none, uses the next row). PCE uses that month's nominal spending.
- **Base:** shares are percent of the spending covered. Lines BEA subtracts
  (foreign visitors' spending, gifts sent abroad) are left out, so PCE coverage is slightly above
  100%. Excluding shelter, the base is core minus shelter (CPI) or housing (PCE).
- **Missing categories:** BLS does not publish every stratum every month. In a month where one is
  missing and its parent class is published, the parent class replaces all its children for that
  month, at the parent's weight. Otherwise the category is left out and named on the page. A month
  fails if the spending covered falls below the floor in `config/sources.yaml`, except for
  categories missing for a documented reason (motor vehicle insurance in November 2025 and 2026).
- **Gaps:** months with no 12-month core rate are blank.

## Path to 2%

Arithmetic scenarios, not forecasts.

- **Changes leaving the window:** over the next 12 months, each month's 12-month rate drops the
  seasonally adjusted monthly change from a year before it. The chart shows those changes.
- **Scenarios:** every month after the latest changes at one constant pace in the seasonally
  adjusted index: the average monthly change of the latest 3 months (geometric), or the pace equal
  to 2% annualized (1.02^(1/12) − 1).
- **Starting point:** each projected adjusted level is turned into an unadjusted level with the
  seasonal factor (unadjusted ÷ adjusted) of the same calendar month a year earlier, or two years
  earlier if that month was not published. 12-month rates are then computed from unadjusted
  levels, as BLS publishes them, so a CPI scenario continues exactly from the published 12-month
  rate. PCE is published adjusted only, so its factors are 1.
- **Pace needed:** the constant monthly pace g that puts the 12-month rate at 2% h months after the
  latest data month T, for h = 3, 6 and 9 (`config/page.yaml`):
  (1 + g)^h = 1.02 × NSA(T + h − 12) ÷ (SA(T) × factor(T + h)). A negative pace means prices would
  have to fall every month until then; the page says so when it happens.
- **Reader's pace and target:** the page can redo the scenarios for a monthly pace and a target
  the reader chooses. It uses the same arithmetic in the browser (`site/src/lib/scenarios.js`),
  from the index levels of the last 40 months, and tests check that at the default settings it
  gives the pipeline's paces, scenarios and paces needed. The facts line always uses the
  published figures.
- **Precision:** paces are exported with 6 decimals and rounded once, for display. Until
  2026-12-21 they were exported with 4 and rounded again to 2, which showed the October 2026
  PCE pace for 6 months ahead as 0.09% instead of 0.08% (0.084973).
- **Checks:** drift between the 12-month rates of the adjusted and unadjusted indexes must stay
  within 0.1 points over the last 24 months (0.04 at most since 2024), and each pace must
  reproduce 2% in its target month.

## Underlying gauges

3-month annualized and 12-month rates of:

- **Median and trimmed means:** our series above. The 12-month rate compounds the monthly
  changes, so for CPI it includes the October and November 2025 average pace.
- **Core goods and shelter:** published indexes. CPI: commodities less food and energy
  commodities, and shelter. PCE: goods excluding food and energy, and housing.
- **Services excluding shelter:** PCE publishes it (services excluding energy and housing, Table
  2.8.4). BLS does not, so for CPI it is chained from core services and shelter: between two
  published months the change is (w × change of core services − s × change of shelter) ÷ (w − s),
  with their weights for the first month. Adjusted indexes and adjusted weights give the 3-month
  rate; unadjusted ones give the 12-month rate. The chain starts in 2012, when weights begin,
  and stops at any month without weights. Its check recombines it with shelter and must return
  the published core services change; with the same weights this confirms the arithmetic
  rather than the method. An outside check compares its 12-month rate with BLS's published
  services less rent of shelter. That index removes rent, owners' equivalent rent and lodging,
  as ours does, but keeps energy services and tenants' insurance (about 3.5 of its 28.5 points of
  weight in November 2026). Its 12-month rate differed from ours by at most 0.6 points over the
  last 24 months and by 1.5 points in 2022, when energy prices moved most. The check allows 0.75
  points over the last 24 months.

## By category: PCE

Every PCE subcomponent from BEA Tables 2.4.4U (price indexes) and 2.4.5U (spending), 334 rows,
222 at the lowest level (`pce_breakdown` in `config/categories.yaml`).

- **Tree.** Our top levels: PCE (line 1) = food and drink at home (73) + energy (371: lines
  113 and 169) + core PCE (374). Core = core goods (375: lines 4, 23, 38, 62, 104, 120) +
  housing (153) + core services excluding housing (our own row: 172, 190, 209, 234, 252, 280,
  166, 342). Below these the nesting is BEA's own. The API does not give BEA's indentation, so
  the nesting was found once from the data: a line's children are the lines that follow it and
  add up to it in spending in every month of 2024 and 2025. It is stored in the configuration
  and checked again on every run.
- **Lines left out or replaced.** 145 (net expenditures abroad) and 333 (net foreign travel)
  have no published price: each is replaced by its two parts, 146 and 149, 334 and 338. 157
  to 159 repeat 156. Nonprofit gross output detail (343 to 368) is left out; 342 stays one row.
  Lines named "Less:" (149, 274, 338) enter with a negative weight.
- **Check.** Every row's children must add up to it in spending in every month since 2007,
  within rounding (the larger of 2 million dollars and 0.6 million per child). BEA's names must
  match the configuration. Either failure stops the run.
- **Rates.** m/m, 3m ann., 6m ann. and y/y of each row's own price index.
- **Share.** The row's spending as a share of total PCE spending, signed.
- **Contribution.** Share at the start of the window times the rate, in percentage points of
  PCE. This is the default bar.
- **Change from last month.** This month's contribution minus last month's, at the same rate
  (each with its own start-of-window share).
- **Change between two dates** (the Change view). For each row, at the rate chosen:
  change = contribution at To − contribution at From, with the contributions defined above, each with
  its own window. The parts of a row add up to its change as closely as their contributions
  add up at the two dates; the page states the gap of food, energy and core, and the largest among the
  other open rows. A contribution can change because the row's inflation changed or because its weight
  did; the panel shows both weights. All is worked out before rounding. A date without a published
  value gives a dash with its reason; no month is filled in.
  Worked example, y/y, PCE, November 2025 to October 2026, from BEA's Tables 2.4.4U and 2.4.5U: energy
  was 3.59% of spending in November 2024 with a rate of 4.08%, a contribution of 0.147; and 3.59% in
  October 2025 with a rate of 22.45%, a contribution of 0.806. Its change is +0.659 point.
- **2% reference.** A thin line at 2% (`goal_percent` in `config/page.yaml`) on the panel's
  time series and on Compare inflation measures. On m/m it is drawn at the monthly pace
  that compounds to 2% a year, (1.02)^(1/12) − 1, about 0.17%, and labeled "2% a year". The
  Fed's 2% target is for total PCE over 12 months, not for each category: the page says the
  line is a reference.
- **By month colors.** Three shades of orange for rates above 2%, 3% and 5% a year
  (`shade_percent` in `config/page.yaml`; on m/m, the monthly paces that compound to each,
  exported as `shades`); light blue when prices fell (rate below zero); no color from 0 to 2%.
  The steps at 3% and 5% are round numbers chosen for display, not official thresholds. Each cell is compared as displayed. Changed in December 2026 from one shade (above 2%), so
  that faster rates stand out; the same on Compare inflation measures.
- **Category panel.** Every month of the row at the table's rate, with the 2% reference.
- **Any month.** The table can show any past month. The page rebuilds it from the history file
  (each row's rates and share of PCE spending by month, six decimals): rate, share at the start
  of the window, contribution (share × rate) and change from the previous month, the pipeline's
  arithmetic. Tests check the result equals the pipeline's at the latest month for every row and
  rate, as displayed. Contributions and shares are exported with six decimals so that the page
  rounds them only once. "By month" shows any period of up to twelve months.
- **Removed (December 2026): each row's 2016–2019 average ("normal"),** its column, the
  "contribution above normal" and "difference from normal" bars, and the color bands built on
  it. Reason: a single 2% reference is simpler to read and does not suggest that each category
  has its own target.
- **Core services excluding housing.** The rate shown is BEA's published index for PCE
  services excluding energy and housing (Table 2.8.4), as on Compare inflation measures. Its contribution is
  author's calculation: core services' change (line 376) with housing (153) taken out by spending
  share at the start of the window, (change of 376 − s × change of 153) / (1 − s), times its
  share, so that the parts of core still add up. For this row only, share times the rate shown
  differs slightly from the contribution.
- **Sums are approximate.** BEA's aggregates are chained (Fisher) indexes; adding children with
  fixed start-of-window shares does not reproduce them exactly. On the 25 Nov 2026 data, adding
  the three parts of PCE gives a y/y within 0.01 point of the published one, and core's three
  parts give it exactly; energy is within 0.05. A few small rows with very large price swings
  (fuel oil; spending in the United States by nonresidents, a "Less:" line) do not add up
  closely to their parts: 16 of 111 parents are more than 0.1 point off.

## CPI breakdown

Every CPI item BLS publishes for the U.S. city average, nested as in BLS's own detailed table
(`cpi_breakdown` in `config/categories.yaml`; 336 rows).

- **Tree.** CPI = food + energy + all items less food and energy. Core = commodities less food and
  energy commodities (core goods) + services less energy services (core services). Below these the
  nesting is BLS's, down to the lowest published level. The lowest rows of all (BLS codes that
  start with SS, such as bread other than white) are indexes BLS publishes without a weight: they
  have rates, but no relative importance and no contribution.
- **Check of the tree.** In every month since 2012, the relative importance of a row's parts adds
  up to the row's, within rounding (0.0006 for each number). Where BLS keeps an item unpublished
  (legal services, household repair, "unsampled" items), the parts may add up to less, never to
  more. Food + energy + core, and the parts of each, must add up exactly.
- **Rates.** m/m, 3m ann. and 6m ann. from the seasonally adjusted index where BLS publishes one,
  otherwise the unadjusted one; y/y from the unadjusted index, as BLS does.
- **Relative importance.** The weight of an item in a month, in percent of all items. BLS prints
  the weight of month t with the index of month t + 1. The weight of December already holds the
  new spending weights that take effect in January. Where BLS printed none (November 2025, and
  items published every other month), the last printed weight is carried forward by prices within
  the same calendar year of weights, which is how BLS defines relative importance:
  w(t) = w(s) × (item index t / item index s) / (all-items index t / all-items index s).
- **Contribution over a window.** Each month's change counts with that month's own weight, so a
  window that crosses January uses the old weights before it and the new ones after. With W the
  weight (percent), I the item's index and T the all-items index, over the months m in the window,
  contribution = Σ W(m) × (I(m+1) / I(m) − 1) × T(m) / T(start), in percentage points of the
  change in CPI. This is how a fixed-weight index moves, so the parts add up to the total. BLS
  changes the weights every January, which alone separates weight times rate from the contribution: energy in November
  2026 had a weight of 6.3 at the start and a rate of 13.9%, which give 0.88, and contributes 0.91. With the
  first weight only carried by prices, the two are equal (checked for this case, December 2026).
  Contributions to m/m, 3m ann. and 6m ann. use adjusted indexes, with each weight multiplied by
  the item's ratio of adjusted to unadjusted index, relative to the same ratio for all items.
- **3 and 6 months, annualized.** The contributions over the window are all multiplied by one
  number, the annualized rate of CPI divided by its change over the window, so that they add up to
  the annualized rate.
- **A month never published** (October 2025, or an item's own gap) is stepped over: the change from
  the last published month to the next counts with the weight of the last published month. No value
  is made up for the missing month, and a rate or contribution that starts or ends there is a dash.
  BLS did publish a few items for October 2025 (gasoline, for example): their rates are shown, but
  no contribution, which needs the all-items index.
  A step over a missing December is not made, as the weights change there.
- **Check against BLS.** BLS publishes each item's effect on all items for one month (adjusted) and
  for 12 months (unadjusted), with three decimals. Our 12-month contributions are compared with
  them in every month since 2013, and our one-month ones for the current year, since BLS does not
  restate effects when it revises seasonal factors. A contribution further than 0.0015 point from
  BLS's is not shown: a dash and the reason take its place. If this happens to CPI, food, energy
  or core in the latest month, the run stops. Contributions at 3m ann. and 6m ann. have no
  published counterpart; they come from the same code.
- **How far the main parts are from the total.** The page gives the sum of food, energy and core,
  the CPI rate and the gap between them, for the month and rate shown. At y/y the gap is rounding;
  at m/m it is larger, as BLS adjusts all items from its adjusted parts. The run stops above 0.03
  point at m/m or 0.005 at y/y over the last 24 months.

## Contributions over time

On the PCE and CPI pages: headline inflation in four parts and core inflation in three (below); on PCE also supply and
demand, and cyclical and acyclical categories (the San Francisco Fed's series, under "Series from other publishers").

**Core in three parts.** What core goods, housing (shelter in the CPI) and core services excluding housing each add to core
inflation, every month, at y/y or 3m ann. (`pipeline/measures/core_parts.py`).

- **PCE.** The part's share of core PCE spending at the start of the window times its rate, the
  arithmetic of the PCE table By category with core instead of total PCE as the whole. Core services
  excluding housing uses our own rate for its contribution and BEA's published rate as its rate.
- **CPI.** The arithmetic of the CPI breakdown with core CPI as the whole: each month's change at
  that month's weight in core. Core services excluding shelter is core services minus shelter;
  its own rate is our derived one, as on Compare inflation measures.
- **The gap.** The sum of the three contributions minus the published core rate, given on the page
  for the latest month and as the largest over the months shown. It comes from BEA's chained
  indexes for PCE, and at 3m ann. from adding up annualized rates; for the CPI, from BLS
  adjusting core from its adjusted parts. The run stops if it passes the limit in
  `config/sources.yaml` (`core_parts`).
- A month whose window starts or ends in a month never published has no bar.

**Headline in four parts** (`headline` in `core_parts.json`): the same three, and food and energy, with total PCE or CPI as the whole.

- **PCE, y/y:** the sum of the rows of By category: food and drink at home plus energy, core goods, housing, core services excluding housing.
- **PCE, 3m ann.:** share × the part's change over three months, times (annual rate of the total ÷ change of the total). Reason: with
  each component at its own annual rate, the sum is far from the total when energy prices move fast. By category uses each
  component's own annual rate, so at 3m ann. its contributions can differ from these.
- **CPI:** the arithmetic of the CPI breakdown, food plus energy (SAF1, SA0E), SACL1E, SAH1, and SASLE less SAH1.
- **Limits:** `headline_parts` in `config/sources.yaml`. Largest gaps, December 2026: PCE 0.061 (y/y, September 2009) and 0.305 (3m ann.,
  December 2008); CPI 0.001 and 0.148 (February 2020).
- In Build a chart each part is `pce_part_*` or `cpi_part_*`. In the browser: `site/test/new-pages.test.js`, `site/test/menus.test.js`.

## Compare inflation measures

The table shows any month (from the measures' monthly history) or a run of up to twelve months
at y/y or m/m. By month ends by default at the latest month with CPI or PCE data; a market series
can run a month ahead, and that month stays selectable. Rows sort by group, by latest release (the index released most recently first) or
by any rate. An optional column gives each measure's mean y/y over 2016–2019 (`average_years`
in `config/categories.yaml`), off by default. A value that cannot be computed shows a dash and
the reason: the month was not published, the rate needs a month that was not, or the series
starts later.

### Measures

Measures in six main groups (PCE; CPI; producer prices; import prices; GDP prices;
expectations), each from its original source and listed with it in `config/categories.yaml`
(`pce_alternatives`; the page counts them from the data):

- **PCE:** BEA Table 2.4.4U lines (PCE, core, excluding food or energy, market-based, goods,
  services, core services, housing, health care, food and drink at home, energy); core services
  excluding housing as BEA publishes it (Table 2.8.4); core with housing, health care or used
  vehicles left out (author's calculations, below); our median and trimmed mean.
- **CPI:** BLS series: all items, core, all items less shelter, core goods, services less energy,
  food, energy, shelter, rent, owners' equivalent rent; core services excluding shelter
  (derived, see Underlying gauges); our median and 16% trimmed mean (Cleveland Fed method).
  m/m, 3m ann. and 6m ann. use the seasonally adjusted index, y/y the unadjusted one.
- **Inflation breadth:** for core and for all items, PCE and CPI, the share of spending (or of
  categories, each counted once) with y/y at or above 3% and 4%, and below 0%. All items adds food
  and energy to the core categories: for PCE the lowest lines of Table 2.4.4U for food and drink
  at home and energy; for CPI the food and energy expenditure classes of our median CPI (`breadth.measures` in
  `config/page.yaml`; "at or above" includes the threshold, on this page and on Inflation breadth
  alike). Shares have no m/m, 3m or 6m.
- **Producer and import prices:** BLS PPI final demand and final demand less foods, energy and
  trade services (seasonally adjusted for the short rates); the PPI industry indexes for selected
  health care industries, hospitals, general hospitals, physicians' offices, nursing care,
  medical and diagnostic laboratories, home health care, scheduled passenger air (all and
  domestic), manufacturing, trade, transportation and warehousing, and other selected services
  (not seasonally adjusted: BLS publishes no adjusted index); BLS import prices, all and excluding
  fuels.
- **GDP price indexes (quarterly):** BEA Tables 1.1.4 and 1.6.4, line 1. Each quarter sits on its
  last month: q/q annualized in the 3m ann. column, two quarters annualized in 6m ann., four
  quarters in y/y; no m/m.
- Each measure shows its own latest month by default, since the indexes are released on
  different days. The former Underlying inflation page (our median and trimmed means, and the simple splits) is
  now part of this page; its addresses redirect here.

How the PCE rows are computed (`pipeline/measures/alternatives.py`, with the PCE table's
rates):

- **Published by BEA and parts:** Table 2.4.4U lines, as published.
- **Core excluding more items** (core excluding housing, health care, both, or housing and
  used vehicles) and core services
  excluding housing: a published total with lines taken out by spending share at the start of
  each window, `(change of total − Σ sᵢ·change of line i) / (1 − Σ sᵢ)`, on cumulative changes,
  then annualized. We take the lines out of the published total rather than re-adding all the
  remaining parts, so that the result stays as close as possible to BEA's chained index.
- **Median and trimmed mean, all items:** the existing calculation (see "Median and
  trimmed-mean inflation", PCE). They cover all of PCE, food and energy included, not core only:
  the 177 components are the Dallas Fed's list for its trimmed-mean PCE, and the 24% and 31%
  cuts are the Dallas Fed's published method. Our own calculation, not the Dallas Fed's series,
  which is shown beside it, credited to the Bank. Monthly values, compounded over 3, 6 and 12
  months.
- **Make your own measure** (its own page): the same arithmetic on every line of the PCE table By category. It
  starts from published PCE, or from PCE excluding food, excluding energy or core PCE when food,
  energy or both are left out, so that leaving nothing out gives published PCE and leaving out
  food and energy gives published core PCE exactly. "Less:" lines enter with a negative share.
  The page shows the result beside core PCE with the difference (yours minus core, pp, from
  unrounded values; `alternatives-view.js`, `difference`), and what is left out as removable tags.
  The page's tests compare it with the pipeline for core excluding housing, health care and
  both, and for the published starting points.

## Compare inflation measures: how the table is built

- Rates come from BEA's and BLS's price indexes; m/m and y/y are not annualized. Each index's m/m,
  3m ann. and 6m ann. use its seasonally adjusted index where one exists, and y/y the unadjusted
  one; producer price indexes for industries and import prices are not seasonally adjusted.
- Quarterly GDP price indexes (Tables 1.1.4 and 1.6.4) are dated by quarter ("Q3 2026"). The
  3m ann. column holds q/q ann., the 6m ann. column two quarters annualized, and y/y four
  quarters; they have no m/m. The cells and the CSV say so.
- Measures that leave lines out take them out of the published total by their share of its
  spending at the start of each window, so they do not match a chained index exactly.
- "Inflation breadth" rows are shares, in percent, of spending or of categories with y/y at or above
  a threshold, or below zero (see "Inflation breadth").
- CPI services excluding shelter is derived, as BLS publishes no such index. The median and 16%
  trimmed-mean CPI follow the Cleveland Fed's method; the PCE median and trimmed mean cover all of
  PCE and follow the Dallas Fed's method (above). All four are the author's calculations.
- Series from other publishers (Federal Reserve Banks, the Board, Michigan, Treasury) are described in the next section.
- Main groups (PCE, CPI, producer prices, import prices, GDP prices, expectations) and their
  subheadings open and close, and all start closed. One or two key rows of each main group stay in
  view under its heading (`config/categories.yaml`, `key_rows`). Sorting covers every measure.

## Series from other publishers

The PCE page gives the gap between the sum of the San Francisco Fed's parts and BEA's
published y/y, for the latest month and as the largest shown, and in its Method note the largest in any
month since January 2008, rounded up to 0.1 point (`lib/parts-view.js`). The parts are never rescaled.
The Bank's own cyclical and acyclical contributions to core PCE were added in December 2026, so that
this split can be shown as contributions without a calculation of ours.

Shown on Compare inflation measures, PCE, Inflation expectations and in Build a chart under each publisher's terms (`config/sources.yaml`, `licences`), with the
credit those terms ask for, and outside this site's CC BY license. Each file is fetched from the
publisher's own site, never from FRED, kept as received in `data/raw/<source>/<date>/`, and read
by `pipeline/fetch/external.py`:

- Dallas Fed trimmed mean PCE (6-month annualized and 12-month), beside our own trimmed mean.
- San Francisco Fed: cyclical and acyclical core PCE (y/y) and their contributions to core PCE y/y;
  supply-driven, demand-driven and ambiguous contributions to headline and core PCE y/y (percentage points); the Inflation Shock
  Momentum Index.
- New York Fed: Multivariate Core Trend inflation (the estimate, not its band); the surveys below.
- Atlanta Fed: sticky, core sticky, flexible and core flexible CPI (3-month annualized and
  12-month); the survey below.
- Treasury: 5- and 10-year breakeven inflation (par nominal yield less par real yield) and the
  5-year forward, starting in 5 years, ((1 + b10)^10 / (1 + b5)^5)^(1/5) − 1, each day, then averaged over
  the month. No 1-year breakeven: the real yield curve starts at 5 years.

### Expected inflation and firms' prices

Added in December 2026. Definitions are those of each publisher's own files and pages.

| Source | Series | Statistic and horizon | Dates |
| --- | --- | --- | --- |
| University of Michigan, Surveys of Consumers | expected change in prices, next year and next 5 to 10 years | median, percent a year; US households. A preliminary month is marked until the final release | monthly |
| New York Fed, Survey of Consumer Expectations | inflation 1, 3 and 5 years ahead; price of gas, food, rent, medical care, college and homes one year ahead; inflation one year ahead by age, education and income | median; US household heads. Three and five years ahead are the 12 months that start two and four years from the survey | monthly |
| Cleveland Fed, Survey of Firms' Inflation Expectations | CPI over the next 12 months; CPI, average of the next 5 years | mean of chief executives of US firms | quarterly from April 2018, on the quarter's first month; the 5-year question each October |
| Atlanta Fed, Business Inflation Expectations | growth in own unit costs over the next 12 months, and per year over the next 5 to 10 years (fractions turned into percent) | mean; firms in the Sixth District. Not inflation | monthly; the longer question quarterly |
| Richmond Fed, manufacturing and non-manufacturing surveys | prices paid and received: last 12 months, and expected over the next 12 | average percent change, not seasonally adjusted; Fifth District | monthly |
| New York Fed, Empire State Manufacturing and Business Leaders surveys; Dallas Fed, Texas Manufacturing and Texas Service Sector Outlook surveys | prices paid (inputs) and received (selling): now, and six months ahead | index: percent of firms reporting a rise less percent reporting a fall, against the month before. Seasonally adjusted by the Bank where needed; Business Leaders prices are not | monthly |
| Philadelphia Fed, Survey of Professional Forecasters | CPI over the next four quarters and 10 years; PCE next quarter and 10 years; core PCE next quarter | median, annualized or a yearly average | quarterly, on the quarter's middle month |
| Federal Open Market Committee, Summary of Economic Projections | PCE and core PCE for the year of the meeting and the next three; PCE longer run (none is given for core) | median of participants, fourth quarter to fourth quarter; from September 2015 | four meetings a year; no projections in March 2020 |
| Cleveland Fed, expected inflation model | CPI over 1, 5 and 10 years (fractions turned into percent) | model estimate | monthly |
| Federal Reserve Board, D'Amico, Kim and Wei TIPS model | expected CPI inflation, 5 and 10 years | model estimate; the last day published in each month | monthly |
| Federal Reserve Board, Index of Common Inflation Expectations | one index on two scales: forecasters' 10-year PCE, and Michigan's 5 to 10 years | model estimate | quarterly |

- **Richmond horizon.** The Bank's data dictionary describes all its survey questions as six months
  ahead and its price changes as annualized; its monthly releases describe the price questions as the
  last 12 months and the next 12. The site uses the releases' wording, and the latest values of the
  file equal those the releases print.
- **Own dates.** A quarterly or yearly series has values at its own dates only (`published` in
  `config/categories.yaml`). Charts mark each with a dot and join them by a line; no month is filled.
- **Not offered as a file.** A licence with `download: false` (the Philadelphia Fed survey) is shown
  in charts and tables but left out of every CSV and of the files the site serves. Its values are exported to `data/processed/display_only.json`, which only the site's build
  reads, and are carried inside the pages that draw them.
- **Update.** `make outside` fetches these sources alone and recomputes from the BLS and BEA files
  already stored; `make outside ONLY="michigan richmond"` fetches those named.
- **Raw files made public.** Only those of the US government: BLS, BEA, the Treasury and the Federal
  Reserve Board with the FOMC (`raw_archive: true` in `config/sources.yaml`). The files of Michigan and of
  every regional Federal Reserve Bank stay out of the data releases and of `data/raw_manifest.csv`.
- **Left out.** CBO's projections: its site refuses automated requests, so neither its terms nor its
  file could be read. The CFO Survey: it has three publishers, and its use needs their written permission.

Rates sit in the matching columns (3m ann., 6m ann., y/y); levels (expectations, indexes,
contributions) sit in the last column with their own units. No average or other number is derived
from these series, and none enters our own calculations; a test checks that our measures are the
same with or without them. If a source cannot be read or its file has changed, its last good data
stay, marked with the date they were retrieved, and the BLS and BEA update goes on. A file that ends
before the last good data, lacks a series, or has a new value further from the one before than 10 times the widest step in
its history (`checks.outside`), counts as a failed read. On GitHub, whose computers start
with no raw files, the last good data are those of the last export (`external.json`, `display_only.json`),
with the day the source first failed (`failing_since`).

**Retrieval dates** are in US Eastern time, on the page and in the files (`retrieved_on` in
`pipeline/fetch/common.py`). They come from the time recorded beside each raw file; the files of
22 December 2026 that have none use the file's own time. Raw folders and `data/raw_manifest.csv` keep the UTC day.

**A sort by a rate** on Compare inflation measures ranks rates in percent, the Banks' own included
(also when shown as a level, such as the New York Fed's core trend). Shares, indexes,
contributions and expectations are left out and counted (`leftOut` in `alternatives-view.js`).

## Labor market

The readers' version, with every formula and the months lost to October 2025, is "Labor market" in
`site/content/methods.md`. Here: files, settings and checks.

- **Settings:** `config/labor.yaml`, one line per indicator: series (`series`, or `from` for our calculations and outside
  files), `unit`, `release`, `survey`. Units: `jobs`, `change` (a published monthly change), `percent`, `pp`, `ratio`,
  `index` (hours), `wage` (pay and labor costs), `growth` (a growth rate shown as published). `series_yy`: the unadjusted series BLS bases y/y on.
  `depth`: indent in Compare. `status: planned` is not downloaded; `left_out` says `why`. `known_gaps` lists the only months that may be missing.
- **Data:** BLS files are kept in `data/raw/bls_labor/`, apart from Inflation's, so that neither monitor reads the
  other's. BLS is asked from 1998, so that 12-month changes and the Sahm rule start in 2000. Quarterly values are dated to the quarter's
  last month. Outside files: `labor_external` in `config/sources.yaml`.
- **Measures** (`pipeline/measures/labor.py`): with L the level, jobs: L(t) − L(t−1), (L(t) − L(t−3)) ÷ 3, (L(t) − L(t−12)) ÷ 12.
  Percentages, ratios and the Sahm rule: L(t) − L(t−h). Hours: 100 × (L(t) ÷ L(t−1) − 1), 100 × ((L(t) ÷ L(t−3))^4 − 1),
  100 × (L(t) ÷ L(t−12) − 1). Wages and labor costs: the same, and 100 × ((L(t) ÷ L(t−6))^2 − 1); y/y from `series_yy` where given. Growth rates: L(t) − L(t−h). Flows: 100 × flow ÷ sum of the three flows from the same state. Openings per unemployed person:
  JTS000000000000000JOL ÷ LNS13000000. Sahm rule: mean of LNS14000000 over t−2 to t, less the minimum of the same mean over t−12 to
  t−1; a mean with a missing month does not exist, and is not in the minimum.
- **Checks** (`pipeline/validate/labor.py`; tolerances in `config/sources.yaml`, `checks.labor`): licenses; every series present and
  no unknown missing month; changes against BLS's own (`net_changes`, `pct_changes`, and the change series of `check_changes`
  for hours, labor costs and the ECI), 24 months; the eleven main industries against total nonfarm, durable and nondurable against manufacturing, federal, state
  and local against government, private and government against the total; quits, layoffs and other against total separations; unemployed ÷ (employed + unemployed) against the
  unemployment rate; the openings ratio against JTS000000000000000UOR; flow rates against 100.
- **Jobs, by industry** (`config/industries.yaml`, `pipeline/measures/industries.py`, `pipeline/export/labor.py`; formulas in the readers'
  version): `CES<code>01` for each code; `item`: the industries of What moved, which hold every job once; `rest`: the part above less its
  published parts; `derived`: total private less health care and social assistance. The list is the industries with a value for the
  report's month on the day of the report. What moved: `describe` and `marked` of `measures/contributions.py`, marker `marker_jobs`.
  Checks: every series complete to the same month; each industry's 1, 3 and 12-month net changes and 12-month percent change against BLS's own,
  24 months; the parts of each industry, and the items against total nonfarm, within half the last published decimal of each number added
  (`industry_rounding`), from the first month shown; no `rest` below zero; diffusion indexes between 0 and 100. Files:
  `industries.json`, `industries_history.json`, `industries_moved.json`. In the browser: `site/test/jobs.test.js`.
- **San Francisco Fed:** the Bank's long file gives the official change and the weather effect; its file of recent months gives the
  adjusted change. The two must agree over the last six months; older months of the recent file hold earlier estimates. The version shown is the
  Bank's model in which weather has the same effect in all regions.
- **Atlanta Fed Wage Growth Tracker:** the Bank's Excel file; `WGT` in `pipeline/fetch/external.py` names each column. Cells formatted as
  dates are read back as the numbers they hold (`excel_number`).
- **Indeed:** two CSV files of the wage tracker on GitHub, by country (United States kept) and by job category (United States only); shares × 100.
- **Census plant capacity:** quarterly Excel tables, one file a quarter, reasons for running below capacity from 2013. Earlier quarters
  stay from our last good data (`keeps_history`), and a run reads this year's files and last year's again.
- **Revisions** of the BLS levels go to `data/validation/revisions.csv` with the Inflation ones.
- **Files:** `data/processed/labor/`: `compare.json` (rows at their latest month), `history.json`, `measures.csv` (the download), `series.csv` (BLS levels),
  `external.json`, `release.json`.
- **By month colors** (Labor market and Real activity, `site/src/lib/tones.js`): where a value sits in its series' own history at the same rate, since 2000 or its first
  month. The top tenth and the next 15 percent are in two oranges, the bottom tenth and the next 15 percent in two blues, the middle half has no color, nor has a series with
  under 10 years of history. High and low mean neither good nor bad.
- **In the browser** (`site/test/labor.test.js`): numbers are read, not calculated, except the thresholds of the By month colors.

## Real activity

The readers' version, with every formula and the months lost to October 2025, is "Real activity" in
`site/content/methods.md`. Here: files, settings and checks.

- **Settings:** `config/activity.yaml`, one line per indicator: BEA `table`, `line` and `series`, or `from` for our calculations and
  outside files; `components` (Tables 1.1.1 to 1.1.3, lines 1 to 26) and `splits` for the GDP page.
- **Data:** BEA files in `data/raw/bea_activity/`, the CPI in `bls_activity/`, apart from the other monitors'. Asked from 1998, shown from
  2000. A quarter is dated to its last month. Outside files: `activity_external` in `config/sources.yaml`.
- **Measures** (`pipeline/measures/activity.py`): m/m, 3m ann., 6m ann. and y/y of a level; q/q ann. for quarters. Levels: chained dollars
  for the aggregates (Tables 1.17.6, 1.4.6, 7.1, 2.6) and quantity indexes for the components of GDP (1.1.3) and of consumer
  spending (2.8.3), because BEA's chained dollars of components start in 2007. Contributions: Table 1.1.2, as published; a split adds
  the contributions of its lines. Private domestic demand = lines 2 + 8; trade and inventories = 14 + 15.
- **Author's calculations:** real retail sales = Census sales, seasonally adjusted, ÷ CUSR0000SA0. Real personal income = Table 2.6 line 1 ÷ the PCE
  price index (Table 2.8.4): BEA has no such line. The same division of disposable income differs from BEA's own real line by at
  most 0.04% (March 2021).
- **Retail sales** come from the Advance Monthly Retail Trade zip file (`census_retail` in `pipeline/fetch/external.py`): category 44X72, type SM, adjusted. It
  equals the monthly survey's file in every month both have.
- **What moved in consumer spending** (`pipeline/measures/spending.py`): the categories of `config/categories.yaml` (`pce`, headline), each with its line of
  Tables 2.4.3U (quantity q), 2.4.4U (price p) and 2.4.5U (spending s). Contribution = wᵢ × m/m of qᵢ ÷ Σ w, wᵢ = sᵢ of the month before × ((pᵢ ÷ pᵢ before) ÷
  (P ÷ P before) + 1), P the price of total PCE: BEA's formula for a chained index (NIPA Handbook, chapter 4). It is exact for BEA's finest lines; ours are groups of them, so
  the sum misses by the gap the page states. Lines BEA subtracts enter with a minus sign. Prices and spending are asked from 2020; the page has the last 24
  months. Checks (`spending` in `config/sources.yaml`): the sum and the groups against the m/m of BEA's index, every month from February 2020; that m/m
  against Table 2.8.1 and the contributions BEA publishes too against Table 2.8.2, last 24 months. Largest gaps, December 2026: sum 0.029 (May 2020), 0.004 over the last 24
  months. Files: `spending_moved.json`, `spending_history.json`.
- **Breadth of production:** the Board's file `diff_sa.txt` (G.17, Table 6), in one file and one source apart from industrial production, so that a problem
  with it leaves the rest alone. As published, never recalculated. File: `production_breadth.json`.
- **Housing and industry** (parsers in `pipeline/fetch/external.py`): the Bureau's zip files RESCONST, RESSALES, M3 and M3ADV (`_census`: adjusted, United States);
  the Board's `ip_sa.txt` and `utl_sa.txt` (manufacturing is B00004, the headline series, not the NAICS one); FHFA's monthly file, column "USA (SA)"; the San
  Francisco Fed's workbook, sheet `quarterly`, reading the date, `dtfp` and `dtfp_util` only. `plant_capacity` reads the files `census_qpc` downloads (`reuse`).
- **Advance report:** while M3ADV has a month that M3 lacks, that month and the one before come from M3ADV, because the change it publishes uses its own revision
  of the month before; the new month is `preliminary` in `external.json` and `advance` in `compare.json`.
- **Real orders and shipments:** current dollars ÷ the producer price in `price` (`bls.prices` in `config/activity.yaml`): PCUOMFG--OMFG-- (not
  seasonally adjusted; BLS has no adjusted one) for all factories, WPSFD41312 for nondefense capital goods. Other orders and shipments stay in
  current dollars: BLS publishes no producer price that matches them.
- **Data centers and trade sales:** Tables 5.4.6U (line 5) and 2BU (line 1), with releases of their own (`gdp_detail`, `trade_sales`), so that a later detail
  table does not stop GDP or consumer spending.
- **Nowcasts:** GDPNow from the Bank's workbook, three sheets, reading the date, the quarter and the estimate only: the workbook holds third
  parties' numbers, which are never read, stored or shown. New York Fed from its two files; its column of quarters before 2016 holds estimates rebuilt
  afterwards, and is left out. "Last estimate" is the last one dated before the day of BEA's first (`bea_first`, BEA's file of every estimate).
  `known_gaps` lists the quarters the New York Fed did not publish.
- **GDPNow is not offered as a file:** its licence has `download: false`. Its values are in `display_only.json` alone, embedded in the pages that draw
  them, and absent from every CSV and data file, with a note beside the download.
- **Checks** (`pipeline/validate/activity.py`; tolerances in `config/sources.yaml`, `checks.activity`): licenses; every line has the code
  the settings name, ends with its release and lacks no month; q/q ann. of real GDP and its components against Table 1.1.1, last 24 quarters; both splits
  against published growth, every quarter, within the rounding of BEA's decimals; the outside series and BEA's first estimates lack no month;
  labor productivity against BLS's own q/q ann. and y/y (series ending 092 and 091), last 24 quarters; industrial production against Table 1 of the Board's
  release, which holds the last six months and y/y: the Board publishes no longer history of changes in this form. FHFA publishes its monthly changes in PDF
  reports only, so they were compared by hand on 23 December 2026 (six months and y/y, equal).
- **Files:** `data/processed/activity/`: `compare.json`, `history.json`, `measures.csv`, `series.csv` (levels), `gdp.json` and `gdp.csv`,
  `nowcasts.json` and `nowcasts.csv` (without GDPNow), `display_only.json`, `external.json`, `release.json`. In the browser: `site/test/activity.test.js`.

## Words on the page

Rates show one decimal, except m/m, which shows two (monthly changes are small). Every number is
rounded once: the pipeline exports eight decimals (effectively full precision; CSV files too),
and the page takes each value to eight decimals, which removes floating-point noise, then rounds
half up to the decimals it shows (`site/src/lib/format.js`), so 4.4453 shows as 4.4 and an exact
4.45 as 4.5. `tests/test_rounding.py` checks every exported number against the full-precision
calculation. The revision log compares values at the precision they were first stored with. A value that
rounds to zero shows no sign: "0.00", never "−0.00" or "+0.00". Months an agency never
published (for example the October 2025 CPI) are labeled on the charts, from
`known_gaps` in `config/sources.yaml`.

Texts, titles and notes follow `docs/DESIGN.md`, Numbers and words. Generated text states facts only: names, months and numbers. A test rejects verdict words.
Interpretation is written by hand in `notes/` and shown as "My read" only when its date is the
date of the latest release in the data, from `config/release_calendar.yaml`.

## Missing months

A change needs both of its months. If one is not available, the change is shown as a gap.
Only gaps listed in `config/sources.yaml` are accepted; any other missing month fails the run.

CPI data for October 2025 are not available because of the federal government shutdown, so no CPI rate can start or end there: for example the
one-month changes for October and November 2025, the three-month rate for January 2026 and the
twelve-month changes for October 2025 and October 2026. The two import price indexes have the same gap (`known_gaps` in `config/sources.yaml`). Our median and
trimmed-mean CPI follow a different rule, below.

## CPI weights

BLS relative importance. The API prints on month t's row the weight for month t-1, which is
the one that applies to the change from t-1 to t. September 2025's weight, whose row would be
October 2025, is August's weight updated by the item's price change relative to all items.

## Median and trimmed-mean inflation (our own series)

These are US Economic Monitor calculations, not Federal Reserve series.

Each month, components are sorted by one-month price change. The **median** is the change of
the component at which cumulative weight reaches 50%. A **trimmed mean** cuts a fixed share of
weight from each tail and averages the rest; a component on a cut point keeps the part of its
weight inside. Rates over 3, 6 and 12 months compound the monthly changes.

### CPI

Follows the Cleveland Fed: 45 components, 8% of weight cut from each tail. Seasonally adjusted
indexes where BLS publishes them. Starts in 2012, when the BLS API begins to carry weights.

- **Owners' equivalent rent is four regional items** (Northeast, Midwest, South, West), as in
  the Cleveland Fed's 2007 revision. How their weights are found is described below.
- **Difference:** the Cleveland Fed seasonally adjusts the regional rent indexes itself (X-12).
  We use them unadjusted, because that adjustment is a statistical model.
- **Late 2025** follows its own rule, below.

#### Regional rent weights

The BLS API publishes the four regional rent indexes but not their weights. The weights can be
solved for, because within a calendar year the national index is a fixed-weight average of the
regional ones, all measured relative to the previous December:

    national(t) / national(Dec) = sum over regions of share(r) x index(r, t) / index(r, Dec)

The shares add up to one, so there are three unknowns and up to twelve monthly equations. Least
squares is used only because the published indexes are rounded to three decimals; it estimates
no behaviour. The solution must reproduce the national index: the largest error since 2007 is
about 0.000003, or 0.0003%, which is the size of index rounding. The run fails above 0.00001
(`split_error`). Between Decembers, each share moves with its region's relative price. A year
needs four published months to be solved, so from January to March the previous year's shares
are carried forward; the first months of a year can therefore be revised slightly in April.

On 2026-12-20, splitting rent halved our median CPI's average monthly gap to the Cleveland Fed
(0.035 to 0.018 percentage points) and widened the trimmed mean's (0.006 to 0.011).

#### October to December 2025

BLS never published October 2025, nor motor vehicle insurance for November 2025.

| Month | Change used for each component | Motor vehicle insurance |
| --- | --- | --- |
| October 2025 | Average monthly pace from September to November | Left out |
| November 2025 | The same average pace | Left out |
| December 2025 | November to December, as usual | Left out: no November index |

The two-month average is the Cleveland Fed's published rule. When insurance is left out, the
other components keep their relative weights. All three rows carry a note in
`data/processed/underlying.csv`. Both gaps are listed in `config/sources.yaml`; an item missing
in any other month lowers coverage and fails the run.

### PCE

Follows the Dallas Fed: 24% of weight cut from the lower tail and 31% from the upper, and its
published list of 178 components, less one because BEA has merged two tenant-occupied housing
lines. A component's weight is the average of two spending shares, both at last month's
prices: one with last month's quantities, one with this month's. Quantity is nominal spending
divided by price. The median uses the same components and weights; the Cleveland Fed's median
PCE uses a longer list. The components cover all of PCE, food and energy included (all items,
not core).

### Comparison with the Cleveland Fed

An internal check. The Cleveland Fed data are not committed, archived or displayed; only the
size of the gaps is kept. Gaps in percentage points on 2026-12-20, over every common month:

| Series | Change | Months | Average (signed) | Average (absolute) | Largest | Limit |
| --- | --- | --- | --- | --- | --- | --- |
| Median CPI | 1-month | 177 | -0.002 | 0.018 | 0.104 | 0.11 |
| Median CPI | 12-month | 166 | -0.020 | 0.062 | 0.322 | 0.33 |
| Trimmed-mean CPI | 1-month | 177 | -0.001 | 0.011 | 0.036 | 0.04 |
| Trimmed-mean CPI | 12-month | 166 | -0.016 | 0.022 | 0.103 | 0.11 |
| Median PCE | 1-month | 237 | -0.000 | 0.007 | 0.119 | 0.125 |
| Median PCE | 12-month | 226 | -0.007 | 0.037 | 0.310 | 0.32 |

One-month gaps are not annualized. A gap above its limit (`checks.comparison` in
`config/sources.yaml`) stops the run. If the Cleveland Fed site cannot be reached, the check is
reported as skipped and the run continues. Trimmed-mean PCE has no comparison series.

Each limit sits just above the largest gap seen when it was set, so passing says only that the gaps are no larger than
before. The limits catch a break in the calculation, such as a changed file or a lost component. They do not prove that our
series are accurate.

## Missing and absurd values in BEA's tables

`pipeline/validate/bea_tables.py` stops a monitor when a month or quarter is missing inside a series of BEA's tables, or when one of the
last 24 changes of a price or quantity index is over 10 times the widest one before (`checks.bea_tables`): BEA publishes no
change beside its detailed prices, so no other check would see it. An error smaller than that would not be caught.

## Revision log

`data/validation/revisions.csv` has two kinds of row. `revision`: a value in `data/processed/`
changed between two exports. `earlier_print`: a CPI change BLS once published differs from
today's figure, read from the reference months BLS attaches to its data; it is not always the
first print, and not every month has one.

## References

- Bryan, M. F. and S. G. Cecchetti (1994), "Measuring Core Inflation", in N. G. Mankiw (ed.),
  *Monetary Policy*, University of Chicago Press.
- Federal Reserve Bank of Cleveland (2007), "Methodological Adjustments to the Median and 16
  Percent Trimmed-Mean CPI Estimators".
- Federal Reserve Bank of Cleveland, "Median Consumer Price Index",
  https://doi.org/10.26509/frbc-mediancpi; "16 Percent Trimmed-Mean Consumer Price Index",
  https://doi.org/10.26509/frbc-trimmedmeancpi; "Median PCE Inflation",
  https://doi.org/10.26509/frbc-mpce
- Federal Reserve Bank of Cleveland (2025), "Methodological Approach to Interpolating Missing
  October 2025 CPI Data".
- Dolmas, J. (2005), "Trimmed Mean PCE Inflation", Federal Reserve Bank of Dallas Working
  Paper 0506.
- Dolmas, J. (2009), "The 2009 revision to the trimmed mean PCE inflation series", Federal
  Reserve Bank of Dallas.
