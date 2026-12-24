# Notes written by hand

## My read

One optional note per page, in a file named after the page's `id` in `site/src/lib/topics.js`: `pce.md`, `cpi.md`,
`expect.md`, `moved.md`, `breadth.md`, `path.md` or `alternatives.md` for Inflation; `labor.md`, `jobs.md`, `wages.md` and
the others for the Labor market; `activity.md`, `gdp.md`, `consumers.md` and the others for Real activity; `builder.md`
for Build a chart. The Inflation overview, Make your own measure, the Release calendar and Methods show no note.

```
---
date: 2026-12-10
---
Your text, in Markdown.
```

`date` is the date of the monitor's latest release (for Inflation and Build a chart, CPI or PCE, whichever came last). It is
under `released.latest` in `data/processed/release.json`, `labor/release.json` or `activity/release.json`. The note is hidden as soon as a newer
release arrives, until you rewrite it with the new date. Nothing in the code writes these files.
