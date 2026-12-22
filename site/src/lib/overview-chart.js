// Overview: headline and core PCE y/y over five years, with the 2% line. Labels at line ends,
// the latest values in them; hover shows month and values.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("overview-data").textContent);
const holder = document.getElementById("overview-chart");
const rows = page.rows.map((r) => ({ ...r, date: new Date(`${r.month}-01T00:00:00Z`) }));

function draw() {
  const width = Math.max(260, Math.floor(holder.clientWidth));
  const latest = rows.at(-1);
  const items = [
    { ...fig.SERIES[0], key: "headline", label: `Headline PCE: ${rate(latest.headline)}%` },
    { ...fig.SERIES[1], key: "core", label: `Core PCE: ${rate(latest.core)}%` },
  ];
  const points = items.flatMap((s) => rows.filter((r) => r[s.key] !== null).map((r) => [r.date, r[s.key]]));
  const values = points.map(([, v]) => v);
  const dates = [rows[0].date, rows.at(-1).date];
  const say = (r) => `${month(r.month)}\nHeadline PCE: ${rate(r.headline)}%\nCore PCE: ${rate(r.core)}%`;
  const chart = Plot.plot({
    width, height: 360, marginLeft: 30, marginRight: 140, marginTop: 12, marginBottom: 28, style: fig.chartStyle,
    ariaLabel: "Headline and core PCE, y/y, last five years; the numbers are in the table above and the CSV files",
    x: { type: "utc", domain: dates, label: null },
    y: { domain: [Math.min(0, Math.floor(Math.min(...values))), Math.max(page.goal, Math.ceil(Math.max(...values)))], label: null },
    marks: [
      Plot.axisX({ ticks: "1 year", tickFormat: "%Y", tickSize: 0, fill: "var(--muted)", fontSize: 13 }),
      Plot.gridY({ ticks: 5, stroke: "var(--grid)", strokeOpacity: 1 }),
      Plot.axisY({ ticks: 5, tickSize: 0, fill: "var(--muted)", fontSize: 13, label: null }),
      fig.baseline(),
      fig.reference([page.goal]),
      Plot.text([page.goal], { y: (d) => d, frameAnchor: "right", textAnchor: "start", dx: 6, text: () => `${page.goal}%`, fill: "var(--muted)", fontSize: 13 }),
      ...items.map((s) => fig.line(rows, { x: "date", y: (r) => r[s.key] ?? NaN }, s)),
      fig.legend(items, points, items.map((s) => [latest.date, latest[s.key]]), 13, 8, true),
      Plot.ruleX(rows, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
      Plot.tip(rows, Plot.pointerX({ x: "date", y: "headline", title: say, fontSize: 13, fill: "var(--surface)", stroke: "var(--line)" })),
    ],
  });
  holder.replaceChildren(chart);
}
onWidth(holder, draw);
draw();
