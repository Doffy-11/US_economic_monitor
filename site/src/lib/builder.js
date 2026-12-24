// Build a chart: the search, the list of series, the charts and the downloads. The rules and
// every value are in lib/builder-view.js; a series' numbers load when it is chosen.
import { register } from "./csv.js";
import * as fig from "./figure.js";
import { month, shift } from "./format.js";
import { quarterName } from "./pulse.js";
import { DEFAULT_RANGE, dateControl, span, valid } from "./ranges.js";
import { getData } from "./load.js";
import { onWidth } from "./svg.js";
import { showFailed, showLoading } from "./table-ui.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./builder-view.js";
import { LETTERS, STYLES, drawLines, sample } from "./builder-chart.js";

const data = JSON.parse(document.getElementById("builder-data").textContent);
const catalog = new Map(data.catalog.map((e) => [e.id, e]));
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

/* ---- State: the address, the reader's chart of this visit, or the default ---- */

const isMonth = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v ?? "");
const KEPT = "chart-builder"; // this visit's chart, so that "Add to chart" adds to it
const kept = () => {
  try {
    return new URLSearchParams(sessionStorage.getItem(KEPT) ?? "");
  } catch {
    return new URLSearchParams();
  }
};
const adding = url.get("chart-add", view.readable, null);
const earlier = adding ? kept() : new URLSearchParams();
const setting = (name, allowed, fallback) =>
  url.get(name, allowed, allowed(earlier.get(name)) ? earlier.get(name) : fallback);

// an old link to Inflation rates opens the chart it showed
const OLD = {
  index: url.get("pulse-index", ["pce", "cpi"], undefined),
  measure: url.get("pulse-measure", ["core", "headline"], undefined),
  freq: url.get("pulse-freq", ["m", "q"], undefined),
  rate: url.get("pulse-rate", ["3m", "6m", "mm"], undefined),
};
const old = Object.values(OLD).some(Boolean) ? view.fromRates(OLD) : null;
const oldRange = url.get("pulse-range", valid, null);
for (const name of ["pulse-index", "pulse-measure", "pulse-freq", "pulse-rate", "pulse-range"])
  url.set(name, "", "");

// links once left the series out when they were core and headline PCE; a new link always names
// its series unless it is the page's plain address
const implied = ["chart-freq", "chart-range", "chart-base"].some(
  (name) => url.get(name, (v) => v !== null, null) !== null,
)
  ? view.FORMER_DEFAULT
  : view.DEFAULT;
const left = { unknown: [], rates: [], over: 0 }; // what the link asked for and this site lacks
const linked = view.decode(setting("chart-series", view.readable, old ?? implied), catalog, left);
const state = {
  // a link to nothing this site has opens the default chart, and says so
  items: linked.length || !left.unknown.length ? linked : view.decode(view.DEFAULT, catalog),
  freq: setting("chart-freq", (v) => v === "m" || v === "q", OLD.freq ?? "m"),
  range: setting("chart-range", valid, oldRange ?? DEFAULT_RANGE),
  base: setting("chart-base", isMonth, ""),
  rate: "yy",
};
state.items = view.toFrequency(state.items, state.freq, catalog);
let message = view.leftOut(left);
if (adding) {
  for (const x of view.decode(adding, catalog)) {
    const got = view.add(state.items, catalog.get(x.id), x.rate);
    state.items = view.toFrequency(got.items, state.freq, catalog);
    message = got.added ? `Added ${catalog.get(x.id).name}.` : got.why;
  }
  url.set("chart-add", "", "");
}
const freshState = () => ({
  items: view.decode(view.DEFAULT, catalog),
  freq: "m",
  range: DEFAULT_RANGE,
  base: "",
  rate: "yy",
});

function save() {
  url.set("chart-series", view.encode(state.items), isFresh() ? view.DEFAULT : "");
  url.set("chart-freq", state.freq, "m");
  url.set("chart-range", state.range, DEFAULT_RANGE);
  url.set("chart-base", usesIndex() ? state.base : "", "");
  try {
    sessionStorage.setItem(
      KEPT,
      new URLSearchParams({
        "chart-series": view.encode(state.items),
        "chart-freq": state.freq,
        "chart-range": state.range,
        "chart-base": state.base,
      }).toString(),
    );
  } catch {
    /* private windows: "Add to chart" then starts from the default chart */
  }
}
/** Whether everything is as the page first opens: then the address is plain and Reset is hidden. */
const isFresh = () =>
  view.encode(state.items) === view.DEFAULT &&
  state.freq === "m" &&
  state.range === DEFAULT_RANGE &&
  !(usesIndex() && state.base);
const usesIndex = () => state.items.some((x) => x.rate === "idx");

/* ---- Data: one file per series, on first use ---- */

const files = new Map(data.catalog.filter((e) => e.data).map((e) => [e.id, e.data])); // in the page: in no file
const pending = new Map();
function load(id) {
  if (!pending.has(id)) {
    pending.set(
      id,
      getData(`series/${id}.json`)
        .then((f) => files.set(id, f))
        .catch((e) => {
          pending.delete(id);
          throw e;
        }),
    );
  }
  return pending.get(id);
}

/* ---- The list of series: a tag each, with its line, its rate, hide and remove ---- */

const nameOf = (item) =>
  `${catalog.get(item.id).name}, ${view.rateLabel(catalog.get(item.id), item.rate, state.freq)}`;
const many = () => state.items.length > 3; // then the latest values are in this list
const openTags = new Set(); // phones: rows whose rate, Hide and remove are in view
const key = (item) => `${item.id}*${item.slot}`;
function drawTags(notes) {
  const focus = document.activeElement?.closest?.("#builder-tags")
    ? document.activeElement.dataset.control
    : null;
  byId("builder-tags").replaceChildren(
    ...state.items.map((item, i) => {
      const entry = catalog.get(item.id);
      const id = key(item);
      const rates = el(
        "select",
        { "aria-label": `Rate of ${entry.name}`, "data-control": `rate ${id}` },
        ...view.options(entry, state.freq).map((o) => {
          const option = el("option", { value: o.key, text: o.why ? `${o.label} (${o.why})` : o.label });
          option.disabled = Boolean(o.why);
          option.selected = o.key === item.rate;
          return option;
        }),
      );
      // a rate this view cannot show stays selected, with its reason beside it
      if (![...rates.options].some((o) => o.selected && o.value === item.rate))
        rates.prepend(
          Object.assign(
            el("option", { value: item.rate, text: view.rateLabel(entry, item.rate, state.freq) }),
            { selected: true, disabled: true },
          ),
        );
      rates.addEventListener("change", () => {
        if (state.items.some((x) => x !== item && x.id === item.id && x.rate === rates.value))
          message = `${entry.name} is already in the chart at ${view.RATES[rates.value]}.`;
        else {
          item.rate = rates.value;
          message = "";
        }
        draw();
      });
      const hide = el("button", {
        type: "button",
        class: "link",
        text: item.hidden ? "Show" : "Hide",
        "aria-label": `${item.hidden ? "Show" : "Hide"} ${nameOf(item)}`,
        "data-control": `hide ${id}`,
      });
      hide.addEventListener("click", () => {
        item.hidden = !item.hidden;
        message = "";
        draw();
      });
      const remove = el(
        "button",
        {
          type: "button",
          class: "remove",
          "aria-label": `Remove ${nameOf(item)}`,
          "data-control": `remove ${id}`,
        },
        el("span", { class: "tag-x", "aria-hidden": "true", text: "×" }),
      );
      remove.addEventListener("click", () => {
        state.items.splice(i, 1);
        message = `Removed ${entry.name}.`;
        draw();
        (
          byId("builder-tags").querySelectorAll(".remove")[Math.min(i, state.items.length - 1)] ??
          byId("builder-search")
        ).focus();
      });
      const note = item.hidden ? "hidden" : notes.get(item);
      const edit = el("button", {
        type: "button",
        class: "link tag-edit",
        text: openTags.has(id) ? "Done" : "Edit",
        "aria-expanded": String(openTags.has(id)),
        "aria-label": `${openTags.has(id) ? "Close" : "Edit"} ${entry.name}`,
        "data-control": `edit ${id}`,
      });
      edit.addEventListener("click", () => {
        if (!openTags.delete(id)) openTags.add(id);
        drawTags(notes);
        showValues();
      });
      return el(
        "li",
        {
          class: `series-tag${item.hidden ? " off" : ""}${openTags.has(id) ? " open" : ""}${entry.own || entry.labels ? " own" : ""}`,
          "data-id": item.id,
          "data-slot": String(item.slot),
        },
        el("span", { class: "tag-letter", "aria-hidden": "true", text: LETTERS[item.slot] }),
        sample(item.slot),
        el(
          "span",
          { class: "tag-name" },
          el("span", { text: entry.name }),
          el("span", { class: "visually-hidden", text: `, ${STYLES[item.slot]} line` }),
          ...(note ? [el("span", { class: "tag-note", text: note })] : []),
        ),
        ...(many() ? [el("span", { class: "tag-value" }), edit] : []),
        el("span", { class: "tag-tools" }, rates, hide, remove),
      );
    }),
  );
  byId("builder-tags").classList.toggle("many", many());
  if (focus)
    byId("builder-tags")
      .querySelector(`[data-control="${CSS.escape(focus)}"]`)
      ?.focus();
  byId("builder-count").textContent = `${state.items.length} of ${data.most} series`;
  byId("builder-message").textContent = message;
}

/** With more than three series, each one's value in its row: the latest, or the month pointed at. */
const values = new Map(); // slot -> {text, month}
function showValues(at = null) {
  if (!many()) return;
  for (const row of byId("builder-tags").children) {
    const now = at?.get(Number(row.dataset.slot)) ?? values.get(Number(row.dataset.slot));
    row
      .querySelector(".tag-value")
      .replaceChildren(...(now ? [el("b", { text: now.text }), el("span", { text: ` ${now.month}` })] : []));
  }
}

/* ---- The charts ---- */

/** The dates of the series on show; the period is within them. */
function period() {
  const on = state.items.filter((x) => !x.hidden).map((x) => catalog.get(x.id));
  const list = on.length
    ? on
    : state.items.length
      ? state.items.map((x) => catalog.get(x.id))
      : [catalog.get("pce")];
  const first = list.map((e) => e.first).sort()[0];
  const last = list
    .map((e) => e.last)
    .sort()
    .at(-1);
  return { first, last, shown: span(state.range, first, last, 1) };
}

const monthsBetween = (a, b) => {
  const out = [];
  for (let m = a; m <= b; m = shift(m, 1)) out.push(m);
  return out;
};
function fillMonths(select, months, chosen, before = []) {
  const wanted = `${months[0]} ${months.at(-1)} ${before.length}`;
  if (select.dataset.filled !== wanted) {
    select.replaceChildren(
      ...before,
      ...months.toReversed().map((m) => el("option", { value: m, text: month(m) })),
    );
    select.dataset.filled = wanted;
  }
  select.value = chosen;
}

/** The lines of the series on show, with their values, and why any is not drawn. */
function linesFor(shown) {
  const notes = new Map();
  const at = state.base || shown.from;
  const lines = [];
  for (const item of state.items) {
    const entry = catalog.get(item.id);
    const why = view.options(entry, state.freq).find((o) => o.key === item.rate)?.why;
    if (!view.drawable(entry, item.rate, state.freq)) {
      notes.set(
        item,
        `not drawn: ${why ?? (state.freq === "q" ? "monthly series, not averaged" : "not available")}`,
      );
      continue;
    }
    if (item.hidden) continue;
    const file = files.get(item.id);
    if (!file) continue;
    const points = view.points(entry, file, item.rate, state.freq, at);
    if (!points.some((p) => p.value !== null && p.month >= shown.from && p.month <= shown.to)) {
      notes.set(
        item,
        item.rate === "idx" && points.length
          ? `not drawn: no value in ${state.freq === "q" ? quarterName(view.quarterOf(at)) : month(at)}, the month set to 100`
          : "no value in this period",
      );
      continue;
    }
    lines.push({
      entry,
      rate: item.rate,
      slot: item.slot,
      points,
      unit: view.unitOf(entry, item.rate),
      rateLabel: view.rateLabel(entry, item.rate, state.freq),
      unitLabel: view.unitLabel(entry, item.rate, state.freq, at),
    });
  }
  return { lines, notes, at };
}

const periodName = (m) => (state.freq === "q" ? quarterName(view.quarterOf(m)) : month(m));
const hasGap = (l, m) =>
  Boolean(
    (l.entry.gaps && m in l.entry.gaps) ||
    (l.entry.family === "cpi" && state.freq === "m" && m in data.unpublished.cpi),
  );
const gapsOf = (lines) => ({
  ...Object.assign({}, ...lines.map((l) => l.entry.gaps ?? {})),
  ...(lines.some((l) => l.entry.family === "cpi") && state.freq === "m" ? data.unpublished.cpi : {}),
});
const open = new Set(); // "Numbers in this chart" tables left open

function block(chart, shown, at) {
  const id = `builder-plot-${chart.key}`;
  const s = { freq: state.freq, base: at };
  const holder = el("div", { class: "plot", id });
  const readout = el("p", { class: "chart-readout", "aria-live": "polite" });
  const quarters = state.freq !== "q" && chart.lines.every((l) => view.byQuarter(l.entry)); // then a period is a quarter
  const periodName = (m) => (state.freq === "q" || quarters ? quarterName(view.quarterOf(m)) : month(m));
  const node = el(
    "section",
    { class: "builder-chart", "aria-label": view.title(chart) },
    el("h2", { text: view.title(chart) }),
    el("p", { class: "subtitle", text: view.subtitle(chart, s, shown) }),
    readout,
    holder,
  );
  return {
    node,
    holder,
    readout,
    finish(width) {
      const made = drawLines(chart, shown, {
        width,
        letters: width < 560,
        reference: view.reference(chart.unit, data, chart.lines),
        gaps: gapsOf(chart.lines),
        hasGap,
        label: view.title(chart),
      });
      if (!made) return;
      const { figure, rows, lines } = made;
      holder.replaceChildren(figure);
      const named = (l) =>
        `${l.entry.name}${!view.told(l) || l.rate === "idx" ? "" : `${l.entry.labels ? "," : ""} ${l.rateLabel}`}`;
      const state = (l, m) => {
        const s = view.statusAt(l.entry, m);
        return s && `, ${s}`;
      };
      const when = (l, m) => (view.byQuarter(l.entry) ? quarterName(view.quarterOf(m)) : periodName(m)); // a quarter by its name
      const of = (l, m) => (when(l, m) === periodName(m) ? "" : ` (${when(l, m)})`); // beside months
      const say = (r) =>
        `${periodName(r.month)}: ${lines
          .map((l, i) =>
            r.values[i] === undefined
              ? null
              : `${named(l)} ${view.text(r.values[i], l.entry, l.rate)}${r.values[i] === null ? "" : `${of(l, r.month)}${state(l, r.month)}`}`,
          )
          .filter(Boolean)
          .join("; ")}`;
      // at rest, each series at its own latest month: indexes are released on different days
      const ends = lines.map((l) => ({ l, p: l.shown.findLast((p) => p.value !== null) }));
      const same = new Set(ends.map((e) => when(e.l, e.p.month))).size === 1;
      const rest = `${same ? `${when(ends[0].l, ends[0].p.month)}: ` : ""}${ends.map(({ l, p }) => `${named(l)} ${view.text(p.value, l.entry, l.rate)}${same ? state(l, p.month) : ` (${when(l, p.month)}${state(l, p.month)})`}`).join("; ")}`;
      if (many()) {
        for (const { l, p } of ends)
          values.set(l.slot, {
            text: view.text(p.value, l.entry, l.rate),
            month: `${when(l, p.month)}${state(l, p.month)}`,
          });
        // the list above the charts shows the values, so the line here names only the month
        const point = (r) =>
          showValues(
            r &&
              new Map(
                lines.map((l, i) => [
                  l.slot,
                  {
                    text:
                      r.values[i] === undefined || r.values[i] === null
                        ? "–"
                        : view.text(r.values[i], l.entry, l.rate),
                    month: `${when(l, r.month)}${(r.values[i] ?? null) === null ? "" : state(l, r.month)}`,
                  },
                ]),
              ),
          );
        fig.crosshair(
          figure,
          rows,
          (r) => `${periodName(r.month)}: values in the list above.`,
          readout,
          undefined,
          "Latest values are in the list above.",
          point,
        );
      } else fig.crosshair(figure, rows, say, readout, undefined, rest);
      fig.describe(
        holder,
        figure,
        `Line chart: ${view.title(chart)}. ${view.subtitle(chart, s, shown)} Latest, ${rest}.`,
        [
          state.freq === "q" || quarters ? "Quarter" : "Month",
          ...lines.map((l) => `${l.entry.name}, ${l.unitLabel}`),
        ],
        rows.map((r) => [
          periodName(r.month),
          ...r.values.map((v, i) =>
            v === undefined
              ? ""
              : `${view.number(v, lines[i].entry, lines[i].rate)}${v === null ? "" : state(lines[i], r.month)}`,
          ),
        ]),
      );
      const table = byId(`${id}-numbers`);
      table.open = open.has(chart.key);
      table.addEventListener("toggle", () => (table.open ? open.add(chart.key) : open.delete(chart.key)));
    },
  };
}

/** The downloads work only when a chart is on show; the text in its place says why. */
function downloads(on, csv = on) {
  for (const [b, can] of [
    [document.querySelector('[data-csv-view="builder-view"]'), csv],
    [byId("builder-png"), on],
  ]) {
    b.disabled = !can;
    if (can) b.removeAttribute("aria-describedby");
    else b.setAttribute("aria-describedby", on ? "builder-nofile" : "builder-charts");
  }
}
/** The note beside the button: what is shown but in no file, by its publisher, with the publisher's page. */
function noFile(lines) {
  const out = [
    ...Map.groupBy(
      lines.filter((l) => l.entry.download === false).map((l) => l.entry),
      (e) => e.page,
    ),
  ];
  byId("builder-nofile").hidden = !out.length;
  byId("builder-nofile").replaceChildren(
    ...out.flatMap(([page, entries], i) => [
      `${i ? " " : ""}${view.NO_FILE[entries[0].family] ?? view.NO_FILE.other} is shown but not in the CSV. `,
      el("a", { href: page, text: "Available from the Bank" }),
      ".",
    ]),
  );
}
const NO_QUARTERS =
  "Quarterly averages are not available for these series, which are shown at their own dates.";
let asked = 0; // the latest request for files: an older one never draws, nor says it failed
let current = null; // {lines, charts, shown, at}: what is on show, for the downloads
function draw() {
  // a chart of monthly series only is never left empty at Quarterly
  const quarters = !state.items.length || view.hasQuarters(state.items, catalog);
  if (state.freq === "q" && !quarters) {
    state.freq = lastFreq = "m";
    state.items = view.toFrequency(state.items, "m", catalog);
    message = [message, "The chart is monthly because these series have no quarterly values."]
      .filter(Boolean)
      .join(" ");
  }
  const { first, last, shown } = period();
  state.rate = view.commonRate(state.items);
  save();
  const missing = state.items.filter((x) => !x.hidden && !files.has(x.id)).map((x) => x.id);
  const { lines, notes, at } = linesFor(shown);
  drawTags(notes);
  const turn = ++asked;
  // settings
  const root = byId("builder-settings");
  for (const o of root.querySelectorAll('select[name="rate"] option')) {
    // "Each its own" describes a mix; it is not a rate to choose
    o.hidden = o.value
      ? state.freq === "q"
        ? ["6m", "3m", "mm"].includes(o.value)
        : o.value === "qq"
      : state.rate !== "";
    const none =
      Boolean(o.value) &&
      state.items.length > 0 &&
      view.without(state.items, o.value, catalog, state.freq).length === state.items.length;
    o.disabled = o.hidden || none || !o.value;
    if (o.value)
      o.textContent = `${view.RATES[o.value]}${none && !o.hidden ? " (no series here has it)" : ""}`;
  }
  const quarterly = root.querySelector('button[name="freq"][value="q"]');
  quarterly.disabled = !quarters;
  if (quarters) quarterly.removeAttribute("aria-describedby");
  else quarterly.setAttribute("aria-describedby", "builder-off");
  byId("builder-off").hidden = quarters;
  byId("builder-off").textContent = quarters ? "" : NO_QUARTERS;
  root.querySelector('[data-setting="base"]').hidden = !usesIndex();
  const months = monthsBetween(first, last);
  fillMonths(root.querySelector('select[name="base"]'), months, state.base, [
    el("option", { value: "", text: "First month shown" }),
  ]);
  if (state.base && !months.includes(state.base)) root.querySelector('select[name="base"]').value = "";
  sync([`${month(shown.from)} to ${month(shown.to)}`]);
  showDates(shown);
  // the menu names the ready-made chart on show, or "Choose a chart" once the series differ
  byId("builder-ready").value = view.readyFor(view.encode(state.items));
  reset.hidden = isFresh();
  // charts
  const box = byId("builder-charts");
  if (missing.length) {
    // the last chart never stays under the new series' names; its height does, so the page is still
    box.style.minHeight = `${box.offsetHeight}px`;
    showLoading(box, "the series");
    downloads(false);
    Promise.all(missing.map(load)).then(
      () => (turn === asked ? draw() : null),
      () => (turn === asked ? showFailed(box, draw, "a series") : null),
    );
    return;
  }
  box.style.minHeight = "";
  const charts = view.charts(lines);
  current = { lines, charts, shown, at };
  values.clear();
  downloads(charts.length > 0, view.inFiles(lines).length > 0);
  noFile(lines);
  if (!charts.length)
    box.replaceChildren(
      el("p", {
        class: "state-empty",
        text: state.items.length ? "No data for this selection." : "No series selected.",
      }),
    );
  else {
    const blocks = charts.map((c) => block(c, shown, at));
    box.replaceChildren(...blocks.map((b) => b.node));
    const width = Math.max(260, Math.floor(box.clientWidth));
    for (const b of blocks) b.finish(width);
  }
  showValues();
  const from = view.sources(lines.map((l) => l.entry).filter((e, i, all) => all.indexOf(e) === i));
  byId("builder-sources").replaceChildren(
    ...from.map((s) =>
      el(
        "li",
        {},
        `${s.names.join("; ")}: `,
        el("a", { href: `${base}methods/#${s.anchor}`, text: s.text }),
        ...(s.credit
          ? [`. ${view.creditText(s)} `, el("a", { href: s.page, text: "Publisher’s page" })]
          : ["."]),
      ),
    ),
  );
  register("builder-view", () => view.table(lines, state.freq, shown));
}

/* ---- Adding a series: a search box with a grouped list (combobox) ---- */

const input = byId("builder-search");
const list = byId("builder-list");
const topic = byId("builder-topic");
let options = [];
let active = -1;
function openList() {
  const full = state.items.length >= data.most;
  const groups = view.search(data.catalog, input.value, topic.value);
  options = [];
  const parts = groups.map((g, n) => {
    const box = el(
      "div",
      { role: "group", "aria-labelledby": `builder-group-${n}` },
      el("div", {
        class: "finder-group",
        id: `builder-group-${n}`,
        role: "presentation",
        text: view.topicOf(g),
      }),
    );
    for (const e of g.entries) {
      const has = state.items.some((x) => x.id === e.id);
      const option = el(
        "div",
        {
          role: "option",
          id: `builder-option-${options.length}`,
          class: "finder-option",
          "aria-selected": "false",
        },
        el("span", { class: "option-name", text: e.name }),
        ...(has ? [el("span", { class: "option-note", text: "in the chart" })] : []),
        ...(e.explain ? [el("span", { class: "option-explain", text: e.explain })] : []),
      );
      if (full) option.setAttribute("aria-disabled", "true");
      option.addEventListener("click", () => choose(e));
      options.push({ node: option, entry: e });
      box.append(option);
    }
    return box;
  });
  const top = full
    ? [
        el("p", {
          class: "finder-full",
          role: "presentation",
          text: `The chart holds up to ${data.most} series. Remove one to add another.`,
        }),
      ]
    : [];
  list.replaceChildren(
    ...top,
    ...(parts.length
      ? parts
      : [
          el("div", {
            class: "finder-full",
            role: "option",
            "aria-disabled": "true",
            "aria-selected": "false",
            text: "No series found. Try another word.",
          }),
        ]),
  );
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
  list.scrollTop = 0;
  point(input.value.trim() && options.length ? 0 : -1);
}
function closeList() {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  active = -1;
}
function point(i) {
  options[active]?.node.setAttribute("aria-selected", "false");
  active = i;
  const now = options[active];
  if (!now) return input.removeAttribute("aria-activedescendant");
  now.node.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", now.node.id);
  now.node.scrollIntoView({ block: "nearest" });
}
function choose(entry) {
  // a new series takes the rate the others share
  const got = view.add(state.items, entry, view.commonRate(state.items) || undefined);
  state.items = view.toFrequency(got.items, state.freq, catalog);
  message = got.added ? `Added ${entry.name}.` : got.why;
  if (got.added) input.value = "";
  closeList();
  draw();
  input.focus();
}
input.addEventListener("input", () => {
  topic.value = ""; // a search looks everywhere
  openList();
});
topic.addEventListener("change", () => {
  input.value = "";
  input.focus();
  openList();
});
input.addEventListener("click", () => (list.hidden ? openList() : null));
input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (list.hidden) openList();
    if (options.length)
      point(
        e.key === "ArrowDown" ? (active + 1) % options.length : (active <= 0 ? options.length : active) - 1,
      );
  } else if (e.key === "Enter" && !list.hidden && options[active]) {
    e.preventDefault();
    choose(options[active].entry);
  } else if (e.key === "Escape") {
    if (list.hidden) input.value = "";
    closeList();
  }
});
input.addEventListener("blur", () =>
  setTimeout(() => {
    if (document.activeElement !== input) closeList();
  }, 100),
);
list.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse") e.preventDefault();
}); // the box keeps the focus

/* ---- Settings, dates, ready-made charts, downloads ---- */

const sync = toolbar("builder-settings", state, () => {
  let said = "";
  // a new frequency keeps each series' rate where it can; otherwise the one rate was changed
  if (state.freq !== lastFreq) state.items = view.toFrequency(state.items, state.freq, catalog);
  else if (state.rate) {
    const stay = view.without(state.items, state.rate, catalog, state.freq);
    const before = state.items.length;
    state.items = view.rateForAll(state.items, state.rate, catalog, state.freq);
    said = [
      stay.length
        ? `${view.RATES[state.rate]} for the series that have it. ${stay.map((x) => `${x.name} stayed ${x.shown}${x.rate === "val" ? "" : ` (${x.why})`}`).join("; ")}.`
        : "",
      state.items.length < before ? "Series selected twice at the same rate are shown once." : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  lastFreq = state.freq;
  message = said;
  draw();
});
let lastFreq = state.freq;
// the settings bar's own Reset knows only its menus; this page's also returns the series and dates
const reset = byId("builder-settings").querySelector(".reset-settings").cloneNode(true);
byId("builder-settings").querySelector(".reset-settings").replaceWith(reset);
reset.id = "builder-reset";
reset.classList.remove("reset-settings");
function startAgain() {
  Object.assign(state, freshState());
  lastFreq = "m";
  message = "Back to headline PCE.";
  draw();
}
reset.addEventListener("click", () => {
  startAgain();
  input.focus();
});
const showDates = dateControl("builder-dates", period, (value) => {
  state.range = value;
  draw();
});
byId("builder-ready").addEventListener("change", (e) => {
  const chosen = view.READY.find(([id]) => id === e.target.value);
  if (!chosen) return startAgain(); // "Choose a chart": the page as it first opens
  state.items = view.toFrequency(view.decode(chosen[2].join("."), catalog), state.freq, catalog);
  message = "";
  draw();
});
const flash = (button, text) => {
  const before = button.dataset.label ?? (button.dataset.label = button.textContent);
  button.textContent = text;
  setTimeout(() => (button.textContent = before), 2000);
};
byId("builder-copy").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(location.href);
    flash(e.target, "Link copied");
  } catch {
    flash(e.target, "Copy failed. Use the address bar");
  }
});
byId("builder-png").addEventListener("click", async (e) => {
  if (!current?.charts.length) return flash(e.target, "Nothing to download");
  const { charts, shown, at, lines } = current;
  try {
    const { toPng } = await import("./builder-png.js");
    const blob = await toPng(
      charts.map((c) => ({
        title: view.title(c),
        subtitle: view.subtitle(c, { freq: state.freq, base: at }, shown),
        height: 380,
        draw: (width) => {
          const { figure } = drawLines(c, shown, {
            width,
            reference: view.reference(c.unit, data, c.lines),
            gaps: gapsOf(c.lines),
            hasGap,
            label: view.title(c),
          });
          return figure.tagName.toLowerCase() === "svg" ? figure : figure.querySelector("svg");
        },
      })),
      [
        `Sources. ${view
          .sources(lines.map((l) => l.entry).filter((x, i, all) => all.indexOf(x) === i))
          .map(view.sourceText)
          .join(" ")}`,
        `US Economic Monitor, ${location.origin}${base}`,
      ],
    );
    const link = el("a", {
      href: URL.createObjectURL(blob),
      download: `chart-${shown.from}-to-${shown.to}.png`,
    });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    flash(e.target, "Image downloaded");
  } catch {
    flash(e.target, "The image could not be made");
  }
});

draw();
onWidth(byId("builder-charts"), () => draw());
