// The GDP nowcasts page: the estimates of this quarter by day, and the last ones of past quarters (nowcast-view.js).
import * as Plot from "@observablehq/plot";
import { quarterLabel } from "./alternatives-view.js";
import { register } from "./csv.js";
import { el } from "./dom.js";
import * as fig from "./figure.js";
import { day, month, rate, shift, signed } from "./format.js";
import { dates, within } from "./ranges.js";
import { el as svg, onWidth, spread } from "./svg.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./nowcast-view.js";

const data = JSON.parse(document.getElementById("nowcast-data").textContent);
const byId = (id) => document.getElementById(id);
const quarters = view.choices(data);
const state = {
  show: url.get("nowcast-show", ["now", "past"], "now"),
  quarter: url.get("nowcast-quarter", quarters, data.quarter),
};
const NAMES = view.MODELS.map(([, name]) => name);
const all = view.past(data);
const pct = (v) => (v === null ? "not available" : `${rate(v, 1)}%`);

function drawNow() {
  const root = byId("nowcast-chart");
  const rows = view.byDay(data, state.quarter).map((r) => ({ ...r, date: new Date(`${r.day}T00:00:00Z`) }));
  const lines = NAMES.map((name, i) => ({
    name,
    look: fig.SERIES[i],
    points: rows
      .filter((r) => r.values[i] !== null)
      .map((r) => ({ date: r.date, day: r.day, value: r.values[i] })),
  })).filter((l) => l.points.length);
  const title = `Nowcasts of real GDP growth, ${quarterLabel(state.quarter)}`;
  root.querySelector(".figure-title").textContent = title;
  root.querySelector(".figure-unit").textContent =
    `Percent, q/q ann., ${day(rows[0].day)} to ${day(rows.at(-1).day)}.`;
  root.querySelector(".figure-legend").hidden = true;
  const width = Math.max(260, Math.floor(root.clientWidth));
  const values = lines.flatMap((l) => l.points.map((p) => p.value));
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const pad = (high - low || 1) * 0.06;
  const domain = [low < 0 ? low - pad : 0, high + pad];
  const span = [rows[0].date, rows.at(-1).date];
  const tick = (d) => rate(d, 1).replace(/\.0$/, "");
  const right = 100;
  const figure = Plot.plot({
    width,
    height: 380,
    marginLeft: 34,
    marginRight: right,
    marginTop: 20,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: title,
    x: { type: "utc", domain: span, label: null },
    y: { domain, label: null },
    marks: [
      fig.timeAxis13(span, month, width - right - 34),
      fig.grid(),
      fig.baseline(),
      fig.axisLeft(tick),
      low < 0 ? fig.reference([0]) : null,
      ...lines.flatMap((l) => [
        fig.line(l.points, { x: "date", y: "value" }, l.look),
        Plot.dot(l.points, { x: "date", y: "value", r: 2.5, fill: l.look.stroke }),
      ]),
      (index, { x, y }) => {
        const g = svg("g", { "font-size": fig.TEXT, "text-anchor": "start" });
        for (const s of spread(lines.map((l) => ({ name: l.name, at: y(l.points.at(-1).value) }))))
          g.append(svg("text", { x: x(span[1]) + 8, y: s.at, dy: "0.35em", fill: "var(--ink)" }, s.name));
        return g;
      },
    ],
  });
  byId("nowcast-chart-plot").replaceChildren(figure);
  // each day shows the estimates that stood on it: a model's last one up to then
  const stood = (r, i) => rows.findLast((x) => x.day <= r.day && x.values[i] !== null);
  const say = (r) =>
    `${day(r.day)}: ${NAMES.map((n, i) => {
      const e = stood(r, i);
      return e ? `${n} ${pct(e.values[i])}${e.day === r.day ? "" : ` (${day(e.day)})`}` : null;
    })
      .filter(Boolean)
      .join("; ")}`;
  const rest = `Latest: ${lines.map((l) => `${l.name} ${pct(l.points.at(-1).value)} (${day(l.points.at(-1).day)})`).join("; ")}`;
  fig.crosshair(figure, rows, say, root.querySelector(".chart-readout"), (r) => r.day, rest);
  fig.describe(
    byId("nowcast-chart-plot"),
    figure,
    `Line chart: ${title}. ${rest}.`,
    ["Day", ...NAMES.map((n) => `${n}, %`)],
    rows.map((r) => [day(r.day), ...r.values.map((v) => (v === null ? "–" : rate(v, 1)))]),
  );
  register("nowcast-chart", () => view.dayTable(data, state.quarter));
}

function drawPast(span) {
  const rows = all.filter((r) => within(span)(r.quarter));
  show("nowcast-chart", {
    kind: "lines",
    scale: "real",
    title: "Final nowcasts and BEA’s first estimate of real GDP growth",
    unit: "Percent, q/q ann.",
    names: [...NAMES, "BEA, first estimate"],
    short: [...NAMES, "BEA first"],
    suffix: "%",
    digits: 1,
    own: true,
    breaks: true,
    published: ["quarterly", "quarterly", "quarterly"],
    rhythm: "quarterly",
    quarterly: true,
    nameOf: (m) => quarterLabel(m),
    looks: [fig.SERIES[0], fig.SERIES[1], fig.SERIES[4]],
    csv: null,
    rows: monthsOf(rows).map((m) => {
      const r = rows.find((x) => x.quarter === m);
      return {
        month: m,
        values: r ? [...r.models.map((e) => e?.value ?? null), r.first.value] : [null, null, null],
      };
    }),
  });
  const cells = (e) =>
    e
      ? [
          el("td", { class: "num" }, rate(e.value, 1), el("span", { class: "qtag", text: day(e.day) })),
          el("td", { class: "num", text: e.gap === null ? "–" : signed(e.gap, 1) }),
        ]
      : [el("td", { class: "num", text: "–" }), el("td", { class: "num", text: "–" })];
  byId("nowcast-table").tBodies[0].replaceChildren(
    ...rows
      .toReversed()
      .map((r) =>
        el(
          "tr",
          {},
          el("th", { scope: "row", text: quarterLabel(r.quarter) }),
          el(
            "td",
            { class: "num" },
            r.first.value === null ? "–" : rate(r.first.value, 1),
            ...(r.first.day ? [el("span", { class: "qtag", text: day(r.first.day) })] : []),
          ),
          ...r.models.flatMap(cells),
        ),
      ),
  );
  register("nowcast-chart", () => view.pastTable(rows));
}
const monthsOf = (rows) => {
  const out = [];
  for (let m = rows[0]?.quarter; m && m <= rows.at(-1).quarter; m = shift(m, 3)) out.push(m);
  return out;
};

function draw(span) {
  const now = state.show === "now";
  byId("nowcast-settings").querySelector('[data-setting="quarter"]').hidden = !now || quarters.length < 2;
  url.set("nowcast-show", state.show, "now");
  url.set("nowcast-quarter", now ? state.quarter : data.quarter, data.quarter);
  byId("nowcast-dates").hidden = now;
  byId("nowcast-past").hidden = now;
  for (const p of document.querySelectorAll("#nowcasts .howto")) p.hidden = p.dataset.view !== state.show;
  sync(now ? [] : [`${quarterLabel(span.from)} to ${quarterLabel(span.to)}`]);
  if (now) drawNow();
  else drawPast(span);
}
const sync = toolbar("nowcast-settings", state, () => redraw());
const redraw = dates("nowcast-dates", "nowcast-range", draw, () => ({
  first: all[0].quarter,
  last: all.at(-1).quarter,
  quarterly: true,
}));
redraw();
onWidth(byId("nowcast-chart"), redraw);
