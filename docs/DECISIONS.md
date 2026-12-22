# Decisions

One short entry per choice: what, why, what it replaced. Newest first. Add an entry whenever a
choice changes; a reason that was never written down is marked "reason not recorded". Sources:
the git history (short commit ids) and the other files in `docs/`.

## Pages and controls

**Dates above every chart, with From and To** · 22 Dec 2026
One control everywhere: 1 year, 5 years, Since 2019, All, From, To; five years at first. Why: the
same control in the same place on every page. Replaced a two-handle slider under the charts, the
Chart builder's own row under its chart, and "2 years" and "Since 2016" in the side panels. Links
with the old periods open the same months.

**Chart builder opens on headline PCE alone** · 22 Dec 2026
y/y, five years, with the 2% line. Why: it is the measure the Fed's 2% target refers to. Replaced
core and headline PCE, which stays the first ready-made chart. An older link that left its series
out still opens those two.

**Chart builder: up to eight lines, never two vertical axes** · 22 Dec 2026 (`b5b199b`)
Series in different units go in separate charts, one above the other, with the same dates. Eight
lines differ by dash, weight and marks because hue alone does not separate them (DESIGN.md).
Why eight, and why no second axis: reason not recorded. Replaced Inflation rates, with its fixed
choice of four indexes, and the earlier rule against custom chart builders (`96cfeb2`).

**Pages grouped by question** · 22 Dec 2026 (`660ffe0`)
How high is inflation, what is behind it, what could come next, reference. A page is listed only
once it exists. Reason not recorded. Replaced groups by topic, and before them top tabs.

**Underlying inflation merged into All measures** · 22 Dec 2026 (`afaea52`)
Every measure is in one table; old addresses redirect. Reason not recorded. Replaced a page with
our medians, trimmed means and simple splits, and Alternative measures.

**Two levels of groups on All measures** · 22 Dec 2026 (`1174cdf`)
Main groups (PCE, CPI, PPI, import prices, GDP prices, expectations) and subheadings, which open
and close; Fed series sit under their subject. Reason not recorded. Replaced one level of sections,
with the Fed series in a section of their own.

**"Latest reading" boxes removed** · 22 Dec 2026 (`a23ec96`, `1174cdf`)
Why: they repeated numbers already on the page; a number only they gave moved to the chart's
subtitle. Replaced a tinted box of sentences under each chart.

**PCE as the default index** · 21 to 22 Dec 2026 (`e80eaf1`, `f20433a`)
Pages with a PCE / CPI switch open on PCE. Reason not recorded. Replaced CPI first.

## Reference values and colors

**Three color steps in By month: above 2, 3 and 5%** · 22 Dec 2026 (`71077cf`)
Three oranges; for m/m, the monthly paces that compound to each (`shade_percent` in
`config/page.yaml`). Why: so that faster rates stand out (METHODS.md). Why 3 and 5: reason not
recorded. Replaced one orange above 2%. Blue for falling prices stayed.

**The 2% line instead of a "normal" average** · 22 Dec 2026 (`b081a38`, `a23ec96`)
Why: so that no past period reads as a norm, and because one reference is simpler to read and does
not suggest that each category has its own target (METHODS.md). Replaced each row's
2016–2019 "normal" and the 2015–2019 average. All measures keeps the 2016–2019 average as an
optional column, off at first (`90fb949`); why it was kept: reason not recorded.

## Data and methods

**CPI breakdown: our contributions, checked against BLS, some values hidden** · 22 Dec 2026 (`9ca437a`, `6aa65c0`)
Each month's change counts with that month's own weight. Why: that is how a fixed-weight index
moves, so the parts add up to the total. A contribution more than 0.0015 point from the effect BLS
publishes is a dash with its reason; in December 2026 that hid 36 y/y values, all in past months.
Why hide them: a number that fails its check is not shown. No contribution is given across
October 2025, for which BLS published no all-items index. Replaced nothing: the page had PCE only.

**Our median and trimmed mean beside the Fed's** · 20 and 22 Dec 2026 (`0046b33`, `3e5a263`)
We compute our own, following the Cleveland and Dallas Feds' published methods. Why: they were the
public substitute for Fed series in the plan (PLAN.md). After the rule on Fed data changed
(`45d37a0`), the Dallas Fed's trimmed mean PCE was added beside ours. The Cleveland Fed's series
are used only to check ours and are never displayed; reason not recorded.

**Fed series never transformed** · 22 Dec 2026 (`45d37a0`, `3e5a263`)
They are shown as published, credited, and never enter our calculations. Reason not recorded.
Replaced a rule that kept all Fed series off the page.

**Sources not shown** · 20 to 22 Dec 2026
- FRED: its terms forbid storing its data, and the pipeline archives every download.
- ISM, University of Michigan, Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi,
  Bloomberg: licensed; they need written permission.
- Cleveland Fed expectations, Michigan expectations, Zillow rents: requests drafted, not sent
  (`docs/permission-requests.md`).
- Philadelphia Fed forecasts and the St. Louis Fed's Price Pressures Measure: the terms give no
  clear right to reproduce them. The second is distributed through FRED.
- EIA oil prices: EIA credits them to Thomson Reuters, so the right to show them is unconfirmed.
- 1-year breakeven: the Treasury's real curve starts at 5 years.

## Working

**Working outside iCloud** · 22 Dec 2026
The project moved to a folder that iCloud does not sync; the old copy is left untouched. Reason
for the move not recorded. What is recorded: iCloud syncing made duplicate files ("name 2.py"),
which git and the tests had to skip (`591aebc`, `afaea52`).
