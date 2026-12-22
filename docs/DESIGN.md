# Design system

Applies to every section. Tokens live in `site/src/styles/page.css`; use them, never raw colours.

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

## Colour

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

**Series** carry colour and line style together, so every chart also reads in grayscale:

| Series | Light | Dark | Line | Usual use |
| --- | --- | --- | --- | --- |
| 1 | #1F4E79 | #8DB8E8 | solid | Core, the 12-month rate, the published series |
| 2 | #C55A11 | #F0A36B | dashed | The 3-month rate, a first scenario |
| 3 | #7F7F7F | #A6A6A6 | dotted | Headline (as gray dots in dot charts), a second scenario |
| 4 | #548235 | #9BCB7A | dash-dot | A fourth series |
| 5 | #262626 | #E3E3E3 | thin solid | A fifth series |

All pass 3:1 contrast on both backgrounds. By hue alone some pairs fail the colour-blind checks
(olive against orange; in dark mode, gray against blue), so line styles are required, not
decorative. A chart never shows more than five series. Text is never set in a series colour.
Categories (shelter, energy and so on) have no colours of their own: rows are named, ordered and
tagged instead.

## Layout

One column, 720 px of text, left-aligned, 20 px side margins on a phone. Chart panels sit side
by side from 640 px and stack below that. No cards, shadows, gradients or icons.

## Figures

General publication conventions; no institution's logos, colour bars, fonts or house style.

- **Title:** plain bold text above the chart, "Figure N. <descriptive title>". Numbering
  restarts at 1 on each topic page (CSS counter on `main`); a reference from another page names
  the page too ("Breadth, Figure 1"). Chosen over letter prefixes (Figure B1) because each page
  has its own address and two topics start with P. It says what is shown, never what it means. The subtitle gives units and period.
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
  the line ends instead; a line that stops short of the right edge is labelled where it stops. A
  chart with one line puts its latest value at its end and needs no legend.
- **Months with no neighbour** (next to a month never published) are drawn as dots, since a
  line cannot draw one point.
- **Small multiples:** panels of the same measure (CPI and PCE) share a scale; different measures
  have their own.
- **Dot rows** (Pulse, What moved): a filled dot draws the eye, a ring recedes. On a phone, row
  names move above the row.
- **Scenarios** sit on the light gray shading, labelled "Scenarios", and the section carries the
  label "Arithmetic scenarios, not forecasts".
- Each line chart has hover values, and a row of period buttons where it shows time.
- Every setting is kept in the address under a name that starts with its section
  (`site/src/lib/url.js`), so a link reproduces the view; defaults are left out of the address.
- The release note opens the page; the footer holds the disclaimer, sources, licences and links.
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

Pulse Figure 2, Breadth Figures 1 and 2 (one slider for both) and Gauges Figures 1 and 2 have a two-handle month slider under the
period buttons. It shares the figure's address setting: a preset (`5y`) or a span
(`2019-03_2024-06`). The handles stay at least 12 months apart and are clamped to the data.
Pressing a period button returns to a preset. The CSV of the view holds exactly the months shown.
A span that ends at the latest month is stored as `2019-03_latest` and moves forward with new
data; a span that ends earlier stays fixed. Older links ending at the latest month are rewritten.

Figures of small multiples (Gauges Figures 1 and 2) carry one key above the panels, not a legend per panel.
Large moves in breadth are a collapsible table under Breadth Figure 1, for the selected index only.

## Pages

One page per topic, each with its own address: Overview (`/`), Pulse (`/pulse/`), What moved
(`/what-moved/`), Breadth (`/breadth/`), Path to 2% (`/path/`), Gauges (`/gauges/`), Notes
(`/notes/`). Tabs under the masthead name them; the current one is marked with a rule, and on a
phone the row scrolls sideways with the current tab brought into view. Each page embeds only its
own data. Controls stay next to their charts; there is no sidebar.

The Overview lists a few of the latest numbers of each topic as short lines of facts under thin
rules, each block linking to its page, then the latest release note if one is published. It is
not a row of KPI tiles: no large numbers, no boxes.

Links to the old one-page site still work: the Overview sends `#section` and any setting to the
right page, keeping only that page's settings (`site/src/lib/topics.js`).
