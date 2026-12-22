// Alternative measures: the sortable table, "Make your own", and the shared measure panel.
// Every rate shown comes from the pipeline, except "Your measure", which uses the pipeline's
// own arithmetic on its inputs (lib/alternatives-view.js; tested against the pipeline).
import { register } from "./csv.js";
import { rate } from "./format.js";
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
const KEYS = Object.keys(alt.RATES);

const cats = new Map(data.categories.map((c) => [c.id, c]));
const kids = new Map();
for (const c of data.categories) if (c.parent && c.parent !== "1") kids.set(c.parent, [...(kids.get(c.parent) ?? []), c.id]);
const state = Object.fromEntries(Object.entries(alt.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]));
state.row = url.get("alt-row", (v) => alt.rows(data).some((r) => r.id === v), null);
state.range = url.get("alt-range", RANGES.map(([v]) => v), null);
state.outs = new Set((url.get("alt-out", (v) => /^[0-9.]+$/.test(v ?? ""), "") || "").split(".").filter((id) => cats.has(id)));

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

/* ---- The table: grouped as published, or sorted by a column ---- */

function draw() {
  save();
  const shown = alt.sorted(data, state.sort);
  const body = [];
  let group = null;
  for (const r of shown) {
    if (state.sort === "groups" && r.group !== group) {
      group = r.group;
      body.push(el("tr", { class: "group-row" }, el("th", { scope: "colgroup", colspan: String(KEYS.length + 1), text: r.groupLabel })));
    }
    const pick = el("button", { type: "button", class: "pick", text: r.name, "aria-pressed": String(state.row === r.id) });
    pick.addEventListener("click", () => choose(r.id));
    const name = el("th", { scope: "row", class: "cat" }, el("div", { class: "measure" }, pick, el("span", { class: "explain", text: r.explain })));
    body.push(el("tr", { class: state.row === r.id ? "chosen" : "", "data-id": r.id }, name,
      ...KEYS.map((k) => el("td", { class: `num${k === "mm" ? " wide" : ""}${k === state.sort ? " sorted" : ""}`, text: fmt(r.rate[k]) }))));
  }
  byId("alt-table").tBodies[0].replaceChildren(...body);
  for (const th of byId("alt-table").tHead.querySelectorAll("th[aria-sort]")) {
    th.setAttribute("aria-sort", th.querySelector("button").value === state.sort ? "descending" : "none");
  }
  byId("alt-grouped").hidden = state.sort === "groups";
  byId("alt-count").textContent = `${shown.length} measures${state.sort === "groups" ? "" : `, fastest ${alt.RATES[state.sort]} first`}.`;
  register("alt-view", () => alt.table(data, shown, { release: data.release }));
  drawOwn();
  if (state.row) drawPanel();
}
for (const b of byId("alt-table").tHead.querySelectorAll("button.sort")) {
  b.addEventListener("click", () => {
    state.sort = state.sort === b.value ? "groups" : b.value;
    draw();
  });
}
byId("alt-grouped").addEventListener("click", () => {
  state.sort = "groups";
  draw();
});

/* ---- Make your own: the result at four rates above a checklist of the PCE tree ---- */

const SHORTCUTS = ["73", "371", "153", "172", "375"];
const ownOpen = new Set(["374"]); // main groups, with core's three parts
const ticked = (id) => state.outs.has(id);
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
function resultRows() {
  const core = alt.rows(data).find((r) => r.id === "core");
  const row = (name, values, cls = "") => el("tr", { class: cls }, el("th", { scope: "row", class: "cat", text: name }), ...KEYS.map((k) => el("td", { class: "num", text: fmt(values[k]) })));
  if (!state.outs.size) return [row("Your measure: nothing left out yet", {}, "yours"), row(core.name, core.rate)];
  if (!customData) {
    load("pce-custom.json").then((d) => { customData = d; drawOwn(); });
    return [row("Your measure (loading)", {}, "yours"), row(core.name, core.rate)];
  }
  return [row("Your measure", alt.custom(customData, state.outs).rate, "yours"), row(core.name, core.rate)];
}
function item(c, level, searching) {
  const hasKids = kids.has(c.id);
  const parts = [];
  if (hasKids && !searching) {
    const isOpen = ownOpen.has(c.id);
    const twisty = el("button", { type: "button", class: "twisty", "aria-expanded": String(isOpen), "aria-label": `${isOpen ? "Close" : "Open"} ${c.name}`, text: isOpen ? "▾" : "▸" });
    twisty.addEventListener("click", () => {
      if (ownOpen.has(c.id)) ownOpen.delete(c.id);
      else ownOpen.add(c.id);
      drawOwn();
    });
    parts.push(twisty);
  } else parts.push(el("span", { class: "twisty-space" }));
  // our own row (core services excluding housing) has no BEA line to leave out: choose its parts
  if (c.id === "xh") parts.push(el("span", { class: "own-label", text: c.name }));
  else {
    const box = el("input", { type: "checkbox", id: `out-${c.id}` });
    box.checked = ticked(c.id) || covered(c.id);
    box.disabled = covered(c.id);
    box.addEventListener("change", () => toggle(c.id, box.checked));
    parts.push(box, el("label", { for: `out-${c.id}`, text: `${c.name} (${c.share === null ? "–" : c.share.toFixed(1)}%)` }));
  }
  return el("div", { class: "own-item", style: `--level: ${level}` }, ...parts);
}
function drawOwn() {
  byId("alt-result-rows").replaceChildren(...resultRows());
  byId("alt-shortcuts").replaceChildren(...SHORTCUTS.map((id) => {
    const b = el("button", { type: "button", class: "secondary", "aria-pressed": String(ticked(id)), text: cats.get(id).name });
    b.addEventListener("click", () => toggle(id, !ticked(id)));
    return b;
  }));
  const q = byId("alt-search").value.trim().toLowerCase();
  const list = [];
  if (q) {
    for (const c of data.categories) if (c.name.toLowerCase().includes(q) || (c.bea ?? "").toLowerCase().includes(q)) list.push(item(c, 0, true));
  } else {
    const walk = (c, level) => {
      list.push(item(c, level, false));
      if (ownOpen.has(c.id)) (kids.get(c.id) ?? []).forEach((k) => walk(cats.get(k), level + 1));
    };
    data.categories.filter((c) => c.depth === 1).forEach((c) => walk(c, 0));
  }
  byId("alt-list").replaceChildren(...list.slice(0, 200));
}
byId("alt-search").addEventListener("input", drawOwn);
byId("alt-clear").addEventListener("click", () => {
  state.outs.clear();
  draw();
});
if (state.outs.size) byId("alt-own").open = true;

/* ---- The measure panel: the rate is chosen here ---- */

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
  // all four rates here, so phones (which hide m/m in the table) still see it
  byId("alt-detail-facts").replaceChildren(...KEYS.flatMap((k) => [el("dt", { text: alt.RATES[k] }), el("dd", { text: `${fmt(row.rate[k])}%` })]));
  for (const b of document.querySelectorAll("#alt-rates button")) b.setAttribute("aria-pressed", String(b.value === state.rate));
  for (const b of document.querySelectorAll("#alt-ranges button")) b.setAttribute("aria-pressed", String(b.value === range));
  byId("alt-detail-compare").value = state.compare;
  byId("alt-detail-source").textContent = `${row.source}.`;
  if (!history) {
    byId("alt-detail-chart").textContent = "Loading…";
    load("pce-alternatives-history.json").then((h) => { history = h; drawPanel(); });
    return;
  }
  const h = (id) => ({ months: history.months, ...history.rows[id] });
  const core = alt.rows(data).find((r) => r.id === "core");
  const other = state.compare === "core" && row.id !== "core" ? core : null;
  const model = panel(data, row, h(row.id), state, range, other, other ? h("core") : null);
  drawSeries(byId("alt-detail-chart"), byId("alt-detail-key"), model);
}
for (const b of document.querySelectorAll("#alt-rates button")) {
  b.addEventListener("click", () => {
    state.rate = b.value;
    state.range = null;
    save();
    drawPanel();
  });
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
