// The GDP page: its switch, the stacked bars, the table of components and its panel (gdp-view.js has the rules).
import { quarterLabel } from "./alternatives-view.js";
import { el } from "./dom.js";
import { rate, signed } from "./format.js";
import { nameWithIcon } from "./icons.js";
import { getData } from "./load.js";
import { DEFAULT_RANGE, dateControl, dates, span as spanOf, valid, within } from "./ranges.js";
import { drawSeries } from "./series-panel.js";
import { register } from "./csv.js";
import { onWidth } from "./svg.js";
import {
  fitBox,
  fitMonths,
  placePanel,
  refitPanel,
  showFailed,
  showLoading,
  watchBox,
  wide,
} from "./table-ui.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./gdp-view.js";

const data = JSON.parse(document.getElementById("gdp-data").textContent);
const byId = (id) => document.getElementById(id);
const state = Object.fromEntries(
  Object.entries(view.SETTINGS).map(([k, s]) => [k, url.get(s.name, Object.keys(s.options), s.fallback)]),
);
const isQuarter = (v) => data.quarters.includes(v);
const LAST = data.quarters.at(-1);
state.quarter = url.get("gdp-quarter", isQuarter, LAST);
state.to = url.get("gdp-to", isQuarter, LAST);
state.row =
  Number(url.get("gdp-row", (v) => /^\d{1,2}$/.test(v ?? "") && data.lines.includes(Number(v)), "")) || null;
state.figure = url.get("gdp-figure", Object.keys(view.FIGURES), "q");
state.range = url.get("gdp-dates", valid, DEFAULT_RANGE);
let gdp = null; // every component by quarter, loaded when the table is first asked for
let color = null;

function draw(span) {
  const parts = state.show === "contributions";
  for (const [k, s] of Object.entries(view.SETTINGS)) {
    const on = !s.when || s.when(state);
    byId("gdp-settings").querySelector(`[data-setting="${k}"]`).hidden = !on;
    url.set(s.name, on ? state[k] : s.fallback, s.fallback);
  }
  const quarters = state.view === "quarters";
  byId("gdp-settings").querySelector('[data-setting="quarter"]').hidden = parts || quarters;
  byId("gdp-settings").querySelector('[data-setting="to"]').hidden = parts || !quarters;
  url.set("gdp-quarter", !parts && !quarters ? state.quarter : LAST, LAST);
  url.set("gdp-to", !parts && quarters ? state.to : LAST, LAST);
  byId("gdp-range").hidden = !parts;
  byId("gdp-parts").hidden = !parts;
  byId("gdp-components").hidden = parts;
  for (const p of document.querySelectorAll("#gdp .howto"))
    p.hidden = p.dataset.view !== (parts ? "contributions" : state.view);
  sync(parts ? [`${quarterLabel(span.from)} to ${quarterLabel(span.to)}`] : []);
  if (parts) {
    byId("gdp-detail").hidden = true;
    drawParts(span);
  } else drawTable();
}

function drawParts(span) {
  const list = data.splits[state.split];
  const names = list.map((p) => p.name);
  show("gdp-chart", {
    kind: "stack",
    quarterly: true,
    title: "Contributions to real GDP growth, q/q ann.",
    unit: "Percentage points; real GDP in percent",
    names,
    line: "Real GDP",
    lineUnit: "%",
    nameOf: (m) => quarterLabel(m),
    write: (v, i) => (i === undefined ? `${rate(v, 1)}%` : `${signed(v, 2)} pp`),
    cell: (v) => signed(v, 2),
    lineCell: (v) => rate(v, 1),
    rows: data.quarters
      .map((q, i) => ({ month: q, values: list.map((p) => p.values[i]), line: data.growth[i] }))
      .filter((r) => within(span)(r.month)),
    csv: {
      name: `gdp-contributions-${state.split}-${span.from}-to-${span.to}`,
      unit: "pp",
      source: data.source,
    },
  });
}

/* ---- By component ---- */

function load(then, holder) {
  if (gdp) return true;
  showLoading(holder, "the components");
  getData("gdp.json").then(
    (g) => {
      gdp = g;
      color = view.colors(g);
      then();
    },
    () => showFailed(holder, then, "the components"),
  );
  return false;
}

function drawTable() {
  const box = byId("gdp-table").closest(".breakdown-scroll");
  if (!load(redraw, byId("gdp-count"))) return;
  const quarters = state.view === "quarters";
  const period = quarters ? view.period(gdp, state.to) : [state.quarter];
  const table = byId("gdp-table");
  table.classList.toggle("months", quarters);
  byId("gdp-title").textContent = quarters
    ? `GDP by component, ${view.FIGURES[state.rate][0] === "C" ? "contribution to GDP growth" : view.FIGURES[state.rate]}`
    : `GDP by component, ${quarterLabel(state.quarter)}`;
  byId("gdp-subtitle").textContent = quarters
    ? `${state.rate === "c" ? "Percentage points; real GDP in percent" : "Percent"}, ${quarterLabel(period[0])} to ${quarterLabel(period.at(-1))}.`
    : "Inflation-adjusted, percent; contributions in percentage points.";
  byId("gdp-legend").hidden = !(quarters && state.color === "on");
  const heads = quarters
    ? period.map((q) =>
        el("th", { scope: "col", class: "num month", text: quarterLabel(q).replace(" 20", " ") }),
      )
    : view.COLUMNS.map(([k, text, title]) =>
        el("th", { scope: "col", class: `num${k === "before" || k === "y" ? " wide" : ""}`, title, text }),
      );
  table.tHead.replaceChildren(
    el("tr", {}, el("th", { scope: "col", class: "cat", text: "Component" }), ...heads),
  );
  const dash = (r, k) => el("span", { title: view.why(r, k), text: "–" });
  const rows = quarters ? gdp.rows : view.oneQuarter(gdp, gdp.quarters.indexOf(state.quarter));
  table.tBodies[0].replaceChildren(
    ...rows.map((r) => {
      const pick = el(
        "button",
        { type: "button", class: "pick", "aria-pressed": String(state.row === r.line) },
        nameWithIcon(r.name),
      );
      pick.addEventListener("click", () => choose(r.line));
      const cells = quarters
        ? period.map((q) => {
            const v = r[state.rate][gdp.quarters.indexOf(q)];
            return el(
              "td",
              {
                class: `num month${state.color === "on" ? ` tone-${color(r, state.rate, v) || "none"}` : ""}`,
              },
              v === null ? dash(r, state.rate) : view.cell(r, state.rate, v),
            );
          })
        : view.COLUMNS.map(([k]) =>
            el(
              "td",
              { class: `num${k === "before" || k === "y" ? " wide" : ""}` },
              r[k] === null ? dash(r, k) : view.cell(r, k === "before" ? "c" : k, r[k]),
            ),
          );
      return el(
        "tr",
        {
          "data-line": String(r.line),
          class: `${state.row === r.line ? "chosen " : ""}level-${Math.min(r.depth, 3)}`,
        },
        el(
          "th",
          { scope: "row", class: "cat" },
          el("div", { class: "cat-inner", style: `--level: ${r.depth}` }, pick),
        ),
        ...cells,
      );
    }),
  );
  fitMonths(table, quarters);
  fitBox(box);
  box.scrollLeft = quarters ? box.scrollWidth : 0;
  const none = quarters && state.rate === "c" ? [] : gdp.rows.filter((r) => r.signs);
  byId("gdp-missing").textContent = none.length
    ? `Growth rates are not calculated for ${none
        .map((r) => r.name)
        .join(" and ")
        .replace("and Net", "and net")
        .replace(/^[A-Z]/, (c) => c.toLowerCase())}, whose levels can be negative.`
    : "";
  byId("gdp-count").textContent = `${gdp.rows.length} rows.`;
  register("gdp-view", () => view.table(gdp, state, period));
  if (state.row) drawPanel();
}

const panel = byId("gdp-detail");
function choose(line) {
  state.row = line;
  redraw();
  placePanel(panel, state.view === "quarters");
  if (!wide() || state.view === "quarters") byId("gdp-detail-close").focus();
}
byId("gdp-detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  panel.hidden = true;
  url.set("gdp-row", "", "");
  redraw();
  document.querySelector(`#gdp-table tr[data-line="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panel.hidden) byId("gdp-detail-close").click();
});
let bounds = null;
function drawPanel() {
  const r = gdp.rows.find((x) => x.line === state.row);
  const figure = r.signs ? "c" : state.figure; // no growth rate
  const at = state.view === "quarters" ? state.to : state.quarter;
  const now = view.oneQuarter(gdp, gdp.quarters.indexOf(at)).find((x) => x.line === r.line);
  panel.hidden = false;
  byId("gdp-detail-title").textContent = r.long;
  byId("gdp-detail-facts").replaceChildren(
    el("dt", { text: "Quarter" }),
    el("dd", { text: quarterLabel(at) }),
    ...[
      ["q", "q/q ann.", now.q],
      ["c", r.line === 1 ? "Growth, as published by BEA" : "Contribution", now.c],
      ["c", r.line === 1 ? "Previous quarter" : "Contribution, previous quarter", now.before],
      ["y", "y/y", now.y],
    ].flatMap(([k, name, v]) =>
      r.signs && k !== "c" ? [] : [el("dt", { text: name }), el("dd", { text: view.text(r, k, v) })],
    ),
  );
  const select = byId("gdp-detail-figure");
  for (const o of select.options)
    o.hidden = o.disabled = (r.signs && o.value !== "c") || (r.line === 1 && o.value === "c");
  const k = r.line === 1 && figure === "c" ? "q" : figure;
  select.value = k;
  url.set("gdp-row", String(r.line), "");
  url.set("gdp-figure", state.figure, "q");
  url.set("gdp-dates", state.range, DEFAULT_RANGE);
  const points = gdp.quarters.map((q, i) => ({ month: q, value: r[k][i] })).filter((p) => p.value !== null);
  bounds = { first: points[0].month, last: points.at(-1).month, quarterly: true };
  const shown = spanOf(state.range, bounds.first, bounds.last);
  showDates(shown);
  const goal = r.line === 1 && k === "y" ? data.goal : null;
  byId("gdp-detail-note").hidden = !goal;
  byId("gdp-detail-source").textContent = view.source(gdp, r);
  drawSeries(byId("gdp-detail-chart"), byId("gdp-detail-key"), {
    title: `${r.long}: ${view.FIGURES[k]}`,
    label: view.FIGURES[k],
    kind: "line",
    unit: k === "c" ? " pp" : "%",
    write: (v) => view.cell(r, k, v),
    when: quarterLabel,
    reference: goal?.value ?? null,
    referenceLabel: goal ? `${rate(goal.value)}%` : "",
    from: shown.from,
    points: points.filter((p) => within(shown)(p.month)),
    compare: null,
  });
}
const showDates = dateControl(
  "gdp-panel-dates",
  () => bounds,
  (value) => {
    state.range = value;
    drawPanel();
  },
);
byId("gdp-detail-figure").addEventListener("change", (e) => {
  state.figure = e.target.value;
  drawPanel();
});

const sync = toolbar("gdp-settings", state, () => {
  if (state.row && state.show === "components") placePanel(panel, state.view === "quarters", false);
  redraw();
});
const redraw = dates("gdp-range", "gdp-range", draw, () => ({
  first: data.quarters[0],
  last: LAST,
  quarterly: true,
}));
if (state.row && state.show === "components") placePanel(panel, state.view === "quarters");
redraw();
onWidth(byId("gdp-chart"), () => (state.show === "contributions" ? redraw() : null));
watchBox(byId("gdp-table").closest(".breakdown-scroll"), () => {
  if (state.show !== "components" || !gdp) return;
  fitMonths(byId("gdp-table"), state.view === "quarters");
  refitPanel(panel, state.view === "quarters", () => (state.row ? drawPanel() : null));
});
