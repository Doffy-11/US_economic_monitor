// Alternative measures: the sortable table, "Make your own", and the shared measure panel.
// Every rate shown comes from the pipeline, except "Your measure", which uses the pipeline's
// own arithmetic on its inputs (lib/alternatives-view.js; tested against the pipeline).
import { register } from "./csv.js";
import { month, rateOf, shortMonth } from "./format.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as alt from "./alternatives-view.js";
import { RANGES, defaultRange, monthRange, panel } from "./breakdown-view.js";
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
const fmt = (v, k = "yy") => rateOf(k, v);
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

/* ---- The table: Rates for one month, or By month; grouped, by latest release, or by a column ---- */

const isMonth = (v) => data.all_months.includes(v);
state.month = url.get("alt-month", isMonth, data.as_of);
state.pto = url.get("alt-to", isMonth, data.as_of);
state.pfrom = url.get("alt-from", isMonth, monthRange(data.all_months, null, state.pto)[0]);
const saveMonths = () => {
  url.set("alt-month", state.month, data.as_of);
  url.set("alt-to", state.pto, data.as_of);
  url.set("alt-from", state.pfrom, monthRange(data.all_months, null, state.pto)[0]);
};
const firstMonth = (id) => {
  if (!history) return null;
  const k = history.rows[id]?.yy ?? [];
  const i = k.findIndex((v) => v !== null);
  return i < 0 ? null : history.months[i];
};
const needHistory = () => {
  if (history) return false;
  load("pce-alternatives-history.json").then((h) => { history = h; draw(); });
  return true;
};

function head(months, period) {
  const cells = [el("th", { scope: "col", class: "cat", text: "Measure" })];
  if (months) period.forEach((m, i) => cells.push(el("th", { scope: "col", class: `num month${i < period.length - 3 ? " wide" : ""}`, text: shortMonth(m) })));
  else {
    for (const k of KEYS) {
      const b = el("button", { type: "button", class: "sort", value: k, text: alt.RATES[k] });
      b.addEventListener("click", () => {
        state.sort = state.sort === k ? "groups" : k;
        draw();
      });
      cells.push(el("th", { scope: "col", class: `num${k === "mm" ? " wide" : ""}`, "aria-sort": state.sort === k ? "descending" : "none" }, b));
    }
    if (state.avg === "on") cells.push(el("th", { scope: "col", class: "num wide", text: `${data.average_years.join("–")} avg.` }));
  }
  byId("alt-table").tHead.replaceChildren(el("tr", {}, ...cells));
}

function draw() {
  const months = state.view === "months";
  const period = monthRange(data.all_months, state.pfrom, state.pto);
  [state.pfrom, state.pto] = [period[0], period.at(-1)];
  save();
  saveMonths();
  const settings = byId("alt-settings");
  settings.querySelector('[data-setting="month"]').hidden = months;
  for (const k of ["pfrom", "pto", "mrate"]) settings.querySelector(`[data-setting="${k}"]`).hidden = !months;
  settings.querySelector('[data-setting="avg"]').hidden = months;
  sync();
  // the latest month comes with the page; other months and By month need the history
  const past = months || state.month !== data.as_of;
  if (past && needHistory()) {
    byId("alt-count").textContent = "Loading the months…";
    return;
  }
  const list = past && !months ? alt.atMonth(data, history, state.month) : alt.rows(data);
  const shown = alt.sorted(data, state.sort, list, data.released);
  const key = months ? state.mrate : null;
  const missing = new Map(); // reason -> cells
  const note = (r, m, k) => {
    const why = alt.reason(r, m, k, data.unpublished, month, firstMonth(r.id));
    missing.set(why, [...(missing.get(why) ?? []), `${r.name} ${alt.RATES[k]} ${month(m)}`]);
    return el("span", { title: why, text: "–" });
  };
  const cell = (r, m, k, v, cls) => el("td", { class: cls }, v === null || v === undefined ? note(r, m, k) : fmt(v, k));
  head(months, period);
  const body = [];
  let group = null;
  const span = months ? period.length + 1 : KEYS.length + 1 + (state.avg === "on" ? 1 : 0);
  for (const r of shown) {
    if (state.sort === "groups" && r.group !== group) {
      group = r.group;
      body.push(el("tr", { class: "group-row" }, el("th", { scope: "colgroup", colspan: String(span), text: r.groupLabel })));
    }
    const pick = el("button", { type: "button", class: "pick", text: r.name, "aria-pressed": String(state.row === r.id) });
    pick.addEventListener("click", () => choose(r.id));
    const name = el("th", { scope: "row", class: "cat" }, el("div", { class: "measure" }, pick, el("span", { class: "explain", text: r.explain })));
    const tr = el("tr", { class: state.row === r.id ? "chosen" : "", "data-id": r.id }, name);
    if (months) {
      const values = alt.monthValues(history, r.id, key, period);
      period.forEach((m, i) => tr.append(cell(r, m, key, values[i], `num month${i < period.length - 3 ? " wide" : ""}`)));
    } else {
      for (const k of KEYS) tr.append(cell(r, state.month, k, r.rate[k], `num${k === "mm" ? " wide" : ""}${k === state.sort ? " sorted" : ""}`));
      if (state.avg === "on") tr.append(el("td", { class: "num wide muted", text: fmt(r.average) }));
    }
    body.push(tr);
  }
  byId("alt-table").tBodies[0].replaceChildren(...body);
  // By month: the measure column stays in view, and the table opens at the newest month
  byId("alt-table").classList.toggle("months", months);
  const scroller = byId("alt-table").closest(".breakdown-scroll");
  scroller.scrollLeft = months ? scroller.scrollWidth : 0;
  // every dash says why, under the table
  const box = byId("alt-missing");
  box.hidden = !missing.size;
  box.textContent = [...missing].map(([why, cells]) => `– ${why}: ${cells.length > 3 ? `${cells.slice(0, 3).join("; ")} and ${cells.length - 3} more` : cells.join("; ")}.`).join(" ");
  byId("alt-grouped").hidden = state.sort === "groups";
  const order = state.sort === "groups" ? "" : state.sort === "release" ? ", latest release first" : `, fastest ${alt.RATES[state.sort]} first`;
  byId("alt-count").textContent = `${shown.length} measures${order}.`;
  byId("alt-title").textContent = months ? `Inflation by month: ${alt.MONTH_RATES[key]}` : `Inflation, measured ${shown.length} ways: m/m, 3m ann., 6m ann. and y/y`;
  byId("alt-subtitle").textContent = months ? `Percent, ${month(period[0])} to ${month(period.at(-1))}.` : `Percent, ${month(state.month)}. Choose a column heading to sort by it.`;
  register("alt-view", () => (months
    ? alt.monthsTable(shown, key, period, (id) => alt.monthValues(history, id, key, period), { release: data.release })
    : alt.table(data, shown, { release: data.release, month: state.month, avg: state.avg === "on" })));
  drawOwn();
  if (state.row) drawPanel();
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
  const row = (name, values, cls = "") => el("tr", { class: cls }, el("th", { scope: "row", class: "cat", text: name }), ...KEYS.map((k) => el("td", { class: "num", text: fmt(values[k], k) })));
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
  byId("alt-detail-facts").replaceChildren(...KEYS.flatMap((k) => [el("dt", { text: alt.RATES[k] }), el("dd", { text: `${fmt(row.rate[k], k)}%` })]));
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
const sync = toolbar("alt-settings", state, () => draw());
if (state.row) {
  panelNode.hidden = false;
  if (narrow()) panelNode.classList.add("overlay");
}
draw();
