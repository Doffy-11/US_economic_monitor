# Standards

What every page must meet before it goes live. Each line can be checked; the last column names
the check. `make site` runs the page tests; the browser tests need a running preview (`npx astro
preview` in `site/`). A line marked "by hand" is looked at on every change to the page it concerns.

Tests: **S** `site/test/browser/standards.browser.js`, **A** `accessibility.browser.js`,
**B** `builder.browser.js`, **I** `interactions.browser.js` (what a reader does), **H** `headings.browser.js` (same folder), **L** `lighthouse.mjs`
(same folder), **C** `compare.browser.js` (months, sorts and files), **P** page tests in `site/test/*.test.js`, **T** pipeline tests in `tests/`,
**V** `make validate`.

## Accessibility

| Standard | Check |
| --- | --- |
| WCAG 2.2 AA: no automated violation on any page, light and dark, 1440 and 390 px | A |
| Lighthouse accessibility score of at least 95 on every page | L |
| Every control is reached and used with the keyboard; focus always shows | S (Tab), B, H |
| Escape closes a panel and returns focus to the row that opened it | A |
| Meaning never by color alone: lines differ by dash, weight or marks; a chosen option is bold and boxed; shaded cells print their number | B for the eight line styles; the rest by hand |
| Every chart has a text description and a "Numbers in this chart" table (What moved: "All numbers") | by hand |
| On phones every control is at least 44 px tall | S, B |

## Usability

| Standard | Check |
| --- | --- |
| Clickable things look clickable without hovering: names are underlined, with a chart icon that stays beside the name's last word | S, B |
| A setting whose words are not enough has one line of help under the settings (`SETTING_HELP`) | by hand |
| The same control looks the same and sits in the same place on every page: what is shown, then rate, then dates | S for the dates; order by hand |
| Dates: one control (1 year, 5 years, Since 2019, All, From, To) above the first chart, the last line of the settings, five years at first | S |
| Settings take at most two rows, plus the dates, at 1440 px | S |
| Settings behind "More options" show when they are not at their default | S |
| Menu, page title and tab title agree; the three "By …" pages have their full name outside the menu; no old page name is left; no menu label takes more than two lines | P (`names.test.js`), S |
| No table appears on two pages | by hand |
| On Compare inflation measures, the PCE, CPI and producer price groups with their key rows are in view at 1440 x 900; search covers every measure | H, P |
| At 1440 x 900 the menu shows whole, theme button included | H |
| One main chart at a time: other views of the same data use a switch (Show), except charts meant to be compared with each other | by hand |
| In Change, the settings, the line above the table and the main rows are in view at 1440 x 900 | I |
| An open row never leaves the page scrolling sideways when the window narrows or a phone or tablet turns; the edge of a scrolling table is gray, not the blue of the chosen row | I |
| No empty panel; an inactive control has its reason beside it | S, I |
| While data load, the panel says "Loading …"; a file is asked for twice before "Could not load"; one index's title never stands over another's numbers | S, I |
| Every menu can go back to its first option; a choice is never undone silently | I |
| In By month, twelve whole months from 1280 px, also with a row chosen; the chosen row keeps its colors and shows its bar | I |
| Every dash has a reason, in the cell and in words | P; new tables by hand |
| A link restores the view; an old address or setting opens the same view; what a link names and the site lacks is said | S, B, I, P |

## Layout

| Standard | Check |
| --- | --- |
| At 360, 390, 768, 1024, 1280, 1440 and 1920 px: no sideways page scroll; no cut heading, column or control (a wide table scrolls in its own box) | S |
| The same in Chrome, Firefox and WebKit, Safari's engine | S, B |
| No two labels of a chart are alike, and none is cut, in every ready-made chart at every frequency | I, P |
| Chart labels do not collide | by hand |

## Numbers

| Standard | Check |
| --- | --- |
| A number computed in the browser equals the pipeline's | P |
| Numbers are rounded once, from eight decimals, half up | T (`test_rounding.py`), P |
| m/m has two decimals and every other rate one. Exceptions: contributions, breakevens and a share of spending below 1% have two; an index has the decimals its publisher prints | P; new series by hand |
| No signed zero | S, P |
| Measures compared with each other are for the same month, or each states its own | by hand |
| Every tolerance in `config/sources.yaml` says how it was chosen, and is never loosened to pass | T (`test_validate.py`) |

## Words

| Standard | Check |
| --- | --- |
| Facts only: no adjective, verdict or forecast in generated text | P for the fixed sentences; the rest by hand |
| Titles describe what is shown; the subtitle gives units and dates | by hand |
| Notes are short and explain the calculation, not the numbers | by hand |
| No file name or internal detail on a public page | S for file names; the rest by hand |

## Data

| Standard | Check |
| --- | --- |
| A series is shown only with a confirmed license and its credit in `config/sources.yaml` | V |
| A source that may be shown but not offered as a file (`download: false`) is in no CSV, no file the site serves and no raw release archive; a note beside the download says so | P, T |
| A quarterly or yearly source is drawn at its own dates; no month is filled in, and an empty month says how often it is published | P |
| Percent and index values are never on one chart, and a sort by a rate ranks inflation rates only, with a count of what it leaves out | P, C |
| A month still running is marked "to date", and a value to be revised "preliminary", wherever the value shows and in the file | P, C |
| "Download this view" holds the rows and values on show, in their order; no month or quarter where there is no value | P, C |
| Retrieval dates are in US Eastern time | T, C |
| No data from FRED | T |
| API keys never in code, config, logs or output | by hand, before each commit |

## Release steps

1. `make test`, `make validate`, `make site`, then the browser tests in all three engines, and L.
2. Pull request with the results; merge once they pass.
3. Deploy, then run A, B and I against the live address (`BASE=https://… node --test …`).
4. Look at the changed pages live, on a laptop and a phone width, light and dark.
