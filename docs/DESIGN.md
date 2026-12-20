# Design system

Set by the Pulse mock. Tokens live in `site/src/styles/page.css`; use them, never raw colours.

## Type

Source Serif 4 for headings, Inter for text and numbers, both SIL Open Font License and
self-hosted. Figures are tabular everywhere.

| Use | Size | Font |
| --- | --- | --- |
| Section heading | 32 px, 600 | serif |
| Chart title | 20 px, 600 | serif |
| Lead sentence | 18 px | sans |
| Body, table | 15 to 16 px | sans |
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

Headline and core keep these colours in every chart, for CPI and PCE alike. The pair was
checked for colour-blind separation and contrast on both backgrounds. Core is also drawn
thicker and labelled in bold, so colour is never the only cue. Categories (shelter, energy and
so on) get their own fixed colours when their first chart is built. Text is never set in a
series colour.

## Layout

One column, 720 px of text, left-aligned, 20 px side margins on a phone. Chart panels sit side
by side from 640 px and stack below that. No cards, shadows, gradients or icons.

## Charts

- Title states the finding, from the data. Subtitle gives units and period.
- CPI and PCE are separate panels on the same scale, because their latest months differ.
- Horizontal grid lines only, solid and light. The 2% goal is the only dashed line, and only on
  PCE, the index the goal is defined for.
- Lines are labelled at their right end with name and latest value. A line above each panel
  names the series and shows the latest month, or the month under the pointer.
- A missing month breaks the line, and the note says why.
- Source, notes and a CSV link sit under every chart and table.

## Numbers and words

One decimal, true minus sign (−1.0), months as "Nov 2026". Sentences compare the rounded
figures the reader sees. Text comes from `site/src/lib/pulse.js`, which has tests for rising,
slowing, mixed, unchanged and missing cases.
