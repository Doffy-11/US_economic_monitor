// Small multiples: one panel per gauge and index, 12-month rate and 3-month annualized rate.
import * as Plot from "@observablehq/plot";
import { month, rate } from "./format.js";
import { panelName } from "./gauges.js";
import { rangeButtons, start } from "./ranges.js";
import { el, onWidth, spread } from "./svg.js";
import * as feds from "./feds.js";

const page = JSON.parse(document.getElementById("gauges-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const style = { background: "none", color: "var(--ink)", fontSize: "12px" };
const LINES = [
  { key: "short", label: "3 mo", stroke: "var(--core-soft)", width: 1.5 },
  { key: "year", label: "12 mo", stroke: "var(--core)", width: 2.5 },
];
const last = Object.values(page.series).map((s) => s.as_of).sort().at(-1);

function draw(range) {
  const from = start(range, last);
  for (const group of document.querySelectorAll("[data-gauges]")) {
    const panels = [...group.querySelectorAll(".panel")];
    const rows = Object.fromEntries(panels.map((p) => {
      const s = page.series[p.dataset.series];
      return [p.dataset.series, s.months.filter(([m]) => m >= from).map(([m, short, year]) => ({ month: m, date: toDate(m), short, year }))];
    }));
    // One scale per row: CPI and PCE of the same measure compare by eye; rows differ.
    const domains = {};
    for (const panel of panels) {
      const part = page.series[panel.dataset.series].part;
      const values = rows[panel.dataset.series].flatMap((x) => [x.short, x.year]).filter((v) => v !== null);
      const [low, high] = domains[part] ?? [0, page.goal];
      domains[part] = [Math.min(low, Math.floor(Math.min(...values))), Math.max(high, Math.ceil(Math.max(...values)))];
    }
    const dates = [toDate(from > "0000-01" ? from : Object.values(rows).map((r) => r[0].month).sort()[0]), toDate(last)];
    const years = (dates[1] - dates[0]) / 31557600000;
    for (const panel of panels) {
      const s = page.series[panel.dataset.series];
      const data = rows[panel.dataset.series];
      const domain = domains[s.part];
      const end = data.findLast((r) => r.year !== null && r.short !== null) ?? data.at(-1);
      const readout = panel.querySelector(".readout");
      const say = (r) => `${month(r.month)}: 12 months ${rate(r.year)}, 3 months ${rate(r.short)}`;
      const labels = (index, { y }, values_, { width, marginRight }) => {
        const layer = el("g", { "text-anchor": "start" });
        const spots = LINES.filter((l) => end[l.key] !== null).map((l) => ({ at: y(end[l.key]), text: `${l.label} ${rate(end[l.key])}`, bold: l.key === "year" }));
        for (const p of spread(spots)) layer.append(el("text", { x: width - marginRight + 8, y: p.at, dy: "0.35em", fill: "var(--ink)", "font-weight": p.bold ? 600 : 400 }, p.text));
        return layer;
      };
      if (feds.on() && group.dataset.gauges === "trimmed") {
        const items = [{ ...feds.SERIES[0], key: "year", label: "12-month" }, { ...feds.SERIES[1], key: "short", label: "3-month" }];
        const pts = items.flatMap((l) => data.filter((r) => r[l.key] !== null).map((r) => [r.date, r[l.key]]));
        const figure = Plot.plot({
          width: Math.max(240, Math.floor(panel.clientWidth)), height: 200, marginLeft: 40, marginRight: 116, marginTop: 30, marginBottom: 24, style,
          ariaLabel: `${panelName(s)}: 12-month and 3-month annualized rates; the numbers are in the CSV file`,
          x: { type: "utc", domain: dates, label: null },
          y: { domain, label: null },
          marks: [
            Plot.axisX({ ticks: years < 2 ? "6 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y", tickSize: 0, fill: "var(--ink-2)", fontSize: 11 }),
            feds.yAxis("Percent", (d) => rate(d).replace(/\.0$/, ""), 4),
            feds.axisLines(),
            feds.reference([page.goal]),
            Plot.ruleX(data, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
            ...items.map((l) => feds.line(data, { x: "date", y: (r) => r[l.key] ?? NaN }, l)),
            feds.legend(items, pts, items.map((l) => [end.date, end[l.key]])),
          ],
        });
        readout.textContent = say(end);
        figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? end)));
        panel.querySelector(".plot").replaceChildren(figure);
        continue;
      }
      const figure = Plot.plot({
        width: Math.max(240, Math.floor(panel.clientWidth)), height: 180, marginLeft: 36, marginRight: 76, marginTop: 10, marginBottom: 24, style,
        ariaLabel: `${panelName(s)}: 12-month and 3-month annualized rates; the numbers are in the CSV file`,
        x: { type: "utc", domain: dates, label: null, tickSize: 0, ticks: years < 2 ? "6 months" : years < 9 ? "2 years" : "5 years", tickFormat: years < 2 ? (d) => month(d.toISOString().slice(0, 7)) : "%Y" },
        y: { domain, label: null, ticks: 4, tickSize: 0, tickFormat: (d) => `${rate(d).replace(/\.0$/, "")}%` },
        marks: [
          Plot.gridY({ stroke: "var(--grid)", strokeOpacity: 1, ticks: 4 }),
          domain[0] < 0 ? Plot.ruleY([0], { stroke: "var(--axis)" }) : null,
          Plot.ruleY([page.goal], { stroke: "var(--ink-2)", strokeDasharray: "6 4", strokeWidth: 1.25 }),
          Plot.ruleX(data, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
          ...LINES.map((l) => Plot.lineY(data, { x: "date", y: (r) => r[l.key] ?? NaN, stroke: l.stroke, strokeWidth: l.width, strokeLinejoin: "round" })),
          labels,
        ],
      });
      readout.textContent = say(end);
      figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? end)));
      panel.querySelector(".plot").replaceChildren(figure);
    }
  }
}

onWidth(document.querySelector("#gauges .grid"), rangeButtons("gauges-ranges", "gauges", draw));
