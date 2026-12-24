// Overview: headline and core PCE y/y over the dates chosen, with the 2% line. Labels at line ends,
// the latest values in them; hover shows month and values.
import * as Plot from "@observablehq/plot";
import { register } from "./csv.js";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { dates as dateChoice, within } from "./ranges.js";
import { onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("overview-data").textContent);
const holder = document.getElementById("overview-chart");
const allRows = page.rows.map((r) => ({ ...r, date: new Date(`${r.month}-01T00:00:00Z`) }));

function draw(shown) {
  const rows = allRows.filter((r) => within(shown)(r.month));
  document.getElementById("overview-span").textContent =
    `${month(rows[0].month)} to ${month(rows.at(-1).month)}`;
  const width = Math.max(260, Math.floor(holder.clientWidth));
  const latest = rows.at(-1);
  // colors by role: core solid blue, headline dashed orange (docs/DESIGN.md)
  const items = [
    { ...fig.SERIES[0], key: "core", label: `Core PCE: ${rate(latest.core)}%` },
    { ...fig.SERIES[1], key: "headline", label: `Headline PCE: ${rate(latest.headline)}%` },
  ];
  const points = items.flatMap((s) => rows.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
  const values = points.map(([, v]) => v);
  const dates = [rows[0].date, rows.at(-1).date];
  const say = (r) => `${month(r.month)}: core PCE ${rate(r.core)}%, headline PCE ${rate(r.headline)}% (y/y)`;
  const chart = Plot.plot({
    width,
    height: 360,
    marginLeft: 30,
    marginRight: 140,
    marginTop: 12,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: "Line chart: core and headline PCE, y/y, monthly",
    x: { type: "utc", domain: dates, label: null },
    y: {
      domain: [
        Math.min(0, Math.floor(Math.min(...values))),
        Math.max(page.goal, Math.ceil(Math.max(...values))),
      ],
      label: null,
    },
    marks: [
      fig.timeAxis13(dates, month, width - 170),
      Plot.gridY({ ticks: 5, stroke: "var(--grid)", strokeOpacity: 1 }),
      Plot.axisY({ ticks: 5, tickSize: 0, fill: "var(--muted)", fontSize: fig.TEXT, label: null }),
      fig.baseline(),
      fig.reference([page.goal]),
      Plot.text([page.goal], {
        y: (d) => d,
        frameAnchor: "right",
        textAnchor: "start",
        dx: 6,
        text: () => `${page.goal}%`,
        fill: "var(--muted)",
        fontSize: fig.TEXT,
      }),
      ...items.map((s) => fig.line(rows, { x: "date", y: (r) => r[s.key] ?? NaN }, s)),
      fig.legend(
        items,
        points,
        items.map((s) => [latest.date, latest[s.key]]),
        fig.TEXT,
        8,
        true,
      ),
    ],
  });
  holder.replaceChildren(chart);
  register("overview-chart", () => ({
    name: `core-and-headline-pce-yy-${rows[0].month}-to-${latest.month}`,
    columns: ["month", "Core PCE, y/y, %", "Headline PCE, y/y, %", "source"],
    rows: rows.map((r) => [r.month, r.core, r.headline, page.source]),
  }));
  fig.crosshair(chart, rows, say, document.getElementById("overview-readout"));
  fig.describe(
    holder,
    chart,
    `Line chart of core and headline PCE inflation, y/y, monthly from ${month(rows[0].month)} to ${month(latest.month)}, with a horizontal line at ${page.goal}%. In ${month(latest.month)}, core PCE ${rate(latest.core)}%, headline PCE ${rate(latest.headline)}%.`,
    ["Month", "Core PCE, y/y %", "Headline PCE, y/y %"],
    rows.map((r) => [month(r.month), rate(r.core), rate(r.headline)]),
  );
}
const redraw = dateChoice("overview-dates", "overview-range", draw, () => ({
  first: allRows[0].month,
  last: allRows.at(-1).month,
}));
onWidth(holder, redraw);
redraw();
