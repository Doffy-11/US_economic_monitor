// Draws the home page's three small charts (HomeCharts.astro): a line each, in the style of the full charts.
// Zero is always in view, except for a level far from it (`scale` in format.js).
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, quarter, rate, scale } from "./format.js";
import { onWidth } from "./svg.js";

const NARROW = window.matchMedia("(max-width: 48rem)"); // one above the other: each about 140 px high in all

function draw(c) {
  const holder = document.getElementById(c.id);
  const rows = c.rows.map(([key, value]) => ({ key, value, date: new Date(`${key}-01T00:00:00Z`) }));
  const values = rows.map((r) => r.value).filter((v) => v !== null);
  const [low, high] =
    c.goal === null && Math.min(...values) > 0
      ? scale(values)
      : [Math.min(0, Math.floor(Math.min(...values))), Math.ceil(Math.max(...values))];
  const when = c.quarterly ? quarter : month;
  const width = Math.floor(holder.clientWidth);
  const ticks = NARROW.matches ? 2 : 3;
  const tick = (d) => rate(d).replace(/\.0$/, "");
  const chart = Plot.plot({
    width,
    height: NARROW.matches ? 84 : 150,
    marginLeft: 24,
    marginRight: c.goal === null ? 8 : 28,
    marginTop: 8,
    marginBottom: 22,
    style: fig.chartStyle,
    x: { type: "utc", domain: [rows[0].date, rows.at(-1).date], label: null },
    y: { domain: [low, high], label: null },
    marks: [
      fig.timeAxis13([rows[0].date, rows.at(-1).date], month, width),
      fig.grid(tick, ticks),
      fig.axisLeft(tick, ticks),
      fig.baseline(),
      ...(c.goal === null
        ? low < 0
          ? [fig.reference([0])]
          : []
        : [
            fig.reference([c.goal]),
            Plot.text([c.goal], {
              y: (d) => d,
              frameAnchor: "right",
              textAnchor: "start",
              dx: 6,
              text: () => `${c.goal}%`,
              fill: "var(--muted)",
              fontSize: fig.TEXT,
            }),
          ]),
      ...fig.line(rows, { x: "date", y: (r) => r.value ?? NaN }, fig.SERIES[0]),
    ],
  });
  const gaps = rows.filter((r) => r.value === null).map((r) => when(r.key));
  chart.setAttribute("role", "img");
  chart.setAttribute(
    "aria-label",
    `Line chart: ${c.title}, ${when(rows[0].key)} to ${when(rows.at(-1).key)}. Latest ${rate(values.at(-1))}%, lowest ${rate(Math.min(...values))}%, highest ${rate(Math.max(...values))}%.${c.goal === null ? "" : ` A horizontal line marks ${c.goal}%.`}${gaps.length ? ` Not available for ${gaps.join(", ")}.` : ""}`,
  );
  holder.replaceChildren(chart);
  fig.oneImage(chart);
}

for (const c of JSON.parse(document.getElementById("home-charts").textContent))
  onWidth(document.getElementById(c.id), () => draw(c));
