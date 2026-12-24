// Draws "What moved this month". One row per item: the range of its contributions over the
// prior 12 months, a tick at their average, and a dot for this month.
import * as Plot from "@observablehq/plot";
import * as text from "./moved.js";
import { MOVED } from "./moved-settings.js";
import { register } from "./csv.js";
import { movedComponents, movedGroups, movedRow } from "./tables.js";
import { getData } from "./load.js";
import * as url from "./url.js";
import { DEFAULT_RANGE, dateControl, span, valid, within } from "./ranges.js";
import { el, onWidth, reports } from "./svg.js";
import { fillRows, showFailed, showLoading } from "./table-ui.js";
import { toolbar } from "./toolbar.js";
import * as fig from "./figure.js";
import { addLink } from "./builder-view.js";

const page = JSON.parse(document.getElementById("moved-data").textContent);
const words = MOVED[page.monitor ?? "inflation"];
const points = words.number;
const byId = (id) => document.getElementById(id);
const [COLUMNS, NOW] = words.numbers ?? [116, 64]; // the two columns of numbers at the right; NOW: the right edge of "This month": clear of "Versus average"

function rangeChart(holder, readout, rows, width, color, onPick = null) {
  const wide = width >= 560;
  const left = wide ? Math.min(words.left ?? 264, Math.round(width * 0.47)) : 4;
  const step = wide ? 27 : 44; // phones: each row is a 44 px touch target
  const top = 34;
  const height = top + rows.length * step + 26;
  const spans = rows
    .filter((r) => !r.sum)
    .flatMap((r) => [r.low, r.high, r.now, r.usual, 0])
    .filter((v) => v !== undefined);
  const pad = (Math.max(...spans) - Math.min(...spans)) * 0.03;
  const domain = [Math.min(...spans) - pad, Math.max(...spans) + pad];
  const body = (index, { x }) => {
    const layer = el("g");
    const head = { y: 12, "text-anchor": "end", fill: "var(--muted)", "font-size": fig.TEXT };
    layer.append(
      el("text", { ...head, x: width - NOW }, "This"),
      el("text", { ...head, x: width - NOW, y: 25 }, "month"),
    );
    layer.append(
      el("text", { ...head, x: width }, "Versus"),
      el("text", { ...head, x: width, y: 25 }, "average"),
    );
    rows.forEach((r, i) => {
      const y = top + i * step + (wide ? step / 2 : step - 13);
      const solid = Boolean(r.marked);
      const strong = r.total || r.group || solid;
      const row = el("g", { class: "row" });
      row.append(el("rect", { x: 0, y: top + i * step, width, height: step, fill: "transparent" }));
      if (r.total || r.lastGroup)
        row.append(
          el("line", {
            x1: 0,
            x2: width,
            y1: top + (i + 1) * step,
            y2: top + (i + 1) * step,
            stroke: "var(--rule)",
          }),
        );
      row.append(
        el(
          "text",
          {
            x: 0,
            y: wide ? y : y - 17,
            dy: "0.35em",
            "text-anchor": "start",
            "font-size": fig.TEXT,
            "font-weight": strong ? 600 : 400,
            fill: r.rest ? "var(--ink-2)" : "var(--ink)",
            stroke: "var(--paper)",
            "stroke-width": 4,
            "paint-order": "stroke",
          },
          r.name,
        ),
      );
      if (r.tag && r.full_name)
        row.lastChild.append(
          el(
            "tspan",
            { dx: 4, fill: "var(--muted)", "font-size": fig.TEXT, "font-weight": 400 },
            ` ${r.tag}`,
          ),
        );
      if (r.low !== undefined)
        row.append(
          el("line", {
            x1: x(r.low),
            x2: x(r.high),
            y1: y,
            y2: y,
            stroke: "var(--band)",
            "stroke-width": 8,
            "stroke-linecap": "butt",
          }),
        );
      // A sum of many components has no comparable range: numbers only.
      if (!r.sum)
        row.append(
          el("line", {
            x1: x(r.usual),
            x2: x(r.usual),
            y1: y - 7,
            y2: y + 7,
            stroke: "var(--ink)",
            "stroke-width": 2,
          }),
        );
      if (!r.sum)
        row.append(
          el("circle", {
            cx: x(r.now),
            cy: y,
            r: 5,
            fill: solid ? color : "var(--paper)",
            stroke: solid ? "var(--paper)" : color,
            "stroke-width": solid ? 1.5 : 2,
          }),
        );
      const number = { y, dy: "0.35em", "text-anchor": "end", "font-size": fig.TEXT, fill: "var(--ink)" };
      row.append(el("text", { ...number, x: width - NOW }, points(r.now)));
      row.append(el("text", { ...number, x: width, "font-weight": strong ? 600 : 400 }, points(r.gap, true)));
      reports(row, readout, text.readout(r, words));
      if (r.full_name && onPick) {
        // a component's row opens its history: a button, by pointer or by Enter and Space
        row.style.cursor = "pointer";
        row.setAttribute("role", "button");
        // its name is what the row shows; the readout's sentence is its description
        row.removeAttribute("aria-label");
        row.prepend(el("desc", {}, text.readout(r, words)));
        row.addEventListener("click", () => onPick(r.full_name));
        row.addEventListener("keydown", (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onPick(r.full_name);
        });
      }
      layer.append(row);
    });
    return layer;
  };
  const room = width - left - COLUMNS;
  const chart = Plot.plot({
    width,
    height: height + 14,
    marginLeft: left,
    marginRight: COLUMNS,
    marginTop: top,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: words.chartLabel,
    x: {
      domain,
      label: null,
      ticks: Math.max(3, Math.floor(room / 64)),
      tickSize: 0,
      tickFormat: words.tick,
    },
    marks: [
      Plot.gridX({ ticks: Math.max(3, Math.floor(room / 64)), stroke: "var(--grid)", strokeOpacity: 1 }),
      Plot.ruleX([0], { stroke: "var(--ref)" }),
      (index, scales, values, d) =>
        el("line", {
          x1: d.marginLeft,
          x2: d.width - d.marginRight,
          y1: d.height - d.marginBottom,
          y2: d.height - d.marginBottom,
          stroke: "var(--line)",
        }),
      body,
    ],
  });
  holder.replaceChildren(chart);
  fig.oneImage(chart, "group");
}

function fillTable(m, group) {
  const extras = words.extras ?? [];
  const head = [
    words.item,
    "This month",
    "Average",
    "Versus average",
    "Lowest",
    "Highest",
    ...extras.map(([, name]) => name),
  ];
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
  const cells = (r) => [
    r.full_name ?? r.name,
    points(r.now),
    points(r.usual),
    points(r.gap, true),
    points(r.low),
    points(r.high),
    ...extras.map(([k]) => (r[k] === null || r[k] === undefined ? "–" : points(r[k]))),
  ];
  table.tHead.replaceChildren(line(head, "th"));
  const groups = m.groups.filter((g) => group === "all" || g.tag === group);
  table.tBodies[0].replaceChildren(
    line(cells(text.totalRow(m)), "td", true),
    ...groups.flatMap((g) => [
      line(cells(g), "td", true),
      ...m.components.filter((c) => c.tag === g.tag).map((c) => line(cells(c), "td")),
    ]),
    ...(group === "all" ? [line(cells({ ...m.other, name: words.other }), "td")] : []),
  );
}

/* ---- Settings, kept in the address ---- */

const KEY = () => words.key(state);
const state = {
  index: url.get("moved-index", ["pce", "cpi"], "pce"),
  basis: url.get("moved-basis", ["core", "headline"], "core"),
  all: url.get("moved-components", ["all"], "") === "all",
  sort: url.get("moved-sort", Object.keys(text.SORTS), "gap"),
  month: url.get("moved-month", (v) => Boolean(v) && v.length <= 20, null),
  group: url.get("moved-group", (v) => /^[a-z ]+$/.test(v ?? ""), "all"),
  item: url.get("moved-item", (v) => Boolean(v) && v.length < 120, null),
};
const period = { value: url.get("moved-range", valid, DEFAULT_RANGE), months: null };

// Earlier months and item histories: loaded the first time a reader asks for them.
let history = null;
let loading = null;
function loadHistory() {
  loading ??= getData(words.file)
    .then((data) => (history = data))
    .catch((e) => {
      loading = null;
      throw e;
    }); // a failed load is forgotten, so Retry fetches again
  return loading;
}

const monthSelect = byId("moved-month");
const groupSelect = byId("moved-group");
const itemSelect = byId("moved-history-settings").querySelector('select[name="item"]');
const option = (value, label, selected) =>
  Object.assign(document.createElement("option"), { value, textContent: label, selected });

function measure() {
  const base = page.measures[KEY()];
  const latest = base.as_of;
  if (!state.month || state.month === latest) return base;
  if (!history) return null;
  return text.fromHistory(history, KEY(), state.month, base);
}

function draw() {
  const base = page.measures[KEY()];
  const months = page.months[KEY()];
  if (state.month && !months.includes(state.month)) {
    // the month asked for, by a link or before a change of index, is not here: say which one is shown
    const asked = /^\d{4}-(0[1-9]|1[0-2])$/.test(state.month) ? monthName(state.month) : `“${state.month}”`;
    byId("moved-message").textContent =
      `${asked} is not available${words.id === "inflation" ? ` for ${state.index.toUpperCase()}` : ""}. The data shown are for ${monthName(base.as_of)}.`;
    state.month = null;
  }
  monthSelect.replaceChildren(
    ...months.map((mk) => option(mk, monthName(mk), mk === (state.month ?? base.as_of))),
  );
  const m = measure();
  if (!m) {
    byId("moved-title").textContent = "";
    byId("moved-subtitle").textContent = "";
    showLoading(byId("moved-chart"), "the month");
    loadHistory().then(draw, () => showFailed(byId("moved-chart"), draw, "the month"));
    return;
  }
  const tags = m.groups.map((g) => g.tag);
  if (state.group !== "all" && !tags.includes(state.group)) state.group = "all";
  groupSelect.replaceChildren(
    option("all", "All groups", state.group === "all"),
    ...tags.map((t) => option(t, t[0].toUpperCase() + t.slice(1), t === state.group)),
  );
  sync();
  url.set("moved-index", state.index, "pce");
  url.set("moved-basis", state.basis, "core");
  url.set("moved-components", state.all ? "all" : "", "");
  url.set("moved-sort", state.sort, "gap");
  url.set("moved-month", state.month ?? base.as_of, base.as_of);
  url.set("moved-group", state.group, "all");

  // core in series 1, headline in series 3 (gray)
  const color = words.single || state.basis === "core" ? "var(--s1)" : "var(--s3)";
  const groups = m.groups
    .filter((g) => state.group === "all" || g.tag === state.group)
    .map((g, i, list) => ({ ...g, group: true, lastGroup: i === list.length - 1 }));
  const rows = [
    text.totalRow(m),
    ...groups,
    ...text.chartRows(m, { group: state.group, sort: state.sort, all: state.all }),
  ];
  byId("moved-title").textContent =
    state.group === "all" ? text.componentTitle(m) : `${text.componentTitle(m)}: ${state.group}`;
  byId("moved-subtitle").textContent =
    `${text.subtitle(m)} Sorted by ${{ now: words.what.toLowerCase(), gap: "difference from average", name: "name" }[state.sort]}.`;
  if (byId("moved-average")) byId("moved-average").textContent = text.averageNote(m);
  const few = text.fewRows(m, page.few);
  const box = byId("moved-few");
  box.hidden = !few.length;
  box.querySelector("summary").textContent = `Averages covering fewer months (${few.length})`;
  fillRows(box.querySelector("tbody"), few);
  if (m.attribution) byId("moved-source").textContent = m.attribution.replace(/^Source: /, "");
  if (words.gap) byId("moved-gap").textContent = words.gap(m, page.gap, monthName);
  // the same month on the other monitor's page: prices here, what was bought there
  const other = byId("moved-other");
  if (other) {
    other.closest(".page-note").hidden = words.id === "inflation" && state.index !== "pce";
    other.search = new URLSearchParams({
      ...(words.id === "activity" ? { "moved-basis": "headline" } : {}),
      "moved-month": m.as_of,
    });
  }
  if (byId("moved-rest")) byId("moved-rest").hidden = m.family !== "cpi" || state.group !== "all";
  const more = byId("moved-more");
  more.hidden = state.group !== "all";
  more.textContent = state.all
    ? "Show only the largest differences"
    : `Show all ${m.components.length} ${words.plural}`;
  rangeChart(
    byId("moved-chart"),
    byId("moved-readout"),
    rows,
    Math.floor(byId("moved-chart").clientWidth),
    color,
    pick,
  );
  fillTable(m, state.group);
  register("moved-components", () => {
    const t = movedComponents(m, state.all);
    return {
      ...t,
      name: [t.name, state.group !== "all" && state.group, state.sort !== "gap" && `by-${state.sort}`]
        .filter(Boolean)
        .join("-")
        .replace(/[^a-z0-9-]+/gi, "-"),
      rows: [text.totalRow(m), ...groups, ...rows.slice(1 + groups.length)].map((r) =>
        movedRow(r, words.extras),
      ),
    };
  });
  // the menu shows the chart's short names; BEA's full name is the value, the tooltip and the panel's
  const items = text.itemChoices(m.components);
  if (state.item && !items.some((c) => c.full === state.item)) state.item = null;
  itemSelect.replaceChildren(
    option("", "Choose an item", !state.item),
    ...items.map((c) => {
      const o = option(c.full, c.short, c.full === state.item);
      o.title = c.full;
      return o;
    }),
  );
  drawHistory();
}

function monthName(key) {
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
}

/* ---- Category history panel ---- */

function pick(name) {
  state.item = name;
  itemSelect.value = name;
  drawHistory();
  byId("moved-history-block").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function drawHistory() {
  const holder = byId("moved-history-chart");
  byId("moved-history-block").hidden = !state.item;
  url.set("moved-item", state.item, null);
  url.set("moved-range", state.item ? period.value : "", DEFAULT_RANGE);
  historySync();
  const index = words.single ?? state.index;
  const chosen =
    page.measures[index] &&
    text.itemChoices(page.measures[index].components).find((c) => c.full === state.item);
  byId("moved-history-name").textContent = chosen?.short ?? state.item ?? "";
  byId("moved-history-full").textContent =
    state.item && chosen && chosen.short !== state.item
      ? `${state.index.startsWith("cpi") ? "BLS" : "BEA"} name: ${state.item}.`
      : "";
  const id = state.item && page.chart[index]?.[state.item];
  byId("moved-add-line").hidden = !id;
  if (id) byId("moved-add").href = addLink(import.meta.env.BASE_URL.replace(/\/?$/, "/"), id, words.rate);
  if (!state.item) return holder.replaceChildren();
  if (!history) {
    showLoading(holder, "the history");
    loadHistory().then(drawHistory, () => showFailed(holder, drawHistory, "the history"));
    return;
  }
  const all = text.itemHistory(history, KEY(), state.item);
  period.months = { first: all[0].month, last: all.at(-1).month };
  const shown = span(period.value, period.months.first, period.months.last);
  showDates(shown);
  const rows = all
    .filter((r) => within(shown)(r.month))
    .map((r) => ({ ...r, date: new Date(`${r.month}-01T00:00:00Z`) }));
  const values = rows.flatMap((r) => [r.now, r.usual]).filter((v) => v !== null);
  const domain = [Math.min(0, ...values), Math.max(0, ...values)];
  const say = (r) =>
    `${monthName(r.month)}: ${r.now === null ? "not available" : `${points(r.now)} ${words.unit}`}${r.usual === null ? "" : `, average of the previous 12 months ${points(r.usual)} ${words.unit}`}`;
  const latest = rows.findLast((r) => r.now !== null) ?? rows.at(-1);
  const width = Math.max(280, Math.floor(holder.clientWidth));
  const tick = (d) => String(Number(d.toFixed(3))).replace("-", "−");
  const figure = Plot.plot({
    width,
    height: 220,
    marginLeft: fig.leftMargin(domain, tick, 4),
    marginRight: 12,
    marginTop: 16,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: `${state.item}: ${words.history}`,
    x: { type: "band", domain: rows.map((r) => r.month), label: null, padding: 0.25 },
    y: { domain, label: null },
    marks: [
      Plot.axisX({
        tickSize: 0,
        fill: "var(--muted)",
        fontSize: fig.TEXT,
        tickFormat: (k, i) =>
          rows.length > 24
            ? k.endsWith("-01")
              ? k.slice(0, 4)
              : ""
            : i % Math.ceil(rows.length / 5)
              ? ""
              : monthName(k),
      }),
      fig.grid(tick, 4),
      Plot.ruleY([0], { stroke: "var(--axis-line)" }),
      Plot.barY(rows, {
        x: "month",
        y: (r) => r.now ?? NaN,
        fill: (r) => (r.marked ? "var(--s1)" : "var(--band)"),
      }),
      Plot.tickY(rows, { x: "month", y: (r) => r.usual ?? NaN, stroke: "var(--ink)", strokeWidth: 2 }),
      ...fig.unpublished(
        page.unpublished[state.index],
        (k) => rows.some((r) => r.month === k),
        (k) => k,
        monthName,
      ),
      fig.axisLeft(tick, 4),
    ],
  });
  const readout = byId("moved-history-readout");
  readout.textContent = say(latest);
  holder.replaceChildren(figure);
  fig.crosshair(figure, rows, say, readout);
  fig.describe(
    holder,
    figure,
    `Column chart: ${state.item}, ${words.history}, in ${words.unitLong}, with the average of the previous 12 months as a tick. Latest, ${say(latest)}.`,
    ["Month", `${words.what}, ${words.unit}`, `Average of the previous 12 months, ${words.unit}`],
    rows.map((r) => [
      monthName(r.month),
      r.now === null ? "–" : points(r.now),
      r.usual === null ? "–" : points(r.usual),
    ]),
  );
  byId("moved-history-subtitle").textContent =
    `${words.history[0].toUpperCase()}${words.history.slice(1)}, ${words.unit}; ${monthName(rows[0].month)} to ${monthName(rows.at(-1).month)}. The tick is the average of the previous 12 months, and blue bars are months with a solid dot. Data start in ${monthName(period.months.first)}. ${rows.filter((r) => r.now === null).length ? words.missing : ""}`;
}

const sync = toolbar(
  "moved-settings",
  state,
  () => {
    byId("moved-message").textContent = "";
    draw();
  },
  { group: "all" },
);
const historySync = toolbar("moved-history-settings", state, () => drawHistory());
const showDates = dateControl(
  "moved-dates",
  () => period.months,
  (value) => {
    period.value = value;
    drawHistory();
  },
);
monthSelect.addEventListener("change", () => {
  state.month = monthSelect.value;
  byId("moved-message").textContent = "";
  draw();
});
byId("moved-more").addEventListener("click", () => {
  state.all = !state.all;
  draw();
});
register("moved-groups", () => movedGroups(page.measures[KEY()]));
onWidth(byId("moved-chart"), draw);
