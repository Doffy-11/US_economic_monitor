// Draws "What moved this month". One row per item: the range of its contributions over the
// prior 12 months, a tick at their average, and a dot for this month.
import * as Plot from "@observablehq/plot";
import { points } from "./format.js";
import * as text from "./moved.js";
import { setParam } from "./ranges.js";
import { el, onWidth, reports } from "./svg.js";
import * as feds from "./feds.js";

const page = JSON.parse(document.getElementById("moved-data").textContent);
const byId = (id) => document.getElementById(id);
const COLUMNS = 104;

function rangeChart(holder, readout, rows, width, color, sample = false) {
  const wide = width >= 560;
  const left = wide ? 264 : 4;
  const step = wide ? 27 : 43;
  const top = 34;
  const height = top + rows.length * step + 26;
  const spans = rows.filter((r) => !r.sum).flatMap((r) => [r.low, r.high, r.now, r.usual, 0]).filter((v) => v !== undefined);
  const pad = (Math.max(...spans) - Math.min(...spans)) * 0.03;
  const domain = [Math.min(...spans) - pad, Math.max(...spans) + pad];
  const body = (index, { x }) => {
    const layer = el("g");
    const head = { y: 12, "text-anchor": "end", fill: "var(--ink-2)" };
    layer.append(el("text", { ...head, x: width - 52 }, "This"), el("text", { ...head, x: width - 52, y: 25 }, "month"));
    layer.append(el("text", { ...head, x: width }, "Versus"), el("text", { ...head, x: width, y: 25 }, "average"));
    rows.forEach((r, i) => {
      const y = top + i * step + (wide ? step / 2 : step - 13);
      const solid = Boolean(r.marked);
      const strong = r.total || solid;
      const row = el("g", { class: "row" });
      row.append(el("rect", { x: 0, y: top + i * step, width, height: step, fill: "transparent" }));
      if (r.total) row.append(el("line", { x1: 0, x2: width, y1: top + step, y2: top + step, stroke: "var(--rule)" }));
      row.append(el("text", { x: 0, y: wide ? y : y - 17, dy: "0.35em", "text-anchor": "start", "font-size": 13, "font-weight": strong ? 600 : 400, fill: r.rest ? "var(--ink-2)" : "var(--ink)", stroke: "var(--paper)", "stroke-width": 4, "paint-order": "stroke" }, r.name));
      if (r.tag && r.full_name) row.lastChild.append(el("tspan", { dx: 7, fill: "var(--ink-2)", "font-size": 11, "font-weight": 400 }, r.tag));
      if (r.low !== undefined) row.append(el("line", { x1: x(r.low), x2: x(r.high), y1: y, y2: y, stroke: "var(--band)", "stroke-width": 8, "stroke-linecap": "butt" }));
      // A sum of many components has no comparable range: numbers only.
      if (!r.sum) row.append(el("line", { x1: x(r.usual), x2: x(r.usual), y1: y - 7, y2: y + 7, stroke: "var(--ink)", "stroke-width": 2 }));
      if (!r.sum) row.append(el("circle", { cx: x(r.now), cy: y, r: 5, fill: solid ? color : "var(--paper)", stroke: solid ? "var(--paper)" : color, "stroke-width": solid ? 1.5 : 2 }));
      const number = { y, dy: "0.35em", "text-anchor": "end", "font-size": 13, fill: "var(--ink)" };
      row.append(el("text", { ...number, x: width - 52 }, points(r.now)));
      row.append(el("text", { ...number, x: width, "font-weight": strong ? 600 : 400 }, points(r.gap, true)));
      reports(row, readout, text.readout(r));
      layer.append(row);
    });
    return layer;
  };
  const room = width - left - COLUMNS;
  holder.replaceChildren(Plot.plot({
    width, height: height + (sample ? 14 : 0), marginLeft: left, marginRight: COLUMNS, marginTop: top, marginBottom: sample ? 40 : 26,
    style: { background: "none", color: "var(--ink-2)", fontSize: "12px" },
    ariaLabel: "Contributions this month against the prior 12 months; every number is in the table below",
    x: { domain, label: sample ? "Percentage points" : null, labelAnchor: "center", labelArrow: "none", ticks: Math.max(3, Math.floor(room / 64)), tickSize: 0, tickFormat: (d) => String(Number(d.toFixed(2))).replace("-", "−") },
    marks: [
      sample ? null : Plot.gridX({ stroke: "var(--grid)", strokeOpacity: 1, ticks: Math.max(3, Math.floor(room / 64)) }),
      Plot.ruleX([0], { stroke: sample ? "var(--ref)" : "var(--axis)" }),
      sample ? (index, scales, values, d) => el("line", { x1: d.marginLeft, x2: d.width - d.marginRight, y1: d.height - d.marginBottom, y2: d.height - d.marginBottom, stroke: "var(--axis-line)" }) : null,
      body,
    ],
  }));
}

function fillTable(m) {
  const head = ["Component", "This month", "Average", "Versus average", "Lowest", "Highest"];
  const table = byId("moved-table");
  const line = (cells, tag, strong) => {
    const tr = document.createElement("tr");
    if (strong) tr.className = "core";
    cells.forEach((cell, i) => {
      const node = document.createElement(i && tag === "td" ? "td" : "th");
      if (!i || tag === "th") node.scope = tag === "th" ? "col" : "row";
      node.textContent = cell;
      tr.append(node);
    });
    return tr;
  };
  const cells = (r) => [r.full_name ?? r.name, points(r.now), points(r.usual), points(r.gap, true), points(r.low), points(r.high)];
  table.tHead.replaceChildren(line(head, "th"));
  table.tBodies[0].replaceChildren(
    line(cells(text.totalRow(m)), "td", true),
    ...m.groups.flatMap((g) => [line(cells(g), "td", true), ...m.components.filter((c) => c.tag === g.tag).map((c) => line(cells(c), "td"))]),
    line(cells({ ...m.other, name: "Not published separately" }), "td"),
  );
}

/* ---- Switches, kept in the address ---- */

const query = new URLSearchParams(location.search);
const state = {
  index: query.get("index") === "pce" ? "pce" : "cpi",
  basis: query.get("basis") === "headline" ? "headline" : "core",
  all: query.get("components") === "all",
};

function draw() {
  const m = page.measures[`${state.index}_${state.basis}`];
  const color = `var(--${state.basis})`;
  for (const b of document.querySelectorAll("#moved-switch button")) b.setAttribute("aria-pressed", String(state[b.name] === b.value));
  byId("groups-title").textContent = text.groupTitle(m);
  byId("components-title").textContent = text.componentTitle(m);
  for (const node of document.querySelectorAll(".moved-subtitle")) node.textContent = text.subtitle(m);
  for (const node of document.querySelectorAll(".moved-average")) node.textContent = text.averageNote(m, page.few);
  for (const node of document.querySelectorAll(".moved-source")) node.textContent = `${node.closest(".source")?.querySelector("b") ? m.attribution.replace(/^Source: /, "") : m.attribution}. `;
  byId("moved-rest").hidden = m.family !== "cpi";
  byId("moved-more").textContent = state.all ? "Show only the largest differences" : `Show all ${m.components.length} components`;
  const width = Math.floor(byId("groups-chart").clientWidth);
  rangeChart(byId("groups-chart"), byId("groups-readout"), [text.totalRow(m), ...m.groups], width, feds.on() ? "var(--s1)" : color, feds.on());
  rangeChart(byId("components-chart"), byId("components-readout"), text.componentRows(m, state.all), width, color);
  fillTable(m);
}

function save() {
  setParam("index", state.index, "cpi");
  setParam("basis", state.basis, "core");
  setParam("components", state.all ? "all" : "", "");
  draw();
}
for (const button of document.querySelectorAll("#moved-switch button")) {
  button.addEventListener("click", () => {
    state[button.name] = button.value;
    save();
  });
}
byId("moved-more").addEventListener("click", () => {
  state.all = !state.all;
  save();
});
onWidth(byId("groups-chart"), draw);
