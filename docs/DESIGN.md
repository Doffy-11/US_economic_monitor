# Design system

How the pages look and how their shared parts work. Why a choice was made is in
[DECISIONS.md](DECISIONS.md); what to reuse for a new page is in [PLAYBOOK.md](PLAYBOOK.md).

The pages follow general chart-page conventions. No other site's branding, colors, fonts or
layout; no gradients, shadows, emoji, decorative icons or KPI tiles.

## Values

All values live in one file, `site/src/styles/tokens.css`. Stylesheet rules
(`site/src/styles/page.css`) and chart code (`site/src/lib/figure.js`) read the token names; use
them, never raw colors or sizes. Source Serif 4 for page titles and the author's own words, Inter
for everything else; both under the SIL Open Font License and self-hosted.

| Role | Token | Value |
| --- | --- | --- |
| Page title | `--t-title` | 32 px (28 on phones, `--t-title-phone`) |
| Section and chart title | `--t-section` | 18 px |
| Body and navigation | `--t-body` | 16 px |
| Controls, table headings, subtitles, notes under charts | `--t-small` = `--t-control` | 14 px; table bodies stay at 16 |
| Smallest text: chart text, row descriptions, credits, tags | `--t-chart`, `--t-note` | 13 px; nothing smaller |
| Wordmark | `--t-brand` | 20 px |
| Spacing | `--s-1` to `--s-7` | 4, 8, 12, 16, 24, 32, 48 px. A few fine offsets stay off the scale (2 and 6 px inside toggles and rows) |
| Accent | `--accent` | #1F4E79 light, #8DB8E8 dark |
| Page | `--bg` | #F4F5F7 light, #101317 dark |
| Series 1, solid | `--s1` | #1F4E79 light, #8DB8E8 dark |
| Series 2, dashed | `--s2` | #C55A11 light, #F0A36B dark |
| Series 3, dotted | `--s3` | #7F7F7F light, #A6A6A6 dark |
| Series 4, dash-dot | `--s4` | #548235 light, #9BCB7A dark |
| Series 5, thin solid | see `figure.js` | |
| Series 6 to 8: long dash, dash-dot-dot, thin with round marks | `--s6`, `--s7`, `--s8` | #A02FC0, #8C2F3E, #0A8FBA light; #C07BE8, #EA6078, #35A7BD dark. Build a chart only: hue alone does not separate all eight, so dash, weight and marks always differ too |
| Parts of a stacked bar | `--part1` to `--part4` | #1F4E79, #C55A11, #0A8FBA, #C2A000 light; #3F78C0, #E08A50, #7FD0D8, #E6D36A dark. Checked for color blindness, every pair; a thin gap separates the parts, and a legend above the chart names them. On Contributions over time each part keeps its color as a line |
| By month, Inflation: above 2%, 3%, 5%; falling | `--warm-soft`, `--warm-mid`, `--warm-strong`, `--cool-soft` | light #FBE2CF, #F5C29C, #ECA06A, #D9E7F4; dark #3F2A1C, #6E4220, #9A5420, #1F3550. Text on them is `--ink`: at least 7.6:1 light and 4.7:1 dark |
| By month, Labor market and Real activity: top tenth, next 15 percent; bottom tenth, next 15 percent of the series' own history (`lib/tones.js`) | `--warm-mid`, `--warm-soft`; `--cool-mid`, `--cool-soft` | `--cool-mid` #AECBE6 light, #2C5483 dark |
| Surface, text, small text | `--surface`, `--ink`, `--muted` | #FFFFFF, #1D2126, #545B63 light; #191D22, #E8EAED, #A9AFB7 dark. `--muted` is at least 4.5:1 on both surfaces |
| Borders, gridlines, toggle track | `--line`, `--grid`, `--control` | #DDE1E5, #ECEEF1, #EEF0F3 light; #333941, #262B31, #232830 dark |
| Selected row and toggle | `--accent-soft` | #E9F0F7 light, #1C2836 dark |
| Reference lines, scenario areas, prior range | `--ref`, `--shade`, `--band` | #8A8F96, #ECEEF1, #DFE2E6 light; #8A9099, #23282E, #363C44 dark |

The accent is for the active menu item, selected controls, links and focus; everything else is
neutral. Light by default; the "Dark theme" button's choice is kept in the browser and applied
before the page is drawn. Text is never set in a series color.

**Colors by role.** One measure at two rates: y/y solid blue, the shorter rate dashed orange.
Headline and core together: core solid blue, headline dashed orange. A chosen series and a
comparison: solid blue and dotted gray. The parts of core (goods, housing, services) keep
`--part1` to `--part3` as bars and as lines. Other categories have no color of their own: rows are
named, ordered and tagged.

## Layout

- **What sticks starts below the top bar**, which stays in view at every width (`--bar` in `tokens.css`): the left menu, table headings, the side panel, the result of Make your own
  measure. On phones the menu opens over the page, below the bar.
- **Top bar** on every page: the site's name, the monitors with live pages, then Build a chart, Calendar, Methods and
  the theme button. The active one has an accent-colored name on `--accent-soft`.
- **Home page:** no left menu. The introduction, three small charts in a row (`HomeCharts.astro`: core PCE, unemployment rate, real GDP, last 5 years; no settings, each opens its monitor's Overview; one above the other on phones, about 140 px high each), then a table of latest figures for each monitor, next releases, what is tracked, tools.
- **Left menu**, 264 px: the pages of the active monitor only, grouped as Data, Breakdown and Tools, or in one
  list when they are few (`site/src/lib/topics.js`; each topic gets the pages it needs). Build a chart, the Release calendar and Methods belong to no monitor: no
  left menu, and the page is centered. The active page is bold, accent-colored, with a 3 px
  bar. Group headings are plain text, as large as the links and semibold; no label takes more than two
  lines. Page, tab and link names come from the same list (`nameOf`). Under 1024 px there is one
  header with the name and a Menu button; its menu lists the monitors, the pages of the active one, then
  the shared pages. The left menu fits a window 900 px high.
- **What each menu holds:** Overview first, alone. Data holds the topics, with Compare first and the main number second.
  Breakdown holds pages that look across all categories or industries. Tools holds what readers play with. A heading shows
  only if it has pages. A page exists because its data is useful, never to fill a menu.
- **Content column** up to 1100 px, left-aligned, 48 px from the sidebar. Text runs the full width of the box or
  table beside it, left-aligned. Within a group 8 or 12 px, between groups 24, between sections 32 or 48.
- **Addresses:** each page has its own and embeds only its own data; every old address redirects
  and keeps its settings. An address that does not exist shows our own "Page not found".

## Page template

1. **Title and introduction:** the title is the page's `h1`, and the headings below it follow in order. The introduction is about the economy and the data, not about the page.
   Then the author's dated "My read", if there is one for the latest release.
2. **Chart panel**, a framed unit on `--surface` (1 px border, radius 6, padding 24, 16 on
   phones):
   1. the settings, then the dates as their last line, then a divider;
   2. the chart title, and one small line with units, dates and the hover readout;
   3. the chart, with a closed "Numbers in this chart" under it.
3. **Below the panel,** in small text: one "Note:" of one to three sentences, with only what a reader needs to understand the
   chart, then "Source:". On the three Overviews the note is the last line of the chart's panel. Collapsible tables (missing months, large moves), "Download this view (CSV)" (what is on screen) and "All
   data (CSV)" (the full file), always in these words, and the calculation and its checks, such as how closely components sum to the total, in a closed "Method".

A page with several charts has one panel for each, under the date control of the first. A second
table or chart (category history, pace needed) has its own panel under a section title. The
Overviews and Methods have their own order; the three Overviews share one: intro, latest rates or figures, main chart, what moved, then
the next releases in full width. They do not list the pages: the menu does. Methods is `site/content/methods.md`, the readers' version of
[METHODS.md](METHODS.md).

**Source dates** (`SourceDates.astro`) is the line above the footer of every monitor page, the home page and Build a chart: the latest release, and a box
with the latest data, release date and next date of the page's own sources (`lib/source-dates.js`). A Source line that names our calculations ends "; author's calculations." The footer
holds the credits and disclaimers, then "Source code · Methods".

**Next dates** (Release calendar, Next releases, Source dates) are worked out in the reader's browser, in Eastern time (`lib/calendar.js`): a release stays through its own day.

## Settings and dates

- **Settings bar** (`Toolbar.astro`, `lib/toolbar.js`): 32 px controls, 14 px text, one border.
  Three or more choices make a dropdown, two a segmented control; the chosen option is semibold in
  a box. Order: what is shown, then rate, then dates. Rarely used settings sit behind "More
  options", which counts those not at their default and opens by itself when a link sets one.
  "Reset" appears once a setting differs from its default. `SETTING_HELP` in `lib/labels.js` holds
  the one-line help. On phones the bar is a one-line summary with a "Change settings" button.
- **A page with two views** (GDP, PCE, CPI, Jobs): the switch comes first in the settings bar of both, and opens on contributions over
  time (`lib/page-views.js`, `lib/two-views.js`). The second view's data load when it is first shown.
- **Dates** (`Dates.astro`, `lib/ranges.js`): 1 year, 5 years, Since 2019, All, From and To; also
  in view on phones. In a side panel From and To sit behind "Custom", which opens when a link sets
  them. When From and To cross, the end just chosen stands. A span is stored as `2019-03_2024-06`;
  one that ends at the latest month as `2019-03_latest`, and it moves forward with new data.
  By month and By quarter tables have their own From and To, for at most twelve months or quarters. Where every
  value is quarterly, on the Real activity pages, the menus list quarters (`quarterly`).
- Every setting is in the address, under a name that starts with its page's prefix
  (`lib/url.js`); defaults are left out.

## Charts (`lib/figure.js`)

- Light horizontal gridlines, their numbers in the left margin, a thin baseline, no vertical axis line. Units are in
  the subtitle, not on the axis.
- Lines are named at their ends, never in a legend box; on phones, by letter with a list above, in Build a chart and where names are long.
  Stacked bars, whose parts have no line ends, have a one-line legend above.
- Color and line style go together, so every chart also reads in grayscale. Up to five series on
  a page's own chart, eight in Build a chart, where names at the line ends are short and unique
  (`lib/chart-labels.js`) and, beyond three series, the values are in the list of series.
- A diffusion index is drawn around its values and 50, never from zero, with "50" named in the right margin.
- Reference lines (0, 2%, the FOMC longer-run median) are thin, gray, solid and labeled; dashes mean a series. 2% is for
  inflation only.
- A level far from zero, such as a participation rate, has its own scale (`scale` in `lib/format.js`); changes always show zero.
- One series against another (`lib/scatter.js`): a dot a month, joined in order, the latest in orange and named.
- A month with no neighbor is a dot; a line breaks at a month that is not available, which is named on the chart.
- Panels of the same measure share a scale; different measures have their own. Different units go
  in separate charts, one above the other.
- Scenarios sit on light shading, labeled "Scenarios". In What moved, a filled dot draws the eye
  and a ring recedes.
- A vertical line follows the pointer, or the arrow keys once the chart has focus (Home and End go
  to the ends); the readout gives the month, each value and its unit, separated by semicolons.
- To assistive technology a chart is one image with a description and a numbers table. A chart
  whose rows are controls (What moved) is a group of buttons.
- **Shared monthly chart** (`TimeFigure.astro`, `lib/time-figure.js`, `lib/stack-chart.js`): PCE and CPI, Inflation expectations, the Labor market and Real activity pages (`LaborChart.astro`), GDP (a bar is three months wide).
- **Dots at their own dates:** a survey taken every quarter or year has a small dot at each date, joined
  by its line; the readout at rest gives each series its own latest month.
- **Latest values on one axis** (`.dot-table`, Inflation expectations): a table whose rows share one
  axis, a dot per row with the number beside it; on phones the date moves under the description.

## Tables and panels

- Numbers right-aligned in tabular figures, bold headings, 1 px dividers. Hover tints a row; the
  chosen one has a 3 px accent bar and a bold name, and its cells keep their colors. Phones use short months ("Nov 26").
- A table that fits scrolls with the page, its headings stuck to the top of the window. A wider
  one scrolls in its own box (at most 80% of the window high), with its headings and first column
  fixed and a gray line on the side where columns are hidden. The box is a labeled region
  in the tab order (`lib/table-ui.js`, `lib/page-ui.js`).
- **By month:** the name column narrows (to 110 px at least; 176 on PCE and CPI, By category, whose names are
  indented) before months are dropped, so twelve
  fit at 1280 px. The panel is closed at first and opens below the table; over the page on phones.
- **By quarter:** a table with monthly and quarterly measures shows each kind in its own view, so no column is mostly empty.
- **Names that open a chart** are underlined links with a small chart icon; the 14 px chevron opens
  a row (`lib/icons.js`). On PCE and CPI, By category, from 88rem wide, the panel is open at first with the total;
  elsewhere it opens when a row is chosen. While it is open beside the table, both take the free space right of the page, and
  the number columns of the Compare tables narrow to 4.5rem below 1,728 px; the text above stays where it is.
- **A description on hover** (`lib/tips.js`, `data-tip`): By month, By quarter and the tables of latest figures, where a measure's description is not on
  screen. After a short pause, with the mouse or the keyboard; Escape closes it; never over the name.
- **Missing values** (`lib/gaps.js`): one sentence under the table, written from the reasons in the data, and gone when nothing is missing. On the Compare pages
  the panel of a measure gives the reason for its own dashes.
- **Compare inflation measures:** main groups and subheadings are closed at first; each main group keeps its
  key rows (`key_rows` in `config/categories.yaml`) under its heading, open or closed. A heading with nothing
  more to show has no arrow. "Open all" and "Close all" sit on the title line.
- **Compare tables** share one component (`CompareTable.astro`). Columns, rates, colors and words of each
  monitor are in `lib/compare-settings.js`; groups and key rows come with the data. 
- **A table whose groups have different units gives each group its own column headings**, in its heading row, with the unit once in the
  heading and not on the rows (`HEADS` in `lib/labor-format.js`). Columns line up down the page, the headings of the group in view stay at the top, phones use
  short ones, and sorting works inside a group. A table whose rows share one meaning keeps one heading row.
- **Panels** say "Published by …" or "Author’s calculations", linked to Methods. The breadcrumb is a row
  of buttons.
- **States:** "Loading …", "No data for this period", "Could not load …" with Retry, after a
  second try (`lib/load.js`).

## Numbers and words

**Text** reads like a Federal Reserve publication: full, natural sentences about the economy and the data, never about the page, and not
fragments joined by colons. Chart titles are short and standard ("Contributions to headline PCE inflation, y/y"). Terms: annual rate; components; contributes and
subtracts; real or inflation-adjusted; previous month; household survey and establishment survey; author's calculations; "not available because
of the federal government shutdown". The wording that publishers require stays as it is.

**Decimals:** m/m has two and every other rate one. Contributions, breakevens and a share of spending
below 1% have two; an index has the decimals its publisher prints. Numbers are rounded once, from
eight decimals, half up, and one that rounds to zero has no sign.
Jobs are in thousands with no decimals, commas, and a sign on changes (+47; 159,209). Labor percentages have one decimal and
their changes a sign; ratios and the Sahm rule have two.

Rates carry the same short labels everywhere (`lib/labels.js`;
glossary in METHODS.md): **m/m**, **3m ann.**, **6m ann.**, **y/y** and **q/q ann.** m/m is never
annualized, nor drawn on an annualized scale. True minus sign (−1.0); months as "Nov 2026".
Generated text gives numbers, months and names only. Judgment appears only in the author's signed
and dated "My read", set in the serif; it is absent, not empty, when there is
none for the latest release.
