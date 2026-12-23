// Inflation expectations: three separate charts with one period.
import { CHARTS } from "./expect-view.js";
import { monthly } from "./bank-series.js";
import { dates, within } from "./ranges.js";
import { onWidth } from "./svg.js";
import { show } from "./time-figure.js";

const page = JSON.parse(document.getElementById("expect-data").textContent);
const byId = (id) => document.getElementById(id);
const bounds = () => ({ first: page.months[0], last: page.months.at(-1) });

function draw(span) {
  for (const c of CHARTS) {
    show(`expect-${c.id}`, {
      kind: "lines", title: c.title, unit: c.unit, names: c.names, short: c.short, digits: c.digits, suffix: "%", line: null,
      rows: monthly(page, c.ids).filter((r) => within(span)(r.month)),
      csv: { name: `inflation-expectations-${c.id}-${span.from}-to-${span.to}`, unit: c.csvUnit, source: page.rows[c.ids[0]].credit },
    });
    byId(`expect-${c.id}-builder`).href = `${page.base}chart-builder/?chart-series=${c.ids.map((id) => `${id}*val`).join(".")}&chart-range=${span.id}`;
  }
}

const redraw = dates("expect-dates", "expect-range", draw, bounds);
onWidth(byId("expect-households"), redraw);
