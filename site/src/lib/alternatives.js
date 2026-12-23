// Alternative measures: the sortable table, "Make your own", and the shared measure panel.
// Every rate shown comes from the pipeline, except "Your measure", which uses the pipeline's
// own arithmetic on its inputs (lib/alternatives-view.js; tested against the pipeline).
import { register } from "./csv.js";
import { day, month, rate, rateOf, shortMonth, signed } from "./format.js";
import { chevron, nameWithIcon } from "./icons.js";
import { addLink } from "./builder-view.js";
import { toolbar } from "./toolbar.js";
import { fitBox, fitMonths, panelByView, placePanel, refitPanel, showFailed, showLoading, watchBox, wide } from "./table-ui.js";
import { getData } from "./load.js";
import * as url from "./url.js";
import * as alt from "./alternatives-view.js";
import { cutsFor, drawShades, legend as toneLegend, monthEnds, monthRange, panel, panelBounds, tone } from "./breakdown-view.js";
import { DEFAULT_RANGE, dateControl, span as spanOf, valid } from "./ranges.js";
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
// An address written before December 2026 names no open group: it opens the view it had then, with PCE
// and CPI open and, on wide screens, the panel of PCE. New addresses always say what is open.
const OLD = url.any("alt-") && url.get("alt-open", (v) => v !== null, null) === null;
const wideThen = OLD && state.view !== "months" && window.matchMedia("(min-width: 88rem)").matches;
// the panel is closed at first, so that the table has the full width
state.row = url.get("alt-row", (v) => v === "none" || alt.rows(data).some((r) => r.id === v), wideThen ? "pce" : null);
if (state.row === "none") state.row = null;
state.query = url.get("alt-q", (v) => typeof v === "string" && v.length <= 40, "");
state.range = url.get("alt-range", valid, DEFAULT_RANGE);
state.outs = new Set((url.get("alt-out", (v) => /^[0-9.]+$/.test(v ?? ""), "") || "").split(".").filter((id) => cats.has(id)));

const cache = new Map();
const load = (path) => {
  // a failed load is forgotten, so Retry fetches again
  if (!cache.has(path)) cache.set(path, getData(path)
    .catch((e) => { cache.delete(path); throw e; }));
  return cache.get(path);
};
let customData = null;
let history = null;

function save() {
  for (const [key, setting] of Object.entries(alt.SETTINGS)) url.set(setting.name, state[key], setting.fallback);
  url.set("alt-row", state.row ?? "", "");
  url.set("alt-q", state.query, "");
  url.set("alt-range", state.range, DEFAULT_RANGE);
  url.set("alt-out", [...state.outs].join("."), "");
  saveMonths();
  // written beside any other setting, so that the address is not taken for an old one
  url.set("alt-open", alt.encodeOpen(data, state.open), url.any("alt-", "alt-open") ? "" : "none");
}

/* ---- The table: Rates for one month, or By month; grouped, by latest release, or by a column ---- */

const isMonth = (v) => data.all_months.includes(v);
// "latest": each measure at its own latest month (CPI, PCE, PPI and GDP are released apart)
state.month = url.get("alt-month", (v) => v === "latest" || isMonth(v), "latest");
// main groups and subheadings open and close, all closed at first; the address keeps the reader's
// choice, so "Copy link" shares it
const idsOnly = (v) => /^[a-z0-9_.]+$/.test(v ?? "");
state.open = OLD ? alt.openFromOld(data, url.get("alt-shut", idsOnly, null), url.get("alt-closed", idsOnly, null)) : alt.decodeOpen(data, url.get("alt-open", idsOnly, "none"));
for (const name of ["alt-shut", "alt-closed"]) url.set(name, "", "");
// By month ends by default at the latest month with CPI or PCE data (a market series can run a
// month ahead); later months stay selectable
const LAST_CORE = alt.lastCoreMonth(data);
state.pto = url.get("alt-to", isMonth, LAST_CORE);
state.pfrom = url.get("alt-from", isMonth, monthRange(data.all_months, null, state.pto)[0]);
const saveMonths = () => {
  url.set("alt-month", state.month, "latest");
  url.set("alt-to", state.pto, LAST_CORE);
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
  load("pce-alternatives-history.json").then((h) => { history = alt.withHeld(h, data.held); draw(); }, () => showFailed(byId("alt-count"), draw, "the months"));
  return true;
};
const QUARTER_TAGS = {
  "3m": { text: "q/q ann.", title: "Quarter on quarter, annualized: not a 3-month rate" },
  "6m": { text: "2q ann.", title: "Two quarters, annualized: not a 6-month rate" },
  yy: { text: "4q", title: "Four quarters" },
};
const avgHead = () => `${data.average_years.join("–")} avg.`;

function head(months, period) {
  const cells = [el("th", { scope: "col", class: "cat", text: "Measure" })];
  if (months) period.forEach((m) => cells.push(el("th", { scope: "col", class: "num month", text: shortMonth(m) })));
  else {
    for (const k of KEYS) {
      const b = el("button", { type: "button", class: "sort", value: k, text: alt.RATES[k] });
      b.addEventListener("click", () => {
        state.sort = state.sort === k ? "groups" : k;
        draw();
      });
      cells.push(el("th", { scope: "col", class: `num rate-${k}${k === "mm" ? " wide" : ""}`, "aria-sort": state.sort === k ? "descending" : "none" }, b));
    }
  }
  // By month: a month-wide column, its heading on two lines ("2016–19" over "avg.")
  const [y0, y1] = data.average_years;
  if (state.avg === "on") cells.push(months
    ? el("th", { scope: "col", class: "num month avg", title: avgHead() }, el("span", { class: "line", text: `${y0}–${String(y1).slice(2)}` }), el("span", { class: "line", text: "avg." }))
    : el("th", { scope: "col", class: "num wide avg", text: avgHead() }));
  if (!months) cells.push(el("th", { scope: "col", class: "num when", text: "Month" })); // always, and last
  byId("alt-table").tHead.replaceChildren(el("tr", {}, ...cells));
}

const narrow = window.matchMedia("(max-width: 40rem)"); // as in the styles (.wide)
narrow.addEventListener("change", () => draw());
function draw() {
  const months = state.view === "months";
  const period = monthRange(data.all_months, state.pfrom, state.pto);
  [state.pfrom, state.pto] = [period[0], period.at(-1)];
  save();
  const settings = byId("alt-settings");
  settings.querySelector('[data-setting="month"]').hidden = months;
  for (const k of ["pfrom", "pto", "mrate"]) settings.querySelector(`[data-setting="${k}"]`).hidden = !months;
  // "More options" only when it has something to show (the average column, in both views)
  const more = settings.querySelector(".more-options");
  const extra = [...byId("alt-settings-more").querySelectorAll(".tool")];
  more.hidden = !extra.some((t) => !t.hidden);
  sync();
  // the latest month comes with the page; other months and By month need the history
  const past = months || state.month !== "latest";
  if (past && needHistory()) {
    showLoading(byId("alt-count"), "the months");
    if (state.row) drawPanel(); // the panel says it is loading too
    return;
  }
  const grouped = state.sort === "groups";
  const list = past && !months ? alt.atMonth(data, history, state.month) : alt.rows(data);
  const searching = state.query.trim() !== "";
  // sorting covers every measure, open or not; a search keeps the matches
  const found = alt.search(data, list, state.query);
  const shown = alt.sorted(data, state.sort, found, data.released);
  const key = months ? state.mrate : null;
  const missing = new Map(); // reason -> cells
  const marks = new Map(); // By month: status -> what it means, for the values on show
  const note = (r, m, k) => {
    const why = alt.reason(r, m, k, data.unpublished, month, firstMonth(r.id));
    // gaps in the data are listed under the table; dashes that come with the kind of series
    // (a share has no m/m, a quarterly series none) are explained in the note and the tooltip
    if (!alt.structural(why)) missing.set(why, [...(missing.get(why) ?? []), `${r.name} ${alt.RATES[k]} ${month(m)}`]);
    return el("span", { title: why, text: "–" });
  };
  // a level (expectation, index, contribution) shows its own units; a rate is a percent. By
  // month shows numbers only: the units are next to the name.
  const number = (r, v, k) => (r.unit === "level" ? rate(v, r.digits ?? 1) : fmt(v, k));
  // "index" goes under its value, as a tag: beside it, it made the table wider than its box
  const text = (r, v, k) => (r.unit === "level" ? `${number(r, v, k)}${r.unit_label === "%" ? "%" : r.unit_label === "index" ? "" : ` ${r.unit_label}`}` : number(r, v, k));
  const cell = (r, m, k, v, cls) => {
    const td = el("td", { class: cls }, v === null || v === undefined ? note(r, m, k) : months ? number(r, v, k) : text(r, v, k));
    const status = months && v !== null && v !== undefined ? alt.statusAt(r, m) : "";
    if (status) {
      // a small letter beside the value, in the space between the columns: the numbers stay in line
      td.append(el("span", { class: "mark", title: status, "aria-hidden": "true", text: status[0] }), el("span", { class: "visually-hidden", text: ` ${status}` }));
      marks.set(status, status === "to date" ? `the average of the days${r.through ? ` through ${day(r.through)}` : " so far"}, as the month is not over` : "the publisher will revise it");
    }
    return td;
  };
  head(months, period);
  const body = [];
  // a heading row spans the columns on show: phones leave out m/m and the average in Rates, and a
  // row that counts them would make the table's fixed widths share space with a column nobody sees
  const span = months ? period.length + 1 + (state.avg === "on" ? 1 : 0) : KEYS.length + 2 + (narrow.matches ? -1 : state.avg === "on" ? 1 : 0);
  const lines = grouped ? alt.layout(data, shown, state.open, searching) : shown.map((r) => ({ kind: "row", id: r.id, row: r, level: 0 }));
  for (const line of lines) {
    if (line.kind !== "row") {
      // the whole heading line is one button: arrow, name, and the number of measures. It is plain
      // text when there is nothing to open: no measure beyond the key rows, or a search, which
      // opens every heading that holds a match
      const words = [el("span", { class: "head-name", text: line.label }),
        el("span", { class: "count", text: `${searching ? `${line.found} of ` : ""}${line.count} ${line.count === 1 ? "measure" : "measures"}` })];
      const fixed = searching || !line.more;
      const toggle = fixed ? el("div", { class: "head-toggle fixed", "data-kind": line.kind, "data-id": line.id }, ...words)
        : el("button", { type: "button", class: "head-toggle", "aria-expanded": String(line.open), "data-kind": line.kind, "data-id": line.id }, chevron(), ...words);
      const set = line.kind === "section" ? state.open.sections : state.open.groups;
      if (!fixed) toggle.addEventListener("click", () => {
        if (set.has(line.id)) set.delete(line.id);
        else set.add(line.id);
        draw();
        // keep the keyboard where it was
        byId("alt-table").querySelector(`.head-toggle[data-kind="${line.kind}"][data-id="${line.id}"]`)?.focus();
      });
      body.push(el("tr", { class: line.kind === "section" ? "section-row" : "group-row" }, el("th", { scope: "colgroup", colspan: String(span) }, toggle)));
      continue;
    }
    const r = line.row;
    const pick = el("button", { type: "button", class: "pick", "aria-pressed": String(state.row === r.id) },
      nameWithIcon(months && r.unit === "level" && r.unit_label !== "%" ? `${r.name} (${r.unit_label})` : r.name));
    pick.addEventListener("click", () => choose(r.id));
    const credit = r.publisher ? [el("span", { class: "credit", text: `${data.publishers?.[r.publisher] ?? ""}${r.status === "stale" ? ` · last good data, retrieved ${day(r.retrieved)}` : ""}` })] : [];
    const name = el("th", { scope: "row", class: `cat level-${line.level}` }, el("div", { class: "measure" }, el("span", {}, pick, ...(grouped && !searching ? [] : [" ", el("span", { class: "row-index", text: alt.indexOf(r) })])), el("span", { class: "explain", text: r.explain }), ...credit));
    const tr = el("tr", { class: state.row === r.id ? "chosen" : "", "data-id": r.id }, name);
    if (months) {
      const values = alt.monthValues(history, r.id, key, period);
      // shaded as on Inflation by category, inflation rates in percent only
      const shade = (v) => (r.unit === "rate" && v !== null ? ` tone-${tone(v, cutsFor(data, key), key) || "none"}` : "");
      period.forEach((m, i) => tr.append(cell(r, m, key, values[i], `num month${shade(values[i])}`)));
    } else {
      const at = state.month === "latest" ? r.as_of : state.month;
      for (const k of KEYS) {
        const td = cell(r, at, k, r.rate[k], `num${k === "mm" ? " wide" : ""}${k === state.sort ? " sorted" : ""}`);
        // quarterly rows: the 3m and 6m columns hold quarterly rates, labeled in the cell
        const tag = r.rate[k] === null ? null : r.frequency === "quarterly" ? QUARTER_TAGS[k] : r.unit === "level" && r.unit_label === "index" ? { title: "An index, not a rate", text: "index" } : null;
        if (tag) td.append(el("span", { class: "qtag", title: tag.title, text: tag.text }));
        tr.append(td);
      }
    }
    if (state.avg === "on") tr.append(el("td", { class: `num muted${months ? " month" : " wide"}`, text: fmt(r.average) }));
    if (!months) {
      // the month of the value, with its status; no value: a dash, and where the row's data end
      const d = alt.dated(r, state.month === "latest" ? null : state.month);
      const under = d.status || d.latest;
      tr.append(el("td", { class: "num muted when", text: d.text }, ...(under ? [el("span", { class: "qtag", text: under.replace(/ (?=\S+$)/, "\u00a0") })] : [])));
    }
    body.push(tr);
  }
  const left = alt.leftOut(state.sort, found);
  if (!shown.length) body.push(el("tr", {}, el("td", { colspan: String(span), class: "state-empty", text: found.length ? "The measures that match are not inflation rates, so this order has none of them." : `No measure matches “${state.query.trim()}”.` })));
  byId("alt-table").tBodies[0].replaceChildren(...body);
  byId("alt-table").closest(".main-figure").querySelector(".table-tools").hidden = !grouped || searching; // nothing to open or close
  byId("alt-table").classList.toggle("months", months);
  byId("alt-table").classList.toggle("with-average", state.avg === "on");
  byId("alt-legend").hidden = !months;
  const legend = toneLegend(data, key ?? "yy");
  drawShades(byId("alt-shades"), legend.shades);
  fitMonths(byId("alt-table"), months);
  // the box's scroll mode first, then open on the newest month (a mode change resets the scroll)
  const tableBox = byId("alt-table").closest(".breakdown-scroll");
  fitBox(tableBox);
  tableBox.scrollLeft = months ? tableBox.scrollWidth : 0;
  // every dash says why, under the table
  const box = byId("alt-missing");
  box.hidden = !missing.size;
  box.textContent = [...missing].map(([why, cells]) => `– ${why}: ${cells.length > 3 ? `${cells.slice(0, 3).join("; ")} and ${cells.length - 3} more` : cells.join("; ")}.`).join(" ");
  byId("alt-marks").hidden = !marks.size;
  byId("alt-marks").textContent = [...marks].map(([status, means]) => `${status[0]} = ${status}: ${means}.`).join(" ");
  for (const p of document.querySelectorAll("#alternatives .howto")) p.hidden = p.dataset.view !== (months ? "months" : "rates");
  byId("alt-grouped").hidden = grouped;
  const order = grouped ? "" : state.sort === "release" ? ", latest release first" : `, fastest ${alt.RATES[state.sort]} first${months ? ", each at its latest month" : ""}`;
  const visible = lines.filter((l) => l.kind === "row").length;
  byId("alt-count").textContent = searching ? `${found.length} of ${list.length} measures match “${state.query.trim()}”${order}.`
    : grouped ? `${list.length} measures, ${visible === list.length ? "all" : visible} shown.` : `${shown.length} measures${order}.`;
  if (left) byId("alt-count").textContent += ` ${left}`;
  // the file holds the rows on show, in their order: a closed group is not in it
  const inView = lines.filter((l) => l.kind === "row").map((l) => l.row);
  byId("alt-nofile").hidden = !inView.some((r) => r.download === false);
  const csv = document.querySelector('[data-csv-view="alt-view"]');
  csv.disabled = !inView.some((r) => r.download !== false); // nothing to put in a file
  byId("alt-title").textContent = months ? `Inflation measures by month: ${alt.MONTH_RATES[key]}` : "Inflation measures: m/m, 3m ann., 6m ann. and y/y";
  byId("alt-subtitle").textContent = months ? `Percent, ${month(period[0])} to ${month(period.at(-1))}; other units next to the name.`
    : `Percent${state.month === "latest" ? ", each measure at its latest month" : `, ${month(state.month)}`}; other units next to the value. Choose a column heading to sort by it.`;
  register("alt-view", () => (months
    ? alt.monthsTable(data, inView, key, period, (id) => alt.monthValues(history, id, key, period), { release: data.release, released: data.released, avg: state.avg === "on" })
    : alt.table(data, inView, { release: data.release, released: data.released, month: state.month === "latest" ? null : state.month, avg: state.avg === "on" })));
  drawOwn();
  if (state.row) drawPanel();
}
byId("alt-grouped").addEventListener("click", () => {
  state.sort = "groups";
  draw();
});
byId("alt-open-all").addEventListener("click", () => {
  state.open = alt.everythingOpen(data);
  draw();
});
byId("alt-close-all").addEventListener("click", () => {
  state.open = alt.nothingOpen();
  draw();
});
watchBox(byId("alt-table").closest(".breakdown-scroll"), () => {
  const box = byId("alt-table").closest(".breakdown-scroll");
  fitMonths(byId("alt-table"), state.view === "months");
  fitBox(box);
  box.scrollLeft = state.view === "months" ? box.scrollWidth : 0;
  refitPanel(panelNode, state.view === "months", () => (state.row ? drawPanel() : null));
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
  // nothing left out: that is PCE as BEA publishes it
  if (!state.outs.size) return [row("Your measure: PCE as published, nothing left out", alt.rows(data).find((r) => r.id === "pce").rate, "yours"), row(core.name, core.rate)];
  if (!customData) {
    load("pce-custom.json").then((d) => { customData = d; drawOwn(); }, () => showFailed(byId("alt-tags"), drawOwn, "your measure's data"));
    return [row("Your measure (loading)", {}, "yours"), row(core.name, core.rate)];
  }
  const mine = alt.custom(customData, state.outs).rate;
  if (KEYS.every((k) => mine[k] === null)) return [row("Your measure: every category is left out, so there is nothing to measure", mine, "yours"), row(core.name, core.rate)];
  // the difference from core PCE, in percentage points, from full precision and rounded once
  const diff = alt.difference(mine, core.rate);
  const diffRow = el("tr", { class: "diff" }, el("th", { scope: "row", class: "cat", text: "Difference from core PCE, pp" }),
    ...KEYS.map((k) => el("td", { class: "num", text: diff[k] === null ? "–" : signed(diff[k], k === "mm" ? 2 : 1) })));
  return [row("Your measure", mine, "yours"), row(core.name, core.rate), diffRow];
}
function item(c, level, searching) {
  const hasKids = kids.has(c.id);
  const parts = [];
  if (hasKids && !searching) {
    const isOpen = ownOpen.has(c.id);
    const twisty = el("button", { type: "button", class: "twisty", "aria-expanded": String(isOpen), "aria-label": `${isOpen ? "Close" : "Open"} ${c.name}` }, chevron());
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
    parts.push(box, el("label", { for: `out-${c.id}`, text: `${c.name} (${c.share === null ? "–" : rate(c.share, 1)}%)` }));
  }
  return el("div", { class: "own-item", style: `--level: ${level}` }, ...parts);
}
function drawOwn() {
  byId("alt-result-rows").replaceChildren(...resultRows());
  // what is left out, as tags that put a category back, with their count and a reset
  const outs = [...state.outs].map((id) => cats.get(id)).filter(Boolean);
  const tags = byId("alt-tags");
  if (!outs.length) tags.replaceChildren(el("p", { class: "own-count", text: "Nothing left out." }));
  else {
    const reset = el("button", { type: "button", class: "link", text: "Reset" });
    reset.addEventListener("click", () => {
      state.outs.clear();
      draw();
      byId("alt-search").focus();
    });
    tags.replaceChildren(el("p", { class: "own-count", text: `Left out: ${outs.length} ${outs.length === 1 ? "category" : "categories"}. ` }, reset),
      el("ul", { class: "tag-list" }, ...outs.map((c) => {
        const b = el("button", { type: "button", class: "tag", "aria-label": `Put back ${c.name}` }, el("span", { text: c.name }), el("span", { class: "tag-x", "aria-hidden": "true", text: "×" }));
        b.addEventListener("click", () => {
          toggle(c.id, false);
          (byId("alt-tags").querySelector(".tag") ?? byId("alt-search")).focus();
        });
        return el("li", {}, b);
      })));
  }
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
if (state.outs.size) byId("alt-own").open = true;

/* ---- The measure panel: the rate is chosen here ---- */

const panelNode = byId("alt-detail");
function choose(id) {
  state.row = id;
  panelNode.hidden = false;
  draw();
  placePanel(panelNode, state.view === "months");
  if (!wide() || state.view === "months") byId("alt-detail-close").focus();
}
byId("alt-detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  panelNode.hidden = true;
  draw();
  document.querySelector(`#alt-table tr[data-id="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  // Escape closes the panel at every width; focus returns to the row that opened it
  if (e.key === "Escape" && !panelNode.hidden) byId("alt-detail-close").click();
});
function drawPanel() {
  const row = alt.rows(data).find((r) => r.id === state.row);
  if (!row) return; // closed while its history was loading
  // a share has y/y only; a quarterly series has no m/m (its q/q ann. is in the 3m column)
  const rateKey = row.only ?? (row.frequency === "quarterly" && state.rate === "mm" ? "3m" : state.rate);
  panelNode.hidden = false;
  byId("alt-detail-title").textContent = row.name;
  byId("alt-detail-explain").textContent = row.explain;
  // all four rates here, so phones (which hide m/m in the table) still see it
  const keys = row.only ? [row.only] : KEYS;
  byId("alt-detail-facts").replaceChildren(
    // a month of daily data still running is labeled "to date", with its last day
    el("dt", { text: row.frequency === "quarterly" ? "Latest quarter" : "Latest month" }), el("dd", { text: row.as_of ? `${row.frequency === "quarterly" ? alt.quarterLabel(row.as_of) : month(row.as_of)}${row.to_date ? `, to date (through ${row.through})` : row.preliminary ? ", preliminary" : ""}` : "–" }),
    ...keys.flatMap((k) => [el("dt", { text: row.unit === "level" ? `Value (${row.unit_label})` : row.frequency === "quarterly" ? ({ "3m": "q/q ann.", "6m": "2q ann.", yy: "4q (y/y)" }[k] ?? alt.RATES[k]) : alt.RATES[k] }),
      el("dd", { text: row.rate[k] === null ? "–" : row.unit === "level" ? `${rate(row.rate[k], row.digits ?? 1)}${row.unit_label === "%" ? "%" : ` ${row.unit_label}`}` : `${fmt(row.rate[k], k)}%` })]));
  for (const b of document.querySelectorAll("#alt-rates button")) {
    b.setAttribute("aria-pressed", String(b.value === rateKey));
    b.hidden = Boolean(row.only && b.value !== row.only) || (row.frequency === "quarterly" && b.value === "mm");
  }
  byId("alt-rates").hidden = row.unit === "level"; // a level has no rate to choose
  byId("alt-detail-compare").value = state.compare;
  byId("alt-detail-add").href = addLink(base, row.id, row.unit === "rate" ? rateKey : "val");
  // where the numbers come from, linked to the Methods section that explains them
  const from = alt.origin(row, data.publishers);
  byId("alt-detail-origin").textContent = from.text;
  byId("alt-detail-origin").href = `${base}methods/#${from.anchor}`;
  // a Bank's or Treasury's series: its credit, as its terms ask, and the date it was read
  byId("alt-detail-source").textContent = row.credit
    ? `${row.credit.replace(/\.$/, "")}. Retrieved ${day(row.retrieved)}${row.status === "stale" ? "; the source could not be read on the last update, so these are the last good data" : ""}. Not under this site's CC BY license.${row.published ? ` Published ${row.published}: the line joins the values, marked with dots.` : ""}`
    : `${row.source}.`;
  if (row.page) byId("alt-detail-source").append(" ", el("a", { href: row.page, text: "Publisher’s page" }));
  if (!history) {
    showLoading(byId("alt-detail-chart"), "the history");
    load("pce-alternatives-history.json").then((h) => { history = alt.withHeld(h, data.held); drawPanel(); }, () => showFailed(byId("alt-detail-chart"), drawPanel, "the history"));
    return;
  }
  const h = (id) => ({ months: history.months, ...history.rows[id] });
  const core = alt.rows(data).find((r) => r.id === "core");
  const other = state.compare === "core" && row.id !== "core" ? core : null;
  panelDates = panelBounds(h(row.id), rateKey);
  const shown = spanOf(state.range, panelDates.first, panelDates.last);
  showDates(shown);
  const model = panel(data, row, h(row.id), { ...state, rate: rateKey }, shown, other, other ? h("core") : null);
  // a share is not a rate: no 2% line
  // the 2% line is for percent rates and expectations, not shares, indexes or contributions
  const noLine = row.unit === "share" || (row.unit === "level" && row.unit_label !== "%");
  if (noLine) Object.assign(model, { reference: null, referenceLabel: "" });
  // a level is named and printed in its own unit, not as a y/y in percent
  if (row.unit === "level") Object.assign(model, { title: row.name, label: "value", unit: row.unit_label === "%" ? "%" : ` ${row.unit_label}`, digits: row.digits ?? 1, dots: Boolean(row.published) });
  model.status = (m) => alt.statusAt(row, m);
  byId("alt-detail-note").hidden = noLine;
  drawSeries(byId("alt-detail-chart"), byId("alt-detail-key"), model);
}
for (const b of document.querySelectorAll("#alt-rates button")) {
  b.addEventListener("click", () => {
    state.rate = b.value;
    save();
    drawPanel();
  });
}
let panelDates = null; // the first and last month of the measure on show
const showDates = dateControl("alt-dates", () => panelDates, (value) => {
  state.range = value;
  save();
  drawPanel();
});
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
const ends = monthEnds(state);
const views = panelByView(panelNode, state, () => null);
const sync = toolbar("alt-settings", state, () => {
  views();
  ends(data.all_months);
  draw();
}, { pto: LAST_CORE, pfrom: monthRange(data.all_months, null, LAST_CORE)[0] });
byId("alt-find").value = state.query;
byId("alt-find").addEventListener("input", (e) => {
  state.query = e.target.value;
  draw();
});
if (state.row) {
  panelNode.hidden = false;
  placePanel(panelNode, state.view === "months");
}
draw();

/* A link can name a group (#pce) or "Make your own" (#alt-own): it is brought into view once, and
   the name leaves the address, so that "Copy link" shares the settings only. */
const named = location.hash.slice(1);
const own = named === "alt-own";
const place = own ? byId("alt-own") : [...document.querySelectorAll('#alt-table .head-toggle[data-kind="section"]')].find((b) => b.dataset.id === named)?.closest("tr");
if (place) {
  if (own) place.open = true;
  document.fonts.ready.then(() => {
    // under the table's headings, which stay at the top of the window
    const above = own ? 16 : byId("alt-table").tHead.getBoundingClientRect().height + 8;
    window.scrollTo({ top: window.scrollY + place.getBoundingClientRect().top - above });
    window.history.replaceState(null, "", location.pathname + location.search);
  });
}
