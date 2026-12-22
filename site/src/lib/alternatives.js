// Alternative measures: the table with strips, "Make your own", and the shared measure panel.
// Every rate shown comes from the pipeline, except "Your measure", which uses the pipeline's
// own arithmetic on its inputs (lib/alternatives-view.js; tested against the pipeline).
import { register } from "./csv.js";
import { month, rate } from "./format.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as alt from "./alternatives-view.js";
import { RANGES, defaultRange, panel } from "./breakdown-view.js";
import { drawSeries } from "./series-panel.js";

const data = JSON.parse(document.getElementById("alt-data").textContent);
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const byId = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
};
const fmt = (v) => (v === null || v === undefined ? "–" : rate(v));
const svg = (tag, attrs) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};

const cats = new Map(data.categories.map((c) => [c.id, c]));
const kids = new Map();
for (const c of data.categories) if (c.parent && c.parent !== "1") kids.set(c.parent, [...(kids.get(c.parent) ?? []), c.id]);
const state = Object.fromEntries(Object.entries(alt.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
state.row = url.get("alt-row", (v) => alt.rows(data).some((r) => r.id === v), null);
state.range = url.get("alt-range", RANGES.map(([v]) => v), null);
state.outs = new Set((url.get("alt-out", (v) => /^[0-9x.]+$/.test(v ?? ""), "") || "").split(".").filter((id) => cats.has(id)));

const cache = new Map();
const load = (path) => {
  if (!cache.has(path)) cache.set(path, fetch(`${base}data/${path}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))));
  return cache.get(path);
};
let customData = null;
let history = null;

function save() {
  for (const [key, setting] of Object.entries(alt.SETTINGS)) url.set(setting.name, state[key], setting.fallback);
  url.set("alt-row", state.row ?? "", "");
  url.set("alt-range", state.range ?? "", "");
  url.set("alt-out", [...state.outs].join("."), "");
}

/** "Your measure", once its inputs are loaded; null when nothing is left out. */
function yours() {
  if (!state.outs.size) return null;
  if (!customData) {
    load("pce-custom.json").then((d) => { customData = d; draw(); });
    return { id: "yours", name: "Your measure", explain: "Loading…", rate: {}, group: "own", groupLabel: "Make your own", source: "" };
  }
  const c = alt.custom(customData, state.outs);
  const names = [...state.outs].map((id) => cats.get(id)?.name).filter(Boolean);
  return { id: "yours", name: "Your measure", explain: `PCE without ${names.join(", ").toLowerCase()}.`, rate: c.rate, group: "own", groupLabel: "Make your own",
    source: `Our calculation: Table 2.4.4U line ${c.base}${c.rest.length ? ` without lines ${c.rest.join(", ")}` : ""}, by spending share` };
}

function strip(r, domain, width) {
  const box = svg("svg", { width, height: 22, viewBox: `0 0 ${width} 22`, role: "img",
    "aria-label": `${r.name}: y/y ${fmt(r.rate.yy)}, 6m ann. ${fmt(r.rate["6m"])}, 3m ann. ${fmt(r.rate["3m"])}` });
  const x = (v) => 6 + ((v - domain[0]) / (domain[1] - domain[0])) * (width - 12);
  box.append(svg("line", { x1: 6, x2: width - 6, y1: 11, y2: 11, stroke: "var(--grid)" }));
  box.append(svg("line", { x1: x(data.goal), x2: x(data.goal), y1: 2, y2: 20, stroke: "var(--ref)" }));
  if (r.rate["3m"] != null) box.append(svg("rect", { x: x(r.rate["3m"]) - 4, y: 7, width: 8, height: 8, fill: "var(--surface)", stroke: "var(--s1)", "stroke-width": 1.5, transform: `rotate(45 ${x(r.rate["3m"])} 11)` }));
  if (r.rate["6m"] != null) box.append(svg("circle", { cx: x(r.rate["6m"]), cy: 11, r: 4.5, fill: "var(--surface)", stroke: "var(--s1)", "stroke-width": 1.5 }));
  if (r.rate.yy != null) box.append(svg("circle", { cx: x(r.rate.yy), cy: 11, r: 4.5, fill: "var(--s1)" }));
  return box;
}

/** Narrows the strips by however much the table overflows, so they stay in view with the
 * panel open and on phones; the measure column wraps to make room. */
function fitStrips(shown, core, domain, width) {
  const scroller = document.querySelector(".breakdown-scroll");
  const over = scroller.scrollWidth - scroller.clientWidth;
  if (over <= 0) return;
  const narrower = Math.max(72, width - over - 4);
  const byRow = new Map([...shown, core].filter(Boolean).map((r) => [r.id, r]));
  for (const tr of byId("alt-table").tBodies[0].rows) {
    const cell = tr.querySelector("td.stripcol");
    if (!cell) continue;
    const r = tr.classList.contains("yours-compare") ? core : byRow.get(tr.dataset.id);
    if (r) cell.replaceChildren(strip(r, domain, narrower));
  }
  scaleHead(domain, narrower);
}

/** The strip column's header: its scale, and the 2% line labelled where the strips draw it. */
function scaleHead(domain, width) {
  const box = svg("svg", { width, height: 16, viewBox: `0 0 ${width} 16`, "aria-hidden": "true", class: "strip-head" });
  const x = 6 + ((data.goal - domain[0]) / (domain[1] - domain[0])) * (width - 12);
  const label = svg("text", { x, y: 12, "text-anchor": "middle", fill: "var(--muted)", "font-size": 13 });
  label.textContent = `${data.goal}%`;
  box.append(label);
  byId("alt-scale").replaceChildren(document.createTextNode(alt.scaleLabel(domain)), box);
}

function draw() {
  save();
  sync();
  const mine = yours();
  const list = alt.rows(data);
  const shown = mine ? [...list, mine] : list;
  const domain = alt.stripDomain(data, mine ? [mine.rate.yy, mine.rate["6m"], mine.rate["3m"]] : []);
  const width = 220;
  const core = list.find((r) => r.id === "core");
  const ordered = state.order === "fastest" ? [...shown].sort((a, b) => (b.rate[state.rate] ?? -Infinity) - (a.rate[state.rate] ?? -Infinity)) : shown;
  const body = [];
  let group = null;
  for (const r of ordered) {
    if (state.order === "groups" && r.group !== group) {
      group = r.group;
      body.push(el("tr", { class: "group-row" }, el("th", { scope: "colgroup", colspan: "6", text: r.groupLabel })));
    }
    const name = el("th", { scope: "row", class: "cat" });
    const pick = el("button", { type: "button", class: "pick", text: r.name, "aria-pressed": String(state.row === r.id) });
    if (r.id !== "yours") pick.addEventListener("click", () => choose(r.id));
    else pick.disabled = true;
    name.append(el("div", { class: "measure" }, pick, el("span", { class: "explain", text: r.explain })));
    body.push(el("tr", { class: `${state.row === r.id ? "chosen " : ""}${r.id === "yours" ? "yours" : ""}`, "data-id": r.id }, name,
      el("td", { text: fmt(r.rate.yy) }), el("td", { class: "wide", text: fmt(r.rate["6m"]) }), el("td", { class: "wide", text: fmt(r.rate["3m"]) }),
      el("td", { class: "stripcol" }, strip(r, domain, width))));
    if (r.id === "yours" && core) {
      body.push(el("tr", { class: "yours-compare" }, el("th", { scope: "row", class: "cat" }, el("span", { class: "explain", text: "Core PCE, for comparison" })),
        el("td", { text: fmt(core.rate.yy) }), el("td", { class: "wide", text: fmt(core.rate["6m"]) }), el("td", { class: "wide", text: fmt(core.rate["3m"]) }),
        el("td", { class: "stripcol" }, strip(core, domain, width))));
    }
  }
  byId("alt-table").tBodies[0].replaceChildren(...body);
  scaleHead(domain, width);
  fitStrips(ordered, core, domain, width);
  byId("alt-count").textContent = `${shown.length} measures${state.outs.size ? `, including yours (${state.outs.size} left out)` : ""}.`;
  byId("alt-reading").textContent = alt.reading(data, state).join(" ");
  register("alt-view", () => alt.table(data, ordered, { release: data.release }));
  drawList();
  if (state.row) drawPanel();
}

/* ---- Make your own: a checklist of the PCE tree ---- */

const SHORTCUTS = [["73", "Food at home"], ["371", "Energy"], ["153", "Housing"], ["172", "Health care"], ["375", "Core goods"]];
function covered(id) {
  for (let c = cats.get(id); c && c.parent && c.parent !== "1"; c = cats.get(c.parent)) if (state.outs.has(c.parent)) return true;
  return false;
}
function toggle(id, on) {
  if (on) {
    state.outs.add(id);
    // leaving out a group leaves out everything in it: drop its parts from the list
    const drop = (k) => (kids.get(k) ?? []).forEach((c) => { state.outs.delete(c); drop(c); });
    drop(id);
  } else state.outs.delete(id);
  draw();
}
function drawList() {
  byId("alt-shortcuts").replaceChildren(...SHORTCUTS.map(([id, label]) => {
    const b = el("button", { type: "button", class: "secondary", "aria-pressed": String(state.outs.has(id)), text: label });
    b.addEventListener("click", () => toggle(id, !state.outs.has(id)));
    return b;
  }));
  const q = byId("alt-search").value.trim().toLowerCase();
  const rows = data.categories.filter((c) => (q ? c.name.toLowerCase().includes(q) : c.depth <= 3));
  byId("alt-list").replaceChildren(...rows.slice(0, 200).map((c) => {
    const box = el("input", { type: "checkbox", id: `out-${c.id}` });
    box.checked = state.outs.has(c.id) || covered(c.id);
    box.disabled = covered(c.id);
    box.addEventListener("change", () => toggle(c.id, box.checked));
    return el("div", { class: "own-item", style: `--level: ${q ? 0 : c.depth - 1}` }, box, el("label", { for: `out-${c.id}`, text: `${c.name} (${c.share === null ? "–" : c.share.toFixed(1)}%)` }));
  }));
}
byId("alt-search").addEventListener("input", drawList);
byId("alt-clear").addEventListener("click", () => {
  state.outs.clear();
  draw();
});
if (state.outs.size) byId("alt-own").open = true;

/* ---- The measure panel ---- */

const panelNode = byId("alt-detail");
const narrow = () => !window.matchMedia("(min-width: 88rem)").matches;
function choose(id) {
  state.row = id;
  panelNode.hidden = false;
  draw();
  if (narrow()) {
    panelNode.classList.add("overlay");
    byId("alt-detail-close").focus();
  }
}
byId("alt-detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  panelNode.hidden = true;
  panelNode.classList.remove("overlay");
  draw();
  document.querySelector(`#alt-table tr[data-id="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !panelNode.hidden && panelNode.classList.contains("overlay")) byId("alt-detail-close").click();
});
function drawPanel() {
  const row = alt.rows(data).find((r) => r.id === state.row);
  const range = state.range ?? defaultRange(state.rate);
  panelNode.hidden = false;
  byId("alt-detail-title").textContent = row.name;
  byId("alt-detail-explain").textContent = row.explain;
  const facts = [[alt.RATES[state.rate], `${fmt(row.rate[state.rate])}%`]];
  byId("alt-detail-facts").replaceChildren(...facts.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  for (const b of document.querySelectorAll("#alt-ranges button")) b.setAttribute("aria-pressed", String(b.value === range));
  byId("alt-detail-compare").value = state.compare;
  byId("alt-detail-source").textContent = `${row.source}.`;
  if (!history) {
    byId("alt-detail-readout").textContent = "Loading…";
    load("pce-alternatives-history.json").then((h) => { history = h; drawPanel(); });
    return;
  }
  const h = (id) => ({ months: history.months, ...history.rows[id] });
  const core = alt.rows(data).find((r) => r.id === "core");
  const other = state.compare === "core" && row.id !== "core" ? core : null;
  const model = panel(data, row, h(row.id), state, range, other, other ? h("core") : null);
  drawSeries(byId("alt-detail-chart"), byId("alt-detail-readout"), byId("alt-detail-key"), model);
}
for (const b of document.querySelectorAll("#alt-ranges button")) {
  b.addEventListener("click", () => {
    state.range = b.value === defaultRange(state.rate) ? null : b.value;
    save();
    drawPanel();
  });
}
byId("alt-detail-compare").addEventListener("change", (e) => {
  state.compare = e.target.value;
  save();
  drawPanel();
});

const sync = toolbar("alt-settings", state, () => draw());
byId("alt-copy").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(location.href);
    e.target.textContent = "Link copied";
  } catch {
    e.target.textContent = "Copy failed: use the address bar";
  }
  setTimeout(() => (e.target.textContent = "Copy link"), 2000);
});
if (state.row) {
  panelNode.hidden = false;
  if (narrow()) panelNode.classList.add("overlay");
}
draw();
let resizing = null;
window.addEventListener("resize", () => {
  clearTimeout(resizing);
  resizing = setTimeout(draw, 150);
});
