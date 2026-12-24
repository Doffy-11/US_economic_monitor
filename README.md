# US Economic Monitor

A free website that follows the US economy through three monitors: inflation, the labor market and real activity. It covers nearly 500 measures, taken directly from the institutions that publish them and updated as new data are released.

**[Open the site](https://doffy-11.github.io/US_economic_monitor/)** · By [Zo Andriantomanga](https://www.zoandriantomanga.com)

![Home page of the US Economic Monitor](docs/images/home.png)

## What you can do with it

- **Read the latest figures.** Each monitor opens with an overview and the date of every number.
- **Compare measures.** See them side by side, for any month or over time.
- **Look behind a number.** See which categories drive inflation, which industries add jobs and which components drive GDP growth.
- **Build a chart.** Combine up to eight series, share the link and download the data.
- **Try your own inflation measure.** Leave out any category of PCE inflation, or see the monthly pace that would bring inflation back to 2 percent.

## How the numbers are made

The site's own measures are arithmetic on published data. There are no models or forecasts of my own. Estimates made by others, such as the GDP nowcasts of the Atlanta Fed and the New York Fed, are shown as published, with credit.

- **Direct sources.** Data come from the publishers, not from an aggregator, and the original files are never edited.
- **Checks before publication.** Calculations are compared with official figures at every update. If a check fails, that monitor keeps its last good data.
- **Gaps stay gaps.** The October 2025 CPI was never published, so it is left blank and the page says why.
- **Revisions are recorded** in `data/validation/revisions.csv`.

The [Methods page](https://doffy-11.github.io/US_economic_monitor/methods/) explains each calculation, and [docs/METHODS.md](docs/METHODS.md) has the full detail.

## Reproduce the numbers

You need Python 3.12, but no API key.

```
git clone https://github.com/Doffy-11/US_economic_monitor.git
cd US_economic_monitor
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev]"
make raw         # download the original US government files and check that they are intact
make recompute   # rebuild the numbers and name anything that differs from the published ones
make test        # run the tests
```

Files from other publishers cannot be passed on, so their last published values are used. To download new data yourself, get free API keys from BLS and BEA, set `BLS_API_KEY` and `BEA_API_KEY`, and run `make update`. To see the site on your computer, run `make preview`, which needs Node 24.

## What is where

| Folder | Contents |
| --- | --- |
| `pipeline/` | Downloads the data, makes the calculations and checks them |
| `config/` | The list of series, with their sources and terms of use |
| `data/processed/` | The numbers shown on the site |
| `site/` | The website |
| `tests/` | The tests |
| `docs/` | Methods and design |

GitHub Actions runs the updates on release days and every weekday evening. New figures can appear a few hours after a release. The code was written with Claude Code, an AI coding tool, under my direction, and the results are checked against official figures as described above.

## Sources, terms and limits

Most data come from the Bureau of Labor Statistics, the Bureau of Economic Analysis, the Census Bureau, the Federal Reserve Board, the Treasury and the Federal Housing Finance Agency. Other series come from the Federal Reserve Banks, the University of Michigan and Indeed Hiring Lab, with credit and under their own terms. All are listed in [config/sources.yaml](config/sources.yaml). None of these institutions endorses this site.

This is not an official source. The median and trimmed-mean inflation rates are my own calculations and can differ from those of the Federal Reserve Banks.

The code is under the [MIT license](LICENSE), and the site's text and charts are under [CC BY 4.0](LICENSE-CONTENT.md). Data from other publishers keep their own terms.

## Contact and citation

Found an error? Please [open an issue](https://github.com/Doffy-11/US_economic_monitor/issues).

Andriantomanga, Zo. 2026. *US Economic Monitor*. https://doffy-11.github.io/US_economic_monitor/

This site is free and noncommercial. Views are my own and do not represent the Bank of Canada.
