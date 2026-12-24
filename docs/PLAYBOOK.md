# Playbook

What worked on the US Economic Monitor, what did not, and what to reuse for the next pages, such
as real activity and the labor market.

## What worked

- One topic per page, with the menu on the left and menu labels that say what is there.
- One main chart at a time with a switch, not many charts to scroll.
- Main figures first; details open with a click.
- Settings and dates above the chart, the same on every page.
- Names that open a chart look clickable.
- Titles describe the chart. No verdicts: the analysis is the author's to write.
- One short note under a chart, then the source; calculations and checks go in Method.
- Text that reads like a Federal Reserve publication (`docs/DESIGN.md`, Numbers and words).
- Short rate names: m/m, 3m ann., 6m ann., y/y, q/q ann.
- A 2% line as the reference.
- Look at what the best sites cover, match it, then add our own.
- Check the license before showing a series, and credit the source.
- The first page says what is tracked and which tools there are.
- Every setting is kept in the link.
- Every missing value says why.
- Each value shows its own month.

## What did not work

- Titles with a message, and text that sounds machine-written.
- Too many lines or charts on one page.
- The 2016–2019 "normal" average as the main reference.
- The same table on two pages.
- Vague page names such as "All measures".
- Long checks for small fixes.

## What to reuse

Paths are under `site/src/` unless they start with `pipeline/` or `config/`.

| Part | File | What must change for another topic |
| --- | --- | --- |
| Design: type, colors, spacing | `styles/tokens.css`, `styles/page.css` | Nothing |
| Menu and page names | `lib/topics.js` | One line for the page: name, address, menu group; a monitor gets a line in `MONITORS` once it has pages |
| Page template | `layouts/Page.astro`; `components/Parts.astro` is the shortest page to copy | The introduction, the settings, the chart, the source and the method note |
| Settings bar | `components/Toolbar.astro`, `lib/toolbar.js` | The list of settings; add their names to `lib/url.js` so that links keep them |
| Date control | `components/Dates.astro`, `lib/ranges.js` | Nothing for monthly data; the periods offered, if the topic needs others |
| Line and stacked charts | `components/TimeFigure.astro`, `lib/time-figure.js` | The series, their names, unit and decimals; the 2% line is for inflation only, so choose another reference or none |
| Tables that open, search and sort | `components/CompareTable.astro`, `lib/compare-settings.js` (`AltMeasures.astro` is the example) | A settings entry: columns, rates, colors, words; groups with their own units get headings in `HEADS`. Groups and key rows come with the data |
| Page with two views | `lib/two-views.js`, `lib/page-views.js`; `components/PricePage.astro` is the example | An entry in `VIEWS`, and the prefix of the page in `lib/topics.js` |
| A page that moves | `FORMER` in `lib/topics.js` | A rule for each former address: where it goes, and which settings change name |
| Nested breakdown | `components/Breakdown.astro`, `lib/breakdown.js`; `lib/breakdown-jobs.js` is the example for another unit | Columns, rates, orders, formats and words; the data files behind By month, Change and the panel |
| What moved | `components/Moved.astro`, `lib/moved-settings.js` | A settings entry: unit, words, sorting, room for the names |
| One chart with a switch | `components/LaborChart.astro`, `lib/labor-view.js`; `lib/activity-view.js` is the example for another monitor | One entry per choice: series, title, unit, note |
| Build a chart | `lib/builder-data.js`, `lib/builder-view.js` | Add the series, their groups, search words and valid rates (`addMonitor` adds a monitor from its files) |
| Downloads | `lib/csv.js` | Nothing in the file; line and stacked charts already give theirs, and a new table says which rows it holds |
| Number formats | `lib/format.js`, `lib/labels.js` | Decimals and labels for new units |
| Getting the data | `pipeline/fetch/bls.py`, `bea.py`, `external.py` | The series or tables in `config/sources.yaml`; a reader for any new kind of file |
| Rates | `pipeline/measures/rates.py` | It is written for CPI and PCE: reuse the arithmetic, or `measures/labor.py` for jobs, percentages, ratios and pay |
| Checks and export | `pipeline/validate/`, `pipeline/export/processed.py`, `pipeline/monitors/` | A check against a published number, and one function that writes the page's file |
| Licenses and credits | `config/sources.yaml` | One entry for each new source |
| Release dates | `config/release_calendar.yaml`, `lib/calendar.js`, `NextReleases.astro`, `SourceDates.astro` | The new releases, such as the jobs report and GDP: dates, name, link; the sources of each new page in `lib/source-dates.js` |

## Starting a new page

1. Decide first whether the topic joins this site or gets its own.
2. Look at what the best sites show on the topic. Choose the few measures that matter most, then
   what we can add.
3. Check the license of each series, and record it with its credit in `config/sources.yaml`.
4. Add the data: get it, calculate, compare it with a published number, write the page's file.
5. Add the page to `lib/topics.js`, copy the shortest page, and draw one main chart with a switch.
6. Add the dates, the download, a short note, the source and the method.
7. Look at the page on a desktop and a phone. Merge, deploy, and take one look live.
