// Small multiples: one panel per gauge and index, 12-month rate and 3-month annualized rate.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";
import { panelName } from "./gauges.js";
import { rangeButtons, within } from "./ranges.js";
import { register } from "./csv.js";
import { gauges } from "./tables.js";
import { onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("gauges-data").textContent);
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const ITEMS = [{ ...fig.SERIES[0], key: "year", label: "12-month" }, { ...fig.SERIES[1], key: "short", label: "3-month" }];
const last = Object.values(page.series).map((s) => s.as_of).sort().at(-1);

const first = Object.values(page.series).map((s) => s.months[0][0]).sort()[0];

/** One key for the whole figure, above its panels, in place of a legend in every panel. */
function key(holder) {
  const svg = "http://www.w3.org/2000/svg";
  holder.replaceChildren(...ITEMS.map((item) => {
    const entry = document.createElement("span");
    const sample = document.createElementNS(svg, "svg");
    sample.setAttribute("width", "24");
    sample.setAttribute("height", "10");
    sample.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(svg, "line");
    for (const [k, v] of Object.entries({ x1: 0, x2: 24, y1: 5, y2: 5, stroke: item.stroke, "stroke-width": item.width, "stroke-dasharray": item.dash ?? "none" })) line.setAttribute(k, v);
    sample.append(line);
    entry.append(sample, ` ${item.label}${item.key === "short" ? ", annualized" : ""}`);
    return entry;
  }));
}
for (const holder of document.querySelectorAll("#gauges .figure-key")) key(holder);

function draw(span) {
  for (const group of document.querySelectorAll("[data-gauges]")) {
    const panels = [...group.querySelectorAll(".panel")];
    const ids = panels.map((p) => p.dataset.series);
    register(`gauges-${group.dataset.gauges}`, () => gauges(page.series, ids, span, group.dataset.gauges));
    const rows = Object.fromEntries(panels.map((p) => {
      const s = page.series[p.dataset.series];
      return [p.dataset.series, s.months.filter(([m]) => within(span)(m)).map(([m, short, year]) => ({ month: m, date: toDate(m), short, year }))];
    }));
    // One scale per row: CPI and PCE of the same measure compare by eye; rows differ.
    const domains = {};
    for (const panel of panels) {
      const part = page.series[panel.dataset.series].part;
      const values = rows[panel.dataset.series].flatMap((x) => [x.short, x.year]).filter((v) => v !== null);
      const [low, high] = domains[part] ?? [0, page.goal];
      domains[part] = [Math.min(low, Math.floor(Math.min(...values))), Math.max(high, Math.ceil(Math.max(...values)))];
    }
    const dates = [toDate(span.from), toDate(span.to)];
    for (const panel of panels) {
      const s = page.series[panel.dataset.series];
      const data = rows[panel.dataset.series];
      const end = data.findLast((r) => r.year !== null && r.short !== null) ?? data.at(-1);
      const readout = panel.querySelector(".readout");
      const say = (r) => `${month(r.month)}: 12-month ${rate(r.year)}, 3-month ${rate(r.short)}`;
      const figure = Plot.plot({
        width: Math.max(240, Math.floor(panel.clientWidth)), height: 200, marginLeft: 40, marginRight: 12, marginTop: 30, marginBottom: 24, style: fig.style,
        ariaLabel: `${panelName(s)}: 12-month and 3-month annualized rates; the numbers are in the CSV file`,
        x: { type: "utc", domain: dates, label: null },
        y: { domain: domains[s.part], label: null },
        marks: [
          fig.timeAxis(dates, month), fig.yAxis("Percent", (d) => rate(d).replace(/\.0$/, ""), 4), fig.axisLines(),
          fig.reference([page.goal]),
          domains[s.part][0] < 0 ? fig.reference([0]) : null,
          Plot.ruleX(data, Plot.pointerX({ x: "date", stroke: "var(--rule)" })),
          ...ITEMS.map((l) => fig.line(data, { x: "date", y: (r) => r[l.key] ?? NaN }, l)),
        ],
      });
      readout.textContent = say(end);
      figure.addEventListener("input", () => (readout.textContent = say(figure.value ?? end)));
      panel.querySelector(".plot").replaceChildren(figure);
    }
  }
}

onWidth(document.querySelector("#gauges .grid"), rangeButtons("gauges-ranges", "gauges-range", draw, () => ({ first, last })));
