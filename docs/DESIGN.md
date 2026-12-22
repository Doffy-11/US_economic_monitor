# Design system

Applies to every section. Tokens live in `site/src/styles/page.css`; use them, never raw colors.

## Type

Source Serif 4 for headings, Inter for text and numbers, both SIL Open Font License and
self-hosted. Figures are tabular everywhere.

| Use | Size | Font |
| --- | --- | --- |
| Section heading | 32 px, 600 | serif |
| Chart title | 20 px, 600 | serif |
| "My read" | 18 px | serif |
| Facts line, table | 13 to 16 px | sans |
| Subtitle | 14 px | sans, secondary ink |
| Chart text, source line | 12 px | sans, secondary ink |

## Color

Light by default. A "Dark theme" button in the header switches to the dark column below; the
choice is kept in the browser (`localStorage`) and applied before the page is drawn.


| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--paper` | #ffffff | #15181c | Background |
| `--ink` | #1d2126 | #e8eaed | Text, values |
| `--ink-2` | #555c64 | #a7adb5 | Subtitles, tick labels, notes |
| `--rule` | #c9cdd2 | #444a52 | Dividers |
| `--grid` | #e6e8eb | #2a2f35 | Row highlight |
| `--band` | #dfe2e6 | #363c44 | Range of the prior 12 months |
| `--ref` | #8a8f96 | #8a9099 | Reference lines: 0, 2%, 100 |
| `--shade` | #eceef1 | #23282e | Scenario areas (and recessions, if added) |
| `--axis-line` | #6b7178 | #8a9099 | Axis lines |

**Series** carry color and line style together, so every chart also reads in grayscale:

| Series | Light | Dark | Line | Usual use |
| --- | --- | --- | --- | --- |
| 1 | #1F4E79 | #8DB8E8 | solid | Core, the 12-month rate, the published series |
| 2 | #C55A11 | #F0A36B | dashed | The 3-month rate, a first scenario |
| 3 | #7F7F7F | #A6A6A6 | dotted | Headline (as gray dots in dot charts), a second scenario |
| 4 | #548235 | #9BCB7A | dash-dot | A fourth series |
| 5 | #262626 | #E3E3E3 | thin solid | A fifth series |

All pass 3:1 contrast on both backgrounds. By hue alone some pairs fail the color-blind checks
(olive against orange; in dark mode, gray against blue), so line styles are required, not
decorative. A chart never shows more than five series. Text is never set in a series color.
Categories (shelter, energy and so on) have no colors of their own: rows are named, ordered and
tagged instead.

## Layout

One column, 720 px of text, left-aligned, 20 px side margins on a phone. Chart panels sit side
by side from 640 px and stack below that. No cards, shadows, gradients or icons.

## Figures

General publication conventions; no institution's logos, color bars, fonts or house style.

- **Title:** plain bold text above the chart, a descriptive title, without a figure number:
  each page has one chart, and a reference names the page ("How widespread"). It says what is shown, never what it means. The subtitle gives units and period.
- **How to read this:** one line under the subtitle saying how to read the chart ("Above 50%
  means more than half of core spending is accelerating"). Descriptive only, never a verdict.
- **Under the chart:** a "Note:" of about two or three sentences on how the numbers are built
  (measure, formula, data, adjustments, missing data), never the numbers themselves. Lists of
  values or events (gap months, stand-in categories, large moves) go in a collapsible table
  under the note, filtered to the selection and period shown. Then a "Source:" line,
  then "Download this view (CSV)", built in the browser from exactly what the figure shows
  (range, switches and settings), and "All data (CSV)", the pipeline's full file.
- **Axes:** bold axis label above the y axis (or under the x axis), small gray tick labels, thin
  axis lines on the left and bottom, no gridlines.
- **Reference lines** (0, the 2% goal, 100): solid medium gray. No dashed reference lines; dashes
  mean series 2.
- **Legend:** inside the plot, top-left, no box. If it would cover a data point, the chart labels
  the line ends instead; a line that stops short of the right edge is labeled where it stops. A
  chart with one line puts its latest value at its end and needs no legend.
- **Months with no neighbor** (next to a month never published) are drawn as dots, since a
  line cannot draw one point.
- **Small multiples:** panels of the same measure (CPI and PCE) share a scale; different measures
  have their own.
- **Dot rows** (Pulse, What moved): a filled dot draws the eye, a ring recedes. On a phone, row
  names move above the row.
- **Scenarios** sit on the light gray shading, labeled "Scenarios", and the section carries the
  label "Arithmetic scenarios, not forecasts".
- Each line chart has hover values, and a row of period buttons where it shows time.
- Every setting is kept in the address under a name that starts with its section
  (`site/src/lib/url.js`), so a link reproduces the view; defaults are left out of the address.
- The release note opens the page; the footer holds the disclaimer, sources, licenses and links.
- Tables sit behind a "Show all" toggle.

## Numbers and words

Rates have one decimal; contributions have two, because they are small. Rates carry the same
short labels everywhere, in titles, axes, tables, CSV headers and controls (glossary in
`docs/METHODS.md`, labels in `site/src/lib/labels.js`): **m/m** (change from the previous month,
seasonally adjusted, not annualized), **3m ann.**, **6m ann.**, **y/y** and **q/q ann.** Each
page spells a label out the first time it uses it, in its facts line: "3-month change,
annualized (3m ann.)". A single month is always m/m, never annualized, as BLS and BEA print it.
m/m is never drawn on an annualized scale. True minus
sign (−1.0), months as "Nov 2026". Each section opens with one generated line of facts: numbers, months and names, no adjectives or verdicts. Judgment
appears only in the "My read" box, written by hand, set in the serif beside a rule, signed and
dated. It is absent, not empty, when there is no note for the latest release.

### Period slider

How widespread has a two-handle month slider under the
period buttons. It shares the figure's address setting: a preset (`5y`) or a span
(`2019-03_2024-06`). The handles stay at least 12 months apart and are clamped to the data.
Pressing a period button returns to a preset. The CSV of the view holds exactly the months shown.
A span that ends at the latest month is stored as `2019-03_latest` and moves forward with new
data; a span that ends earlier stays fixed. Older links ending at the latest month are rewritten.

Large moves in breadth are a collapsible table under the How widespread chart, for the selected index only.

## Pages

A left sidebar names every page, grouped by question (`site/src/lib/topics.js`). It is fixed on wide screens and folds into a Menu button on phones. Every old address
has a redirect page that keeps the settings and anchor. Each page embeds only its own data.

Every topic page follows one template:
1. Title and a two-sentence intro: what the page shows and what a reader learns from it.
   Guidance, never a verdict.
2. A compact settings toolbar in one row above the chart (`Toolbar.astro`, `lib/toolbar.js`):
   dropdowns for choices with three or more options (and View), two-button toggles for two.
   Rarely used settings (custom threshold, group filter) sit behind "More options", which opens
   by itself when a shared link sets one. On phones the toolbar folds into a one-line summary of
   the current settings with a "Change" button. No tabs inside pages. Every setting is in the
   address.
3. One large chart with a descriptive title (no figure numbers) and a subtitle with units and
   period. The period presets and slider sit directly under the chart. What used to be a second chart is a setting or a small table under the chart.
4. "Latest reading": plain sentences that follow the settings ("In November 2026, core CPI rose
   0.2% from October…"), each rate label defined in words on first use. Facts only. Left out
   where it would only repeat numbers already on the page (Inflation rates, What moved this month,
   Path to 2%): a number it alone gave moves to the chart subtitle.
5. How to read this, Note, collapsible tables, Source, Download.

The Overview has two sentences on what the site does, the table of latest rates, and one line per
page saying what question it answers. Methods and glossary is `docs/METHODS.md` rendered at build
time, glossary first, with a list of contents.

## Design system

The site's one style system, on every page; all styles are in `site/src/styles/page.css`
and the chart style in `site/src/lib/figure.js` (`chartStyle`, `grid`, `gridLabels`,
`baseline`). Where older sections of this file differ, this section wins. Restraint stays:
no gradients, heavy shadows, emoji, decorative icons or KPI tiles. General chart-page
conventions only; no other site's branding, colors, fonts or layout.

### Color

One accent, used only for the active sidebar item, selected toggles, links and focus rings.
Everything else is neutral. Series colors in charts are unchanged (series 1 shares the accent).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | #F4F5F7 | #101317 | page background, sidebar |
| `--surface` | #FFFFFF | #191D22 | chart panel, tables |
| `--ink` | #1D2126 | #E8EAED | text |
| `--muted` | #545B63 | #A9AFB7 | small text, labels (≥ 4.5:1 on both surfaces) |
| `--line` | #DDE1E5 | #333941 | borders, dividers, row rules |
| `--grid` | #ECEEF1 | #262B31 | chart gridlines |
| `--accent` | #1F4E79 | #8DB8E8 | active item, selected toggle text, links, focus |
| `--accent-soft` | #E9F0F7 | #1C2836 | Latest reading callout, selected toggle |
| `--control` | #EEF0F3 | #232830 | toggle track |

### Type: five sizes

| Role | Size / line height | Weight | Font | Color |
| --- | --- | --- | --- | --- |
| Page title | 32 / 40 px | 600 | serif (page titles only) | ink |
| Section title, chart title, Latest reading text | 18 / 28 px | 600 (reading 400) | sans | ink |
| Body, intro, How to read this, tables | 16 / 24 px | 400; table headers 600 | sans | ink |
| Small: subtitle, labels, Note, Source, Download, sidebar group labels | 14 / 20 px | 400 | sans | muted |
| Chart text: ticks, line labels, legend | 13 px | 400 | sans | muted (labels ink) |

Tabular figures everywhere. Text blocks (intro, reading, How to read this, Note) are at most
70 characters wide.

### Spacing

Only 4, 8, 12, 16, 24, 32 and 48 px (`--s-1` to `--s-7`). Within a group 8 or 12; between
groups 24; between sections 32 or 48. Panel padding 24 (16 on phones).

### Layout

- Sidebar, 240 px, on `--bg` with a 1 px line on its right. At the top a text wordmark
  ("US Inflation Monitor", serif) and, under it, the data dates in small text. Group labels in
  small muted text, 24 px above each group. Items 16 px, 8 px vertical padding; hover tints the
  row with `--control`; the active item is bold, accent-colored, with a 3 px accent bar.
- Content column up to 1100 px beside the sidebar, 48 px from it.
- Page head: serif title, then a 16 px intro (or, on the Overview, a one-line tagline).

### Chart panel

One framed unit on `--surface`: 1 px `--line` border, radius 6 px, padding 24 px. In order:
1. Toolbar: one row of controls, 32 px tall, separated from the chart by a divider.
   Two-option choices are segmented controls: a light gray track, the selected option white
   (dark: `--accent-soft`) with accent text and a thin border. Dropdowns are 32 px, same border
   and radius. Labels sit to the left of their control in small muted text.
2. Chart title (18 px) and one small line under it: units and period, then the hover readout.
   The axis unit is in this line, not floating over the axis.
3. The chart: light horizontal gridlines, tick labels inside the plot at its left edge, so the
   plot lines up with the text above. No vertical axis line; a thin baseline.
4. Period presets styled as a segmented control, the two-handle slider beside them.
5. Latest reading: a tinted callout (`--accent-soft`, radius 6, padding 16/24) with a small
   label and the sentences at 18 px.

Lines are always named at their ends (no legend box), on every chart. Secondary charts and
tables (the What moved category history, snapshot and pace tables) sit in their own panel under a
section title.

Below the panel: How to read this in body text, a divider, then Note, collapsibles, Source and
Download in small muted text, 12 px apart.

### Controls and links

Text links are accent-colored and underlined on hover. Secondary buttons (theme, Menu, Change
settings) are outlined: 1 px `--line`, radius 6, 32 px tall. Every interactive element has the
same focus ring: 2 px accent outline, 2 px offset.

### Tables

On `--surface`, body size, numbers right-aligned with tabular figures, bold header row, 1 px
`--line` row dividers, 12 px row padding. Phone month labels are short ("Nov 26") so rows do
not wrap.

### Phone (under 640 px)

The sidebar becomes a header bar with the wordmark, the data date and a Menu button. The toolbar
shows a one-line summary and a full-width "Change settings" button. Period shows presets only;
"Custom" reveals the slider. Panel padding 16.

## Shared design values (December 2026)

All values live in one file, `site/src/styles/tokens.css`; stylesheet rules and chart code read
the token names (charts read `--t-chart` through `figure.js`, `TEXT`). Where the brief and the
code differed, the code's value was kept and is noted.

| Role | Token | Value |
| --- | --- | --- |
| Page title | `--t-title` | 32 px (28 on phones, `--t-title-phone`) |
| Section and chart title | `--t-section` | 18 px |
| Body and navigation | `--t-body` | 16 px |
| Controls, table headings, subtitles, notes under charts | `--t-small` = `--t-control` | 14 px. Kept from the code: the brief asked for 14 for controls and tables and 13 for notes; table bodies stay at 16 and notes at 14 |
| Smallest text: chart text, row descriptions, credits, tags | `--t-chart`, `--t-note` | 13 px; nothing smaller |
| Wordmark | `--t-brand` | 20 px |
| Spacing | `--s-1` to `--s-7` | 4, 8, 12, 16, 24, 32, 48 px. A few fine offsets stay off the scale (2 and 6 px inside toggles and rows) |
| Text width | `--measure` | 70 characters |
| Accent | `--accent` | #1F4E79 light, #8DB8E8 dark |
| Page | `--bg` | #F4F5F7 light, #101317 dark |
| Series 1, solid | `--s1` | #1F4E79 light, #8DB8E8 dark |
| Series 2, dashed | `--s2` | #C55A11 light, #F0A36B dark |
| Series 3, dotted | `--s3` | #7F7F7F light, #A6A6A6 dark |
| Series 4, dash-dot | `--s4` | #548235 light, #9BCB7A dark |
| Series 5, thin solid | see `figure.js` | |
| Series 6 to 8: long dash, dash-dot-dot, thin with round marks | `--s6`, `--s7`, `--s8` | #A02FC0, #8C2F3E, #0A8FBA light; #C07BE8, #EA6078, #35A7BD dark. Chart builder only: hue alone does not separate all eight, so dash, weight and marks always differ too |
| Parts of a stacked bar | `--part1` to `--part3` | #1F4E79, #C55A11, #0A8FBA light; #3F78C0, #E08A50, #7FD0D8 dark. Checked for color blindness, every pair; a thin gap separates the parts, and a legend above the chart names them. On Goods, housing and services each part keeps its color as a line |
| By month: above 2%, 3%, 5%; falling | `--warm-soft`, `--warm-mid`, `--warm-strong`, `--cool-soft` | light #FBE2CF, #F5C29C, #ECA06A, #D9E7F4; dark #3F2A1C, #6E4220, #9A5420, #1F3550. Text on them is `--ink`: at least 7.6:1 light and 4.7:1 dark |

## Shared components

- **Monthly chart (`TimeFigure.astro`, `lib/time-figure.js`):** title, unit, legend, readout, crosshair,
  numbers table and CSV for Goods, housing and services, Supply and demand, and Expectations.
  Stacked bars (`lib/stack-chart.js`) start at zero, with pieces below zero under the line. The
  last two pages hold more than one chart, under one period setting.
- **A dash has a reason:** in the CPI breakdown, on the cell, in the panel and in a list under the table.

Each is built once and used on every page that needs it.

- **Settings bar** (`Toolbar.astro`, `lib/toolbar.js`): controls 32 px tall, one border, 14 px.
  The selected option is semibold in a bordered box, not only colored. "Reset" appears only once a
  setting differs from its default. A one-line help under the bar explains the chosen option where
  it needs it, in fixed words (`lib/labels.js`, `SETTING_HELP`).
- **Tables** (`lib/table-ui.js`): a table that fits scrolls with the page and its headings stick
  to the top of the window; a wider one scrolls inside a box (at most 80% of the window high) and
  its headings stick to the top of the box. Tabular figures; hover tints the row; the chosen row
  has a 3 px accent bar and a tint.
- **Charts** (`lib/figure.js`, `crosshair`, `describe`): same axes and 13 px text. A vertical line
  follows the pointer, or the arrow keys once the chart has focus (Home and End go to the ends);
  the readout line above the chart gives the month, each value and its unit. Each chart has a text
  description for screen readers and a closed "Numbers in this chart" table.
- **Colors by role:** one measure at two rates, y/y solid blue and the shorter rate dashed orange;
  headline and core together, core solid blue and headline dashed orange; a chosen series and a
  comparison, solid blue and dotted gray. The 2% line is thin, gray and labeled.
- **Source label:** each panel says "Published by [agency or Bank]" or "Our calculation", linked
  to the matching section of Methods (`alternatives-view.js`, `origin`).
- **Notes:** "How to read this" and the Source line stay visible; the longer note is in a closed
  "Method" section (`Method.astro`).
- **Wide tables** scroll inside their box; at the box's top or bottom the page goes on scrolling
  (mouse, trackpad, touch). The box is a labeled region in the tab order: Tab enters it, the
  arrow keys scroll it, Tab leaves it. A thin accent line marks the side where columns are hidden.
  Every page's tables get this from `lib/page-ui.js`.
- **By month (All measures):** month columns are the widest heading plus 12 px; the measure
  column narrows to 110 px (names wrap) before months are dropped, so 12 months fit at 1280 px.
- **Phones:** every control is at least 44 px tall: toggles, selects, inputs, summaries, links in
  tables and lists, row names, tags and chart rows.
- **Charts are one image** to assistive technology (`figure.js`, `oneImage`), with their own
  label, description and numbers table; Plot's inner labels are removed. A chart whose rows are
  controls (What moved) is a group of buttons instead, each named by what it shows.
- **Panels:** Escape closes the panel at every width and returns focus to the row that opened it.
  The PCE breakdown's breadcrumb is a row of buttons; the arrow (a 14 px chevron, `lib/icons.js`)
  opens a row and the underlined name selects it.
- **States** (`lib/table-ui.js`): "Loading …", "No published value in this period", and "Could not
  load …" with a Retry button, which fetches again.
- **Chart builder:** each line is named at its end, by letter on phones; one chart per unit, never
  two vertical axes; a rate a series does not have is grayed out with its reason.
- **Names that open a chart** are underlined links with a small chart icon on every row. From 88rem
  wide the panel is open at first with PCE; elsewhere it opens on a tap.
