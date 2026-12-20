# Notes written by hand

## My read

One optional note per section, in `pulse.md`, `moved.md`, `breadth.md` or `path.md`:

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

`YYYY-MM-DD-cpi.md` and `YYYY-MM-DD-pce.md`, one per release.
