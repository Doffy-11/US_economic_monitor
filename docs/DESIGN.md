# Design system

Set by the mocks of the first three sections. Tokens live in `site/src/styles/page.css`; use them, never raw colours.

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

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--paper` | #ffffff | #15181c | Background |
| `--ink` | #1d2126 | #e8eaed | Text, values |
| `--ink-2` | #555c64 | #a7adb5 | Subtitles, axes, sources |
| `--rule` | #c9cdd2 | #444a52 | Dividers, zero line |
| `--grid` | #e6e8eb | #2a2f35 | Grid lines |
| `--headline` | #4d535a | #c3c8ce | Headline series |
| `--core` | #b5472a | #e07b52 | Core series: the one accent |
| `--core-soft` | #cf8a73 | #9c5a40 | Core over a short, noisy horizon |
| `--band` | #dfe2e6 | #363c44 | Range of the prior 12 months |
| `--axis` | #8d949c | #737a83 | Zero line in contribution charts |
| `--step-1` to `-3` | #d98a6c, #b5472a, #7f2b15 | #a85c3e, #d97a53, #f3ae91 | Breadth thresholds, low to high |

Headline and core keep these colours in every chart, for CPI and PCE alike. The pair was
checked for colour-blind separation and contrast on both backgrounds. Core is also drawn
thicker and labelled in bold, so colour is never the only cue. Text is never set in a series
colour. Categories have no colours of their own: five hues that stay apart for colour-blind
readers were tested and none passed, so each row carries a small grey group tag instead. Ordered
thresholds use steps of the core hue, checked for even steps in both themes.

## Layout

One column, 720 px of text, left-aligned, 20 px side margins on a phone. Chart panels sit side
by side from 640 px and stack below that. No cards, shadows, gradients or icons.

## Charts

- Title says what is shown, never what it means. Subtitle gives units and period.
- CPI and PCE are separate panels on the same scale, because their latest months differ.
- Grid lines run one way only, solid and light. The 2% line is the only dashed line; a note says
  the goal is defined for headline PCE.
- Lines are labelled at their right end with name and latest value. A line above each
  chart shows the numbers under the pointer.
- Dot rows: a filled dot draws the eye, a ring recedes. In Pulse, 3 and 12 months are filled. In
  "What moved", a dot is filled only under the marker rule in `docs/METHODS.md`.
- On a phone, row names move above the row instead of shrinking the plot.
- Small multiples: panels of the same measure (CPI and PCE) share a scale; different measures
  have their own, and then the axis labels carry a % sign and full ink. Series that are
  our calculation say so in grey beside their name.
- The release note opens the page: serif text, signed and dated; earlier notes are listed below it.
- The footer holds the disclaimer, data sources, licences and links to the code and methods.
- Tables sit behind a "Show all" toggle. 
- A missing month breaks the line, and the note says why.
- Scenarios sit on a light grey ground labelled "Scenarios", after the last published month, and
  the section carries a boxed label: "Arithmetic scenarios, not forecasts".
- A thin grey line beside a core line is the same measure counted by categories, not spending.
- Source, notes and a CSV link sit under every chart and table.

## Numbers and words

Rates have one decimal; contributions have two, because they are small. True minus
sign (−1.0), months as "Nov 2026". Each section opens with one generated line of facts: numbers, months and names, no adjectives or verdicts. Judgment
appears only in the "My read" box, written by hand, set in the serif beside a rule, signed and
dated. It is absent, not empty, when there is no note for the latest release.

## Figure style under trial

Proposed on 2026-12-21 and shown on one figure per section with `?style=feds` in the address.
Not applied anywhere else until approved. If approved, it replaces the chart rules above where
they differ, and the core rust accent gives way to the series palette.

- **Title bar:** "Figure N. <descriptive title>", white sans text on a dark navy bar
  (`--title-bar`), numbered through the page.
- **Under the chart:** a "Note:" line (definitions, units, sample), a "Source:" line, then the
  CSV link.
- **Series:** colour and line style together, so charts also read in grayscale.

  | Series | Light | Dark | Line |
  | --- | --- | --- | --- |
  | 1 | #0B3D7A navy | #78A2E4 | solid |
  | 2 | #B5530F burnt orange | #EE8A44 | dashed |
  | 3 | #5E3C8C purple | #E09AD4 | dotted |
  | 4 | #6B8E23 olive | #A6C85A | dash-dot |
  | 5 | #333333 dark gray | #C9CDD2 | thin solid |

  All pass 3:1 contrast on both backgrounds. By hue alone they fail the colour-blind checks
  (navy against purple, orange against olive), so the line styles are required, not decorative.
- **Areas:** scenarios (and recessions, if added) on light gray shading (`--shade`).
- **Reference lines** (0, 2%, 100): solid medium gray (`--ref`). No dashed reference lines.
- **Legend:** inside the plot, top-left, no box. Where it would cover data, labels go at the line
  ends instead; the chart decides this from the data each time it is drawn.
- **Axes:** bold axis label, small gray tick labels, thin axis lines, no gridlines.

