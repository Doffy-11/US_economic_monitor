# Notes written by hand

## My read

One optional note per section, in `pulse.md`, `moved.md`, `breadth.md`, `path.md` or `gauges.md`:

```
---
date: 2026-12-10
---
Your text, in Markdown.
```

`date` is the date of the latest release on the page, CPI or PCE, whichever came last. It is in
`data/processed/release.json` under `released.latest`. The note is hidden as soon as a newer
release arrives, until you rewrite it with the new date. Nothing in the code writes these files.

## Release notes

`release-YYYY-MM-DD.md`, one per release, dated by its file name. The newest is shown at the top
of the page with your name and that date; earlier ones are listed below it, each on its own page.
An optional `title` goes in the front matter:

```
---
title: November CPI
---
Your text, in Markdown.
```

`release-2026-12-10.md` is a placeholder: replace its text before publishing.
