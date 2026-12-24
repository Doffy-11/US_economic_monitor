# Decisions

One short entry per choice: what, why, what it replaced. Newest first. Add an entry whenever a
choice changes; a reason that was never written down is marked "reason not recorded". Sources:
the git history (short commit ids) and the other files in `docs/`.

## Pages and controls

**The footer names the author** · 24 Dec 2026
With a link, the year and "a free, noncommercial site", from `config/page.yaml`. Why: asked for by the owner. Replaced the disclaimer alone.

**Source dates above the footer** · 24 Dec 2026
A box with the latest data, release and next date of each source of the page. Why: asked for by the owner. Replaced "Data retrieved ..." in the menus and the footer.

**A Release calendar page** · 24 Dec 2026
The 18 releases the site uses and the FOMC meetings, nothing else. FOMC dates never start an update. Why: asked for by the owner. New.

**What comes next is worked out in the browser** · 24 Dec 2026
In Eastern time; a release stays through its own day. Why: asked for by the owner, so that the lists move without a new build. Replaced the next month missing from
the data, fixed when the site was built.

**The Overviews no longer say what is tracked** · 24 Dec 2026
The home page does. Next releases takes the full width. Why: asked for by the owner. Replaced two lists side by side.

**One wording for CSV links and Source lines, a shorter footer** · 24 Dec 2026
See `docs/DESIGN.md`. Why: asked for by the owner, for consistency.

**The top bar stays in view** · 24 Dec 2026
On every page, phones included; everything else that sticks stops below it. Why: asked for by the owner, as the pages are long. Replaced a bar that scrolled away.

**An open side panel uses the free space on the right** · 24 Dec 2026
The table keeps its descriptions readable. Why: asked for by the owner; at 1,440 px the names had a column of 93 px. Replaced a table and panel inside the page's 1,100 px.

**A description on hover, only where it is not on screen** · 24 Dec 2026
Why: asked for by the owner. New.

**Missing values in full sentences, the reason in the panel** · 24 Dec 2026
Why: asked for by the owner. Replaced lists of measures and months under the tables.

**Text reads like a Federal Reserve publication** · 24 Dec 2026
Full sentences about the economy and the data, standard terms, short chart titles, and the author's own introductions (`docs/DESIGN.md`, Numbers and words). Why: asked for
by the owner. Replaced texts about the page, and intros of at most about 35 words.

**One "Note:" under a chart, then "Source:"** · 24 Dec 2026
Checks, such as the difference between the sum of the components and the total, are in Method. Why: asked for by the owner. Replaced "How to read this" and separate notes
under the charts.

**Text has no width limit** · 24 Dec 2026
It runs as wide as the box or table beside it. Why: asked for by the owner. Replaced a limit of 70 characters.

**Three small charts on the home page** · 24 Dec 2026
Core PCE, the unemployment rate and real GDP, without settings; each opens its monitor. Why: asked for by the owner.

**The page's title is the main heading in the code** · 24 Dec 2026
`h1`, with the headings below it in order. Nothing changes on screen. Why: asked for by the owner. Replaced titles marked `h2`.

**The three Overviews have one order and do not repeat the menu** · 23 Dec 2026
Intro, latest rates or figures, main chart, what moved, what is tracked beside the next six releases. Inflation's is called "Inflation overview". Why: asked for by
the owner. Replaced lists of pages and tools on the Overviews, and Inflation's own order.

**What moved in prices this month** · 23 Dec 2026
The page's name; the menu keeps "What moved this month". Why: asked for by the owner, to match the pages on jobs and consumer spending.

**Headings of groups on Compare pages wrap** · 23 Dec 2026
Why: asked for by the owner; long ones were cut. Replaced headings on one line from 1024 px.

**A diffusion index is drawn around 50** · 23 Dec 2026
Its axis follows the data, and "50" is named in the right margin. Why: asked for by the owner. Replaced the scale of a level, which starts at zero when the values fall low
enough, and a label on the plot that the line crossed.

**Page intros have at most about 35 words** · 23 Dec 2026
Warnings stay, in the intro or in "How to read this". Why: asked for by the owner.

**BEA downloads pause when a minute's worth nears BEA's limit** · 23 Dec 2026
100 MB a minute for a key; the consumer spending tables took the evening update past it. A run takes up to two minutes more. Why: BEA refuses the key for a minute
beyond it, and Real activity kept its old data. Replaced downloads without a pause.

**Menus by topic, on the three monitors** · 23 Dec 2026
Data holds the topics, Breakdown the pages that look across all categories or industries, Tools what readers play with (`docs/DESIGN.md`). Why: asked for by the
owner: each menu reads the way an economist thinks. Replaced By category, By industry and Contributions over time as pages of their own, and the Real activity menu
without headings.

**PCE, CPI and Jobs have a page each, with a switch, as GDP has** · 23 Dec 2026
They open on Contributions over time. Why: asked for by the owner. Replaced one page for both price indexes with a PCE or CPI switch; a small link goes to the same
view of the other index.

**Contributions over time opens on headline inflation, in four parts** · 23 Dec 2026
Food and energy, core goods, housing, other core services. Contributions only: food and energy together have no price index of their own, so no rate is shown. Why:
asked for by the owner. Replaced core inflation in three parts, which stays as a choice; links to the old page still open on it.

**At 3m ann., the parts of headline PCE are scaled from their change over the window** · 23 Dec 2026
Energy can move so fast that its own yearly rate is far from its part of the whole. The largest gap is 0.31 point (December 2008). By category keeps its arithmetic, so
at 3m ann. the two can differ. Why: with each part at its own yearly rate, the four do not add up closely enough when energy prices move fast.

**Breadth of hiring has its page again** · 23 Dec 2026
The BLS diffusion index only; our own share of jobs in growing industries stays out. Why: asked for by the owner. Replaced a view of Contributions over time.

**What moved in consumer spending: every category's contribution to real spending** · 23 Dec 2026
The categories are those of What moved, headline PCE, so that one month can be read on both pages. Each row gives its own m/m in real spending and in prices, without
comment. The page has the last 24 months, as in Inflation. Why: asked for by the owner. The contributions are ours because BEA publishes them for fewer, broader categories.

**Breadth of production: the Board's three diffusion indexes, as published** · 23 Dec 2026
Read from the Board's own data file, not from the table on its page. Why: asked for by the owner.

**Make your own measure is a page** · 23 Dec 2026
Why: asked for by the owner. Replaced a closed section under Compare inflation measures; links saved with a choice open the page.

**Percent changes of different things share a chart in Build a chart** · 23 Dec 2026
Jobs and GDP, or goods spending and goods prices, on one axis: percent a year. Its title names the series, or says "Percent changes" beyond three, and it has no 2%
line. Levels, counts, ratios and m/m stay apart. Why: asked for by the owner: one chart per unit, with topics mixed. Replaced charts of their own for changes after
inflation and changes not adjusted for it.

**Build a chart lists series by monitor, then by topic, with a menu to browse** · 23 Dec 2026
PCE price names say "prices" and real spending says "Real", in the list, at the line ends and in the CSV. Ready-made charts are grouped by monitor, with a group
"Across topics". Why: asked for by the owner. Replaced one list without monitors, and line ends such as "Goods" for real spending.

**No chart of the first and latest estimates of jobs** · 23 Dec 2026
Why: BLS refuses automated downloads of its vintage data files (www.bls.gov/web/empsit/, HTTP 403). It is not worked around.

**Business investment opens without data centers** · 23 Dec 2026
Their checkbox stays. Why: asked for by the owner; the other four lines could not be read.

**A period shared by all lines is given once** · 23 Dec 2026
Each line has its own only where they differ. Why: asked for by the owner.

**The home page shows the next six releases** · 23 Dec 2026
A button opens the rest. Why: asked for by the owner; there are sixteen.

**One credit line on every page** · 23 Dec 2026
It names the main publishers, has the wording FHFA asks for, and links to Methods for the full list. Why: asked for by the owner. Replaced a line that named only BLS,
BEA and the plant capacity survey.

**Each group's heading on Compare real activity measures says what its numbers are** · 23 Dec 2026
After inflation, in current dollars, a count, an index or a rate (`basis` in `config/activity.yaml`). Why: asked for by the owner; prices, orders in dollars and
numbers of homes joined the table. Replaced "All changes are after inflation" above it.

**Durable goods: the newest month comes from the advance report** · 23 Dec 2026
With the month before as that report revised it, so that the change over the month is the one it publishes. Marked "advance" until the full report. Why: asked for
by the owner; it is out a week or more earlier.

**Orders and shipments after inflation, only where a producer price matches** · 23 Dec 2026
All factories (PPI, total manufacturing industries) and nondefense capital goods (PPI, private capital equipment, the closest match). Durable goods stay in
current dollars: BLS publishes no producer price for them. Why: asked for by the owner.

**The 30-year mortgage rate is left out** · 23 Dec 2026
Why: Freddie Mac's content policy allows automatically updated data under "terms and conditions for syndication" that its site does not give, and its terms of use
forbid publishing data without a written agreement. Unclear terms leave a series out. Dropped for good, by the owner.

**Business investment opens on y/y** · 23 Dec 2026
Why: q/q ann. of data centers is so large that the other lines lie flat; its line can also be switched off.

**A stock of homes and yearly rates never share a chart** · 23 Dec 2026
Homes under construction have a view, and a unit in Build a chart, of their own. Why: asked for by the owner.

**Each topic gets the pages it needs** · 23 Dec 2026
The look, the controls and the components are shared; the menus do not have to match. Real activity has one list of pages without groups, and its GDP
page holds contributions over time, every component and the latest quarter. Why: asked for by the owner. Replaced "the same groups for each", and step 7 of the
plan (By GDP component, Contributions over time, What moved this quarter, Breadth of growth).

**Breadth of hiring is a view of Contributions over time** · 23 Dec 2026
The third choice of its switch, with the BLS diffusion index. The old address opens it with its settings. Why: asked for by the owner. Replaced a page of its
own and our share of jobs in growing industries, which is dropped.

**Jobs by industry, One month, has no bars** · 23 Dec 2026
Jobs, three changes and y/y; share and contribution are in the panel and the file. Why: asked for by the owner; beside the open panel the table scrolled sideways
and hid the bars. Change keeps its bar, which is what that view is about.

**By month and By quarter are two views** · 23 Dec 2026
On Compare real activity measures. Why: in one table, two thirds of the cells of a quarterly measure would be empty.

**Quarterly charts of Real activity name quarters** · 23 Dec 2026
In the date menus, the table and the file. Why: "Sep 2026" for a quarter reads as a month. The Labor market keeps its months for now.

**The first chart of the Overview opens on q/q ann. for real GDP** · 23 Dec 2026
y/y is one click away and carries the FOMC line; spending and sales open on y/y. Why: it is the figure of the table above it, and the one BEA leads with.

**The labor breakdown has four pages, on the parts Inflation uses** · 23 Dec 2026
By industry, Contributions over time, What moved this month, Breadth of hiring (a view since step 5). The table and the What moved chart read their columns, words and
units from a settings file per monitor (`lib/breakdown-jobs.js`, `lib/moved-settings.js`). Why: asked for by the owner; one part, two
monitors. Replaced parts written for prices alone.

**The industry list is what BLS publishes with the jobs report** · 23 Dec 2026
173 industries of Table B-1 and three calculated "Other". Finer industries, which come a month later, are left out: a row without the
latest month cannot be compared. They stay out of the Compare table and its count, and can be searched in Build a chart. Why: asked for by the owner.

**A "not published" label names its series** · 23 Dec 2026
When the gap concerns only some lines of the chart. Why: asked for by the owner; it read as if every line had the gap.

**Short headings in the labor Compare table** · 23 Dec 2026
"1m change", "3m avg", "12m avg" on one line, the unit in the group's title, one sentence on the averages, the full meaning on pointing and
for screen readers. Why: asked for by the owner. Replaced headings on three lines.

**In the labor Compare table, each group has its own column headings** · 23 Dec 2026
With the unit in the group's heading; the headings of the group in view stay at the top. Sorting works inside a group, and there is
no sort across units. By month offers "Jobs added, rates, y/y", "Change in 1 month or quarter" and "Change in 12 months", and each heading says which figure and unit its rows show.
Industries are indented under their parent. Downloads and Build a chart use the same names. Why: asked for by the owner; "1 month" meant
three things. Replaced one general heading row, units on each row and sorting by unit. Inflation keeps its headings: its rows share one meaning.

**Wages and labor costs is one chart with eight choices** · 23 Dec 2026
A second setting shows only where it is needed; at most five lines, chosen by the reader when a cut has more. Why: asked for by the owner.

**The home page has one short table** · 23 Dec 2026
Nine figures in sections by monitor, same columns. Why: asked for by the owner. Replaced the two tables of the overviews.

**The numbers of the vertical axis sit in the left margin** · 23 Dec 2026
On every line chart. Why: asked for by the owner; they touched the lines. Replaced numbers inside the plot.

**On phones, long line names become letters with a list above the chart** · 23 Dec 2026
On the shared monthly chart, as in Build a chart. Why: names at the line ends left the plot too narrow.

**The site opens on a home page** · 23 Dec 2026
Latest main figures of Inflation and of the Labor market in two tables, next releases, what is tracked and the tools.
Old links to the one-page site still go to their section. Why: asked for by the owner. Replaced a redirect to the
Inflation overview.

**The labor pages have one chart each, with a switch** · 23 Dec 2026
Unemployment and participation has seven choices, Openings, hiring and quits five. The flows show, for one starting
state, the two moves out of it, and "No change" shows the three shares that stay. Why: asked for by the owner, and a share of
96 percent beside one of 1 percent hides the small one.

**One Compare table, rows in their own units** · 23 Dec 2026
Columns are the level and the 1-, 3- and 12-month changes; By month opens on each row's main figure (the monthly change of
jobs, the level of a percentage). Sorting puts jobs first, then percentages, then the rest. Why: thousands and
percentages cannot be ranked together.

**Labor charts have no 2% line, and levels far from zero have their own scale** · 23 Dec 2026
Only the unemployment rate has a reference, the FOMC longer-run median. A level whose values stay in the upper half
of their range from zero, such as participation, is drawn around its values. Why: 2% is for inflation only; from
zero, a participation rate is a flat line.

**One site, US Economic Monitor, with three monitors** · 23 Dec 2026
Inflation, Labor market and Real activity share one site, one design and one repository. A top bar holds
the monitors with live pages, Build a chart and Methods; the left menu holds the pages of the active
monitor. Inflation pages moved under `/inflation/`, and every earlier address redirects with its
settings. The repository is US_economic_monitor. Why: asked for by the owner. Replaced US Inflation Monitor,
its single menu, and the plan steps "CPI and PCE compared" and "Inflation nowcast", which are not in the new
order.

**By month colors of the new monitors follow each series' own history** · 23 Dec 2026
Top and bottom tenth, and the next 15 percent on each side, since 2000; no color under 10 years of history.
Orange is high and blue is low, neither good nor bad. Inflation keeps its steps at 2%, 3% and 5%. Why: 2% is a
reference for inflation only.

**On phones the Overview opens with Latest rates; a sorted or searched row names its index** · 23 Dec 2026
The latest rates come before What we track and Tools, and the table fits 360 px with every column. On
Compare inflation measures, rows sorted or searched show PCE, CPI, PPI and so on beside their name, and
no description refers to the row above it. Why: asked for by the owner; two rows are named "Energy".

**One page, Contributions over time, with a first setting "Split by"** · 23 Dec 2026
Goods, housing and services; supply and demand; cyclical and acyclical. It opens on core PCE, y/y, and
a change of split keeps the dates, so the same number is seen split three ways. The San Francisco Fed's
own cyclical and acyclical contributions are added, from the file already used, and BEA's published rate
is drawn as a line on every split. Why: asked for by the owner; the two pages were nearly identical.
Replaced Inflation by goods, housing and services and Inflation by supply and demand, whose addresses
open the same view here. The Bank's variants (health care, m/m) are left out.

**No Release notes page** · 23 Dec 2026
The page, its menu entry, the note on the Overview and the steps to write one are gone; its address
opens the Overview. "My read" and Next releases stay. Why: asked for by the owner; further reason not
recorded. No note had been published.

**The menu says Data, Breakdown and Tools, and the Overview opens with what is tracked** · 23 Dec 2026
Two short lists on the Overview: what the site tracks, with the number of measures in each group, and
its tools. Why: asked for by the owner, so that a reader sees at once what the site covers and can do.
Replaced the headings Inflation rates, Inflation decomposition, Movers and breadth, and Outlook; the
Overview's list of pages now holds only those the two lists do not name. Addresses are unchanged.

**A short playbook instead of a list of standards** · 22 Dec 2026
[PLAYBOOK.md](PLAYBOOK.md) records what worked, what did not and what to reuse. Number formats moved
to [DESIGN.md](DESIGN.md). Why: asked for by the owner, who wanted a short record for the next pages,
not a checklist or a long testing process. Replaced a list of standards with a check for each, and
the release steps that ran every browser test. Those tests now run before launch or on request.

**Inflation expectations is one chart with a switch, "Who"** · 22 Dec 2026
Overview first (the latest value of each source as a dot, by how far ahead it looks), then households,
businesses, forecasters and the Fed, models and bond markets. Why: about seventy series from a dozen
sources do not fit in charts one above the other. Replaced three charts (households, firms, markets).
An address that holds only dates still opens households. The Overview has no dates control: it shows
latest values only. The 2% line is left out where it does not apply: single items, firms' own prices,
indexes, and the Fed's projections, whose longer-run line is already there.

**Firms' unit costs share a chart with chief executives' expected CPI** · 22 Dec 2026
Why: asked for by the owner, as "Expected inflation and costs"; both are percent a year, and the note
says costs are not inflation. In Build a chart they stay apart.

**The Philadelphia Fed survey is shown without a download** · 22 Dec 2026
The owner's decision: its terms allow informational, educational and research use, and this site is
free, educational and noncommercial. Its values are in
`data/processed/display_only.json`, because the site is built from the public repository.

**University of Michigan and Richmond Fed surveys are used** · 22 Dec 2026
Why: the owner has written permission from both, with no conditions stated. Replaced "not used".
CBO is left out (its site refuses automated requests, so its terms could not be read), and so is the
CFO Survey (three owners, none asked yet).

**Richmond price changes are described as over 12 months** · 22 Dec 2026
Why: the Bank's releases say so; its data dictionary's general text says six months, annualized.

**A sort by a rate ranks inflation rates only** · 22 Dec 2026
The Federal Reserve Banks' own inflation measures are ranked; shares, indexes, contributions in
percentage points and expectations are not, and the line under the table counts each. Why: asked for
by the owner; "Fastest y/y" began with a share of spending. Replaced leaving out indexes only.

**Month is always the last column of Rates, and columns keep one width** · 22 Dec 2026
A row with no value shows a dash and, when its data end earlier, its latest month. "To date" and
"preliminary" go with the value at any month, in every view, chart and file. On phones the table now
fits its box, so Month is in view. Why: asked for by the owner. Replaced a column that showed only
with "Latest for each", and widths that followed the contents.

**Download this view holds the rows on show** · 22 Dec 2026
A closed group is not in the file; "All data (CSV)" has every measure. Why: the owner asked that the
file match the table. Replaced a file of every measure, whatever was open.

**Retrieval dates in US Eastern time** · 22 Dec 2026
Why: asked for by the owner; a download made in the evening showed the next day's date. The raw
folders keep their UTC names, as raw files are never moved. Replaced the folder's date.

**An index is left out when sorting by a rate** · 22 Dec 2026 (since replaced by the entry above)
Why: an index of 58 is not a price change of 58%. The count under the table says how many are left out.
Replaced sorting that covered every measure; the San Francisco Fed's shock index is left out too.

**No data dates under the site name** · 22 Dec 2026
Why: asked for by the owner; each page states its own months. Replaced "Data to Nov 2026 (CPI), Oct 2026 (PCE)".

**Compare inflation measures opens on its key figures** · 22 Dec 2026
Every main group is closed at first, with one or two key rows always in view under its heading, and the
history panel is closed. Why: the page is for comparing indexes, so key figures show first and detail
is one click away. Replaced PCE and CPI open at first, with the panel of PCE beside them. An address
says what is open (`alt-open`); one written before this change opens the view it had. Import prices
have only their two key rows, so their heading has no arrow. Sorting now covers every measure, not
only open headings (with all closed, it would have sorted eleven rows), and the page has a search.

**The line above Change gives the two rates only** · 22 Dec 2026
Why: the change is in the table's first row; worked out before rounding, it could look one digit off
beside two rounded rates. Replaced a sentence that ended with the change.

**A tighter menu** · 22 Dec 2026
Less space between groups, same text size. Why: at 1440 x 900 the menu had its own scroll bar.

**Change is a view of Inflation by category, not a page** · 22 Dec 2026
Show has three choices: Bars, By month and Change, which compares two dates. Why: it has the same rows
as the other two, so a page would repeat the table, and the menu stays clear. The panel opens below
the table in Change, which needs the whole width, as in By month. A row the reader chose stays chosen when the
view changes. Replaced: the change from last month was the only comparison, a bar setting that stays.

**The edge of a table that scrolls sideways is gray** · 22 Dec 2026
Why: a thick blue line looked like the bar of the chosen row. Replaced the blue edge.

**Menu grouped by short topics** · 22 Dec 2026
Inflation rates, Inflation decomposition, Movers and breadth, Outlook, Reference; page addresses stay
the same. The three "By …" pages carry their full name outside the menu ("Inflation by category").
Why: headings are short topics that scan faster than questions; the three ways of splitting
inflation sit together; a chart tool is not an answer to a question. Replaced "Pages grouped by
question", and these page names: All measures (now Compare inflation measures), Chart builder (Build
a chart), Breakdown (By category), Goods, housing and services (By goods, housing and services),
Supply and demand (By supply and demand), How widespread (Inflation breadth) and Expectations
(Inflation expectations). Older entries keep the old names.

**Breakevens are labeled "Level, our calculation"** · 22 Dec 2026
In the menus, the downloads and the image of Build a chart. Why: we work them out from Treasury
yields, so they are not "as published". Replaced "As published".

**By month takes the whole width; a chosen row opens below the table** · 22 Dec 2026
The side panel is closed at first in By month. Why: beside the table it hid up to six of the twelve
months. Below, rather than over the page, because an overlay would cover the newest months; phones
keep the overlay. Replaced the panel beside the table in both views.

**The chosen row is marked by a bar and a bold name** · 22 Dec 2026
Why: its blue background hid the cells' colors, and blue means falling prices. Replaced a blue row.

**Chart builder: households' and markets' expectations never in one chart** · 22 Dec 2026
When a chart has both, each gets its own, as does any inflation rate with them; one kind alone can
still be compared with inflation. Why: as on the Expectations page, a survey and a market price are
different things. Replaced one chart for every rate in percent.

**Chart builder: short names at the line ends** · 22 Dec 2026
At most 28 letters, no two alike, from `chart-labels.js`; the list above has the full names. With
more than three series the values move into that list. Why: cut names read the same. Replaced names
cut at 20 or 30 letters, and a paragraph of values.

**An inactive control is allowed when its reason is beside it** · 22 Dec 2026
Quarterly for monthly series, a rate no series has, downloads with nothing drawn. Why: choosing them
gave an empty chart or jumped back silently. Replaced "no inactive control".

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
Why eight: more cannot be told apart reliably. Why no second axis: the choice of two scales can
make unrelated series look related. Replaced Inflation rates, with its fixed
choice of four indexes, and the earlier rule against custom chart builders (`96cfeb2`).

**Pages grouped by question** · 22 Dec 2026 (`660ffe0`)
How high is inflation, what is behind it, what could come next, reference. A page is listed only
once it exists. Why: a newcomer looks for an answer, not a data source. Replaced groups by topic, and before them top tabs.

**Underlying inflation merged into All measures** · 22 Dec 2026 (`afaea52`)
Every measure is in one table; old addresses redirect. Why: the same measures were shown twice;
one table avoids repetition. Replaced a page with
our medians, trimmed means and simple splits, and Alternative measures.

**Two levels of groups on All measures** · 22 Dec 2026 (`1174cdf`)
Main groups (PCE, CPI, PPI, import prices, GDP prices, expectations) and subheadings, which open
and close; Fed series sit under their subject. Why: over 100 measures are too many for one flat
list, and each Fed measure belongs beside the subject it measures. Replaced one level of sections,
with the Fed series in a section of their own.

**"Latest reading" boxes removed** · 22 Dec 2026 (`a23ec96`, `1174cdf`)
Why: they repeated numbers already on the page; a number only they gave moved to the chart's
subtitle. Replaced a tinted box of sentences under each chart.

**PCE as the default index** · 21 to 22 Dec 2026 (`e80eaf1`, `f20433a`)
Pages with a PCE / CPI switch open on PCE. Why: the Fed's 2% target is for PCE inflation. Replaced CPI first.

## Reference values and colors

**A fourth part color** · 23 Dec 2026
#C2A000 light, #E6D36A dark, for net exports. Why: the split of GDP asked for by the owner has four parts; checked for color blindness against the other three in both
themes.

**Three color steps in By month: above 2, 3 and 5%** · 22 Dec 2026 (`71077cf`)
Three oranges; for m/m, the monthly paces that compound to each (`shade_percent` in
`config/page.yaml`). Why: so that faster rates stand out (METHODS.md). Why 3 and 5: round
numbers that separate moderately high from very high inflation; a display choice, not an official
threshold. Replaced one orange above 2%. Blue for falling prices stayed.

**The 2% line instead of a "normal" average** · 22 Dec 2026 (`b081a38`, `a23ec96`)
Why: so that no past period reads as a norm, and because one reference is simpler to read and does
not suggest that each category has its own target (METHODS.md). Replaced each row's
2016–2019 "normal" and the 2015–2019 average. All measures keeps the 2016–2019 average as an
optional column, off at first (`90fb949`); why it was kept: some readers
want a pre-pandemic comparison; it is off so that it does not read as a norm.

## Data and methods

**GDPNow is shown without a download; the Chicago Fed index is left out** · 23 Dec 2026
The Atlanta Fed's page allows personal and educational use only, so GDPNow has credit, a link and no file, as the Philadelphia survey. The Chicago Fed's notices cover
copies of written materials and do not mention data. Why: asked for by the owner.

**Only nowcasts made at the time** · 23 Dec 2026
The New York Fed's rebuilt estimates of 2002 to 2015 are left out. Why: a comparison with BEA's first estimate needs what was known then.

**Real components from quantity indexes** · 23 Dec 2026
Why: BEA's chained dollars of components start in 2007, its indexes in 2000 and earlier; the growth rates are the same.

**Every line breaks at a month never published** · 23 Dec 2026
On the Inflation charts too, at October 2025 for the CPI. No number changes. Why: asked for by the owner; a gap is never filled. Replaced a line
that joined September and November on the Inflation pages.

**Atlanta Fed and Indeed wage series are shown as published** · 23 Dec 2026
Only their change in points is ours. Indeed: the license file in its data repository is CC BY 4.0, and its file by job category covers the
United States only, so all 40 series are kept. Why: growth rates cannot be annualized.

**Initial claims are left out** · 23 Dec 2026
The Department of Labor's website refused our program twice, and its data service needs a key and lists no claims.
Why: a source that refuses us is not worked around, and no new key was wanted. Marked `left_out` in `config/labor.yaml`.

**The labor market keeps its own BLS files** · 23 Dec 2026
In `data/raw/bls_labor/`. Why: one monitor's download or failure never touches the other's numbers.

**The Sahm rule skips the averages it cannot have** · 23 Dec 2026
October to December 2025 have no value; later months take the lowest of the averages that exist. Why: the household
survey of October 2025 was never taken, and gaps are never filled.

**Weather-adjusted jobs use the Bank's model with one effect for all regions** · 23 Dec 2026
Why: it agrees everywhere in the Bank's own files; the table on its page for the regional model does not.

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
are used only to check ours and are never displayed: there is no permission to display them yet.

**Fed series never transformed** · 22 Dec 2026 (`45d37a0`, `3e5a263`)
They are shown as published, credited, and never enter our calculations. Why: they are the
publisher's work, so we show and credit them as published, to stay safely within their terms.
Replaced a rule that kept all Fed series off the page.

**Sources not shown** · 20 to 22 Dec 2026
- FRED: its terms forbid storing its data, and the pipeline archives every download.
- ISM, University of Michigan, Manheim, S&P/Case-Shiller, Zillow, Apartment List, Kalshi,
  Bloomberg: licensed; they need written permission.
- Philadelphia Fed forecasts and the St. Louis Fed's Price Pressures Measure: the terms give no
  clear right to reproduce them. The second is distributed through FRED.
- EIA oil prices: EIA credits them to Thomson Reuters, so the right to show them is unconfirmed.
- 1-year breakeven: the Treasury's real curve starts at 5 years.

## Working

**The code is checked on every pull request and every push to main** · 24 Dec 2026
ruff for Python and Prettier for the site, lines of at most 110 characters (sentences shown on the site stay on one line), all tests and the site build. The automatic
data commits do not wait for it: the update runs the same tests itself. Why: asked for by the owner. Replaced checks run by hand only.

**Three packages used to build the site are set to newer versions than svgo asks for** · 24 Dec 2026
css-select, css-what and domutils, under `overrides` in `site/package.json`. Why: the versions svgo 4.1.0 asks for have known problems. Remove the lines once svgo asks for the new ones.

**Anyone can recompute the numbers without an API key** · 24 Dec 2026
`make raw` downloads the US government files from our releases and checks their SHA-256; `make recompute` exports from them and names
what differs from the last commit. The manifest names the release of each file. Why: asked for by the owner. New.

**A run that did not save or publish what it should have is red, and says so in one line** · 24 Dec 2026
Each run ends with one line in its GitHub summary. A monitor that failed, a release that is out and not in the data, or a failed
publication makes it red. Why: asked for by the owner. Replaced a green tick when at least one monitor was updated.

**The next run makes up for a failed publication and for a start GitHub skipped** · 24 Dec 2026
The latest values on the site are compared with the saved ones, and a release of the last week that is missing counts as due. Why:
saved numbers stayed off the site until someone deployed by hand. Replaced publishing only what the same run had changed.

**An absurd value of an outside series is held back** · 24 Dec 2026
A new value more than 10 times the widest step in the series' history counts as a failed read (`checks.outside`). On all the history
on file this would have held one value. The same limit holds for BEA's price and quantity indexes (`checks.bea_tables`), where a missing month or a month with two
different values also stops the monitor. Why: asked for by the owner. New.

**Outputs nobody read are gone** · 24 Dec 2026
`gauges.json`, `gauges.csv` and its download, `indexes.json` and `underlying.json`. `underlying.csv` stays: the revision log is made from it. Why: asked for by the owner.

**A crash in any part of an automatic step now fails the run** · 23 Dec 2026
The step "What changed" sent its output through another command, so its error was hidden: the first three automatic runs downloaded and checked the data, then
stopped there, reported success and published nothing. The error itself (a renamed field) is fixed and has a test on the real file. The schedule is unchanged.

**Each monitor is downloaded, checked and exported on its own** · 23 Dec 2026
If a check or download fails in one, it keeps its last good data and the others still update; the command
ends non-zero and a GitHub issue names it. Why: a problem in one topic should not hold back the others.
Replaced: any failed check stopped every export.

**Updates run by themselves; the site is published only when a number or a month changed** · 23 Dec 2026
On a CPI, PPI, import price, GDP or PCE day the update starts at 8:47 US Eastern time and tries again
until 12:17 if the month is not there; every weekday at 18:37 it downloads every source. All checks and
tests run on the new data before anything is committed. A failed run, a late release, a date BEA moved
and a source down for a week each open one GitHub issue, which GitHub emails. BLS does not allow
programs on its website, so its dates are typed in once a year. Why: asked for by the owner. Replaced
updates started by hand.

**Public raw data releases hold US government files only** · 23 Dec 2026
BLS, BEA, Treasury, Federal Reserve Board and FOMC. A source stays out unless its licence says
`raw_archive: true`. Why: asked for by the owner. Replaced the rule that left out only the Philadelphia
Fed; the release `raw-2026-12-23`, which held Michigan's and the regional Banks' files, was replaced.

**The unused FRED code is gone** · 23 Dec 2026
The rule stays: FRED is not a source. Why: asked for by the owner; the code had never been used.

**Working outside iCloud** · 22 Dec 2026
The project moved to a folder that iCloud does not sync; the old copy is left untouched. Why:
syncing froze builds and created duplicate files ("name 2.py"), which git and the tests had to
skip (`591aebc`, `afaea52`).
