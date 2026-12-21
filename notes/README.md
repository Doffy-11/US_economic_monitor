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
Front matter is optional: `title`, and `date` and `author` (the date must match the file name;
the author defaults to `author` in `config/page.yaml`):

```
---
title: December 2026 CPI
date: 2027-01-13
author: Zo Andriantomanga
---
Your text, in Markdown.
```

A note appears only once it has text and its date has been reached by the data on the page, so a
template can be prepared ahead of a release.
