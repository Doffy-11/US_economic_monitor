// The Compare tables: the sortable table, By month and the shared measure panel. What differs
// between the monitors comes from compare-settings.js.
// Every rate shown comes from the pipeline.
import { register } from "./csv.js";
import { day, month, rate, rateOf, shortMonth } from "./format.js";
import { el } from "./dom.js";
import { dashNote, rowNote } from "./gaps.js";
import { chevron, nameWithIcon } from "./icons.js";
import { addLink } from "./builder-view.js";
import { toolbar } from "./toolbar.js";
import {
  fitBox,
  fitMonths,
  panelByView,
  placePanel,
  refitPanel,
  showFailed,
  showLoading,
  watchBox,
  wide,
} from "./table-ui.js";
import { getData } from "./load.js";
import * as url from "./url.js";
import { compareView, quarterLabel, withGaps } from "./alternatives-view.js";
import { COMPARE } from "./compare-settings.js";
import { colorer, key as toneKey } from "./tones.js";
import { drawShades, monthEnds, monthRange, panel, panelBounds } from "./breakdown-view.js";
import { DEFAULT_RANGE, dateControl, span as spanOf, valid } from "./ranges.js";
import { drawSeries } from "./series-panel.js";

const data = JSON.parse(document.getElementById("alt-data").textContent);
const settings = COMPARE[data.monitor];
const alt = compareView(settings);
const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
const byId = (id) => document.getElementById(id);
const fmt = (v, k = "yy") => rateOf(k, v);
const mixed = settings.mixed ?? null; // rows of different units: labor-format.js writes them
const KEYS = Object.keys(alt.RATES);
const overTime = () => state.view !== "rates"; // By month or By quarter

const state = Object.fromEntries(
  Object.entries(alt.SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]),
);
// An address written before December 2026 names no open group: it opens the view it had then, with PCE
// and CPI open and, on wide screens, the panel of PCE. New addresses always say what is open.
const OLD = Boolean(settings.old) && url.any("alt-") && url.get("alt-open", (v) => v !== null, null) === null;
const wideThen = OLD && !overTime() && window.matchMedia("(min-width: 88rem)").matches;
// the panel is closed at first, so that the table has the full width
state.row = url.get(
  "alt-row",
  (v) => v === "none" || alt.rows(data).some((r) => r.id === v),
  wideThen ? settings.old.row : null,
);
if (state.row === "none") state.row = null;
state.query = url.get("alt-q", (v) => typeof v === "string" && v.length <= 40, "");
state.range = url.get("alt-range", valid, DEFAULT_RANGE);

const cache = new Map();
const load = (path) => {
  // a failed load is forgotten, so Retry fetches again
  if (!cache.has(path))
    cache.set(
      path,
      getData(path).catch((e) => {
        cache.delete(path);
        throw e;
      }),
    );
  return cache.get(path);
};
let history = null;

function save() {
  for (const [key, setting] of Object.entries(alt.SETTINGS))
    url.set(setting.name, state[key], setting.fallback);
  url.set("alt-row", state.row ?? "", "");
  url.set("alt-q", state.query, "");
  url.set("alt-range", state.range, DEFAULT_RANGE);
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
state.open = OLD
  ? alt.openFromOld(data, url.get("alt-shut", idsOnly, null), url.get("alt-closed", idsOnly, null))
  : alt.decodeOpen(data, url.get("alt-open", idsOnly, "none"));
for (const name of ["alt-shut", "alt-closed"]) url.set(name, "", "");
// By month ends by default at the latest month of the main groups (a market series can run a
// month ahead); later months stay selectable
const LAST_CORE = alt.lastCoreMonth(data);
state.pto = url.get("alt-to", isMonth, LAST_CORE);
state.pfrom = url.get("alt-from", isMonth, monthRange(data.all_months, null, state.pto)[0]);
// By quarter has its own ends, on quarter ends (a quarter is its last month)
const QUARTERS = data.all_months.filter((m) => /-(03|06|09|12)$/.test(m));
const LAST_QUARTER = settings.quarters ? alt.lastCoreMonth(data, settings.quarters) : null;
if (settings.quarters) {
  state.qto = url.get("alt-qto", (v) => QUARTERS.includes(v), LAST_QUARTER);
  state.qfrom = url.get("alt-qfrom", (v) => QUARTERS.includes(v), monthRange(QUARTERS, null, state.qto)[0]);
}
const saveMonths = () => {
  if (settings.quarters) {
    url.set("alt-qto", state.qto, LAST_QUARTER);
    url.set("alt-qfrom", state.qfrom, monthRange(QUARTERS, null, state.qto)[0]);
  }
  url.set("alt-month", state.month, "latest");
  url.set("alt-to", state.pto, LAST_CORE);
  url.set("alt-from", state.pfrom, monthRange(data.all_months, null, state.pto)[0]);
};
const firstMonth = (id) => {
  if (!history) return null;
  const k = history.rows[id]?.[settings.rate] ?? [];
  const i = k.findIndex((v) => v !== null);
  return i < 0 ? null : history.months[i];
};
const needHistory = () => {
  if (history) return false;
  load(settings.files.history).then(
    (h) => {
      history = alt.ready(data, h);
      draw();
    },
    () => showFailed(byId("alt-count"), draw, "the months"),
  );
  return true;
};
const QUARTER_TAGS = {
  "3m": { text: "q/q ann.", title: "Quarter on quarter, annualized: not a 3-month rate" },
  "6m": { text: "2q ann.", title: "Two quarters, annualized: not a 6-month rate" },
  yy: { text: "4q", title: "Four quarters" },
};
const avgHead = () => `${data.average_years.join("–")} avg.`;

/** Rows of different units: the widths of the columns; each group has its own headings (`headRow`). */
function widths() {
  const node = byId("alt-table");
  node.querySelector("colgroup")?.remove();
  node.tHead.hidden = true;
  node.prepend(
    el(
      "colgroup",
      {},
      el("col"),
      ...[0, 1, 2, 3]
        .filter((i) => !narrow.matches || i !== settings.phones)
        .map(() => el("col", { class: "value" })),
      el("col", { class: "when" }),
    ),
  );
}
/** The heading of a group: its name with the unit, and its own column headings, which sort it. On phones
 * the name has a line of its own, above the headings. */
function headRow(line, toggle) {
  const heads = mixed.headsOf(line.first);
  const cells = heads.columns
    .map((c, i) => {
      if (narrow.matches && i === settings.phones) return null;
      if (!c) return el("td", { class: "num" });
      const [k, long, short] = c;
      const id = `${line.id}.${k}`;
      const full = mixed.headOf(heads, [k, long]);
      const word = full;
      const b = el("button", {
        type: "button",
        class: "sort",
        value: id,
        text: short,
        ...(short !== long ? { title: word, "aria-label": `${short}: ${word}` } : {}),
      });
      b.addEventListener("click", () => {
        state.sort = state.sort === id ? "groups" : id;
        if (state.sort === id && line.more) state.open.sections.add(line.id); // sorting shows the whole group
        draw();
        byId("alt-table").querySelector(`.sort[value="${id}"]`)?.focus();
      });
      return el(
        "th",
        { scope: "col", class: "num", "aria-sort": state.sort === id ? "descending" : "none" },
        b,
      );
    })
    .filter(Boolean);
  cells.push(
    el("th", {
      scope: "col",
      class: "num when",
      text: line.first.frequency === "quarterly" ? "Quarter" : "Month",
    }),
  );
  if (!narrow.matches)
    return [el("tr", { class: "section-row own-heads" }, el("th", { scope: "colgroup" }, toggle), ...cells)];
  return [
    el(
      "tr",
      { class: "section-row own-heads name-line" },
      el("th", { scope: "colgroup", colspan: String(cells.length + 1) }, toggle),
    ),
    el("tr", { class: "own-heads head-line" }, el("td"), ...cells),
  ];
}

function head(months, period) {
  if (mixed && !months) return widths();
  byId("alt-table").querySelector("colgroup")?.remove();
  byId("alt-table").tHead.hidden = false;
  const cells = [el("th", { scope: "col", class: "cat", text: "Measure" })];
  if (months)
    period.forEach((m) =>
      cells.push(
        el("th", {
          scope: "col",
          class: "num month",
          text: state.view === "quarters" ? quarterLabel(m).replace(" 20", " ") : shortMonth(m),
        }),
      ),
    );
  else {
    for (const k of KEYS) {
      const b = el("button", { type: "button", class: "sort", value: k, text: alt.RATES[k] });
      b.addEventListener("click", () => {
        state.sort = state.sort === k ? "groups" : k;
        draw();
      });
      cells.push(
        el(
          "th",
          {
            scope: "col",
            class: `num rate-${k}${k === settings.phones ? " wide" : ""}`,
            "aria-sort": state.sort === k ? "descending" : "none",
          },
          b,
        ),
      );
    }
  }
  // By month: a month-wide column, its heading on two lines ("2016–19" over "avg.")
  const [y0, y1] = data.average_years ?? [];
  if (state.avg === "on")
    cells.push(
      months
        ? el(
            "th",
            { scope: "col", class: "num month avg", title: avgHead() },
            el("span", { class: "line", text: `${y0}–${String(y1).slice(2)}` }),
            el("span", { class: "line", text: "avg." }),
          )
        : el("th", { scope: "col", class: "num wide avg", text: avgHead() }),
    );
  if (!months) cells.push(el("th", { scope: "col", class: "num when", text: "Month" })); // always, and last
  byId("alt-table").tHead.replaceChildren(el("tr", {}, ...cells));
}

const narrow = window.matchMedia("(max-width: 40rem)"); // as in the styles (.wide)
narrow.addEventListener("change", () => draw());
function draw() {
  const months = overTime();
  const quarters = state.view === "quarters";
  const period = quarters
    ? monthRange(QUARTERS, state.qfrom, state.qto)
    : monthRange(data.all_months, state.pfrom, state.pto);
  if (quarters) [state.qfrom, state.qto] = [period[0], period.at(-1)];
  else [state.pfrom, state.pto] = [period[0], period.at(-1)];
  const name = quarters ? quarterLabel : month;
  save();
  const bar = byId("alt-settings");
  bar.querySelector('[data-setting="month"]').hidden = months;
  if (settings.colors.kind === "history") bar.querySelector('[data-setting="color"]').hidden = !months;
  for (const k of ["pfrom", "pto"]) bar.querySelector(`[data-setting="${k}"]`).hidden = !months || quarters;
  for (const k of settings.quarters ? ["qfrom", "qto"] : [])
    bar.querySelector(`[data-setting="${k}"]`).hidden = !quarters;
  bar.querySelector('[data-setting="mrate"]').hidden = !months;
  // "More options" only when it has something to show (the average column, in both views)
  const more = bar.querySelector(".more-options");
  if (more) more.hidden = ![...byId("alt-settings-more").querySelectorAll(".tool")].some((t) => !t.hidden);
  sync();
  // the latest month comes with the page; other months and By month need the history
  const past = months || state.month !== "latest";
  if (past && needHistory()) {
    showLoading(byId("alt-count"), "the months");
    if (state.row) drawPanel(); // the panel says it is loading too
    return;
  }
  const grouped = Boolean(mixed) || state.sort === "groups"; // different units: sorted inside a group only
  // monthly and quarterly measures are each in the view of their own rhythm
  const list =
    past && !months
      ? alt.atMonth(data, history, state.month)
      : alt
          .rows(data)
          .filter((r) => !months || !settings.quarters || (r.frequency === "quarterly") === quarters);
  const searching = state.query.trim() !== "";
  // sorting covers every measure, open or not; a search keeps the matches
  const found = alt.search(data, list, state.query);
  const shown = alt.sorted(data, mixed ? "groups" : state.sort, found, data.released);
  const key = months ? state.mrate : null;
  const missing = []; // [reason, month, quarterly], one for each dash
  const marks = new Map(); // By month: status -> what it means, for the values on show
  const note = (r, m, k) => {
    const why = alt.reason(r, m, k, data.unpublished, month, firstMonth(r.id));
    // gaps in the data have a sentence under the table, and their reason in the measure's panel; dashes that
    // come with the kind of series (a share has no m/m, a quarterly series none) count for the panel only
    if (!alt.structural(why)) missing.push([why, m, r.frequency === "quarterly"]);
    return el("span", { title: why, text: "–" });
  };
  // a level (expectation, index, contribution) shows its own units; a rate is a percent. By
  // month shows numbers only: the units are next to the name.
  const number = (r, v, k) =>
    mixed ? mixed.cell(r, v, k) : r.unit === "level" ? rate(v, r.digits ?? 1) : fmt(v, k);
  // "index" goes under its value, as a tag: beside it, it made the table wider than its box
  const text = (r, v, k) =>
    mixed
      ? mixed.cell(r, v, k)
      : r.unit === "level"
        ? `${number(r, v, k)}${r.unit_label === "%" ? "%" : r.unit_label === "index" ? "" : ` ${r.unit_label}`}`
        : number(r, v, k);
  const cell = (r, m, k, v, cls) => {
    const td = el(
      "td",
      { class: cls },
      v === null || v === undefined ? note(r, m, k) : months ? number(r, v, k) : text(r, v, k),
    );
    const status = months && v !== null && v !== undefined ? alt.statusAt(r, m) : "";
    if (status) {
      // a small letter beside the value, in the space between the columns: the numbers stay in line
      td.append(
        el("span", { class: "mark", title: status, "aria-hidden": "true", text: status[0] }),
        el("span", { class: "visually-hidden", text: ` ${status}` }),
      );
      marks.set(
        status,
        status === "to date"
          ? `the average ${r.through ? `through ${day(r.through)}` : "of the month to date"}`
          : "subject to revision by the publisher",
      );
    }
    return td;
  };
  const color = months && state.color === "on" ? colorer(settings, data, history, key) : null;
  head(months, period);
  const body = [];
  // a heading row spans the columns on show: phones leave out m/m and the average in Rates, and a
  // row that counts them would make the table's fixed widths share space with a column nobody sees
  const span = months
    ? period.length + 1 + (state.avg === "on" ? 1 : 0)
    : KEYS.length + 2 + (narrow.matches ? -1 : state.avg === "on" ? 1 : 0);
  const lines = grouped
    ? alt.layout(data, shown, state.open, searching, mixed ? alt.tree(months ? "groups" : state.sort) : null)
    : shown.map((r) => ({ kind: "row", id: r.id, row: r, level: 0 }));
  for (const line of lines) {
    if (line.kind !== "row") {
      // the whole heading line is one button: arrow, name, and the number of measures. It is plain
      // text when there is nothing to open: no measure beyond the key rows, or a search, which
      // opens every heading that holds a match
      const own = mixed && lines[lines.indexOf(line) + 1].row; // a row of the group: all have its unit
      const unit =
        own && (months ? mixed.figureOf(own, key) : (mixed.headsOf(own).title ?? mixed.headsOf(own).unit));
      const basis = own && data.groups.find((g) => g.section === line.id).basis; // what the numbers are, where the monitor says it
      const whole =
        own &&
        data.groups.find((g) => g.section === line.id).rows.every((r) => r.publisher === own.publisher); // one publisher for the group
      const words = [
        el("span", {
          class: basis ? "head-name full" : "head-name",
          text: own
            ? basis
              ? `${line.label}, ${basis}: ${unit.replace(/^(rate|level), /, "")}`
              : unit === "ratio"
                ? `${line.label}, ratio`
                : `${line.label}, ${unit}`
            : line.label,
        }),
        el("span", {
          class: "count",
          text: `${own?.publisher && whole ? `${data.publishers[own.publisher]} · ` : ""}${searching ? `${line.found} of ` : ""}${line.count} ${line.count === 1 ? "measure" : "measures"}`,
        }),
      ];
      if (mixed && !months) words.splice(0, 2, el("span", { class: "head-words" }, ...words)); // the second under the first
      const fixed = searching || !line.more;
      const toggle = fixed
        ? el("div", { class: "head-toggle fixed", "data-kind": line.kind, "data-id": line.id }, ...words)
        : el(
            "button",
            {
              type: "button",
              class: "head-toggle",
              "aria-expanded": String(line.open),
              "data-kind": line.kind,
              "data-id": line.id,
            },
            chevron(),
            ...words,
          );
      const set = line.kind === "section" ? state.open.sections : state.open.groups;
      if (!fixed)
        toggle.addEventListener("click", () => {
          if (set.has(line.id)) {
            set.delete(line.id);
            if (state.sort.startsWith(`${line.id}.`)) state.sort = "groups"; // closed: back to its key rows
          } else set.add(line.id);
          draw();
          // keep the keyboard where it was
          byId("alt-table")
            .querySelector(`.head-toggle[data-kind="${line.kind}"][data-id="${line.id}"]`)
            ?.focus();
        });
      if (mixed && !months) body.push(...headRow({ ...line, first: own }, toggle));
      else
        body.push(
          el(
            "tr",
            { class: line.kind === "section" ? "section-row" : "group-row" },
            el("th", { scope: "colgroup", colspan: String(span) }, toggle),
          ),
        );
      continue;
    }
    const r = line.row;
    const pick = el(
      "button",
      { type: "button", class: "pick", "aria-pressed": String(state.row === r.id) },
      nameWithIcon(
        !mixed && months && r.unit === "level" && r.unit_label !== "%"
          ? `${r.name} (${r.unit_label})`
          : (!grouped || searching) && r.long
            ? r.long
            : r.name,
      ),
    );
    if (months) pick.dataset.tip = r.explain; // on screen in the other view
    pick.addEventListener("click", () => choose(r.id));
    const stale =
      mixed && r.status === "stale"
        ? [el("span", { class: "credit", text: `not updated since ${day(r.retrieved)}` })]
        : [];
    // the publisher is in the group's heading where all its rows are the publisher's
    const mixture =
      mixed &&
      r.publisher &&
      !data.groups.find((g) => g.id === r.group).rows.every((x) => x.publisher === r.publisher);
    const credit = mixture
      ? [el("span", { class: "credit", text: data.publishers[r.publisher] }), ...stale]
      : mixed
        ? stale
        : r.publisher
          ? [
              el("span", {
                class: "credit",
                text: `${data.publishers?.[r.publisher] ?? ""}${r.status === "stale" ? ` · not updated since ${day(r.retrieved)}` : ""}`,
              }),
            ]
          : [];
    const name = el(
      "th",
      { scope: "row", class: `cat level-${line.level}` },
      el(
        "div",
        { class: "measure" },
        el(
          "span",
          {},
          pick,
          ...(grouped && !searching
            ? []
            : [" ", el("span", { class: "row-index", text: alt.indexOf(r) ?? "" })]),
        ),
        el("span", { class: "explain", text: r.explain }),
        ...credit,
      ),
    );
    const tr = el("tr", { class: state.row === r.id ? "chosen" : "", "data-id": r.id }, name);
    if (months) {
      const values = alt.monthValues(history, r.id, key, period);
      const shade = (v) =>
        color && (mixed || r.unit === "rate") && v !== null && v !== undefined
          ? ` tone-${color(r, v) || "none"}`
          : "";
      period.forEach((m, i) => tr.append(cell(r, m, key, values[i], `num month${shade(values[i])}`)));
    } else {
      const at = state.month === "latest" ? r.as_of : state.month;
      if (mixed)
        mixed.headsOf(r).columns.forEach((c, i) => {
          if (narrow.matches && i === settings.phones) return;
          const [k] = c ?? [];
          tr.append(
            k
              ? cell(r, at, k, r.rate[k], `num${state.sort === `${r.group}.${k}` ? " sorted" : ""}`)
              : el("td", { class: "num" }),
          );
        });
      else
        for (const k of KEYS) {
          const td = cell(
            r,
            at,
            k,
            r.rate[k],
            `num${k === settings.phones ? " wide" : ""}${k === state.sort ? " sorted" : ""}`,
          );
          // quarterly rows: the 3m and 6m columns hold quarterly rates, labeled in the cell
          const tag =
            r.rate[k] === null
              ? null
              : r.frequency === "quarterly"
                ? QUARTER_TAGS[k]
                : r.unit === "level" && r.unit_label === "index"
                  ? { title: "An index, not a rate", text: "index" }
                  : null;
          if (tag) td.append(el("span", { class: "qtag", title: tag.title, text: tag.text }));
          tr.append(td);
        }
    }
    if (state.avg === "on")
      tr.append(el("td", { class: `num muted${months ? " month" : " wide"}`, text: fmt(r.average) }));
    if (!months) {
      // the month of the value, with its status; no value: a dash, and where the row's data end
      const d = alt.dated(r, state.month === "latest" ? null : state.month);
      const under = d.status || d.latest;
      tr.append(
        el(
          "td",
          { class: "num muted when", text: d.text },
          ...(under ? [el("span", { class: "qtag", text: under.replace(/ (?=\S+$)/, "\u00a0") })] : []),
        ),
      );
    }
    body.push(tr);
  }
  const left = alt.leftOut(state.sort, found);
  if (!shown.length)
    body.push(
      el(
        "tr",
        {},
        el("td", {
          colspan: String(span),
          class: "state-empty",
          text: found.length
            ? `The measures that match are not ${settings.rateName[1]} and cannot be sorted this way.`
            : `No measure matches “${state.query.trim()}”.`,
        }),
      ),
    );
  byId("alt-table").tBodies[0].replaceChildren(...body);
  byId("alt-table").closest(".main-figure").querySelector(".table-tools").hidden = !grouped || searching; // nothing to open or close
  byId("alt-table").classList.toggle("months", months);
  byId("alt-table").classList.toggle("with-average", state.avg === "on");
  byId("alt-legend").hidden = !color;
  drawShades(byId("alt-shades"), toneKey(settings, data, key ?? settings.rate).shades);
  fitMonths(byId("alt-table"), months);
  // the box's scroll mode first, then open on the newest month (a mode change resets the scroll)
  const tableBox = byId("alt-table").closest(".breakdown-scroll");
  fitBox(tableBox);
  tableBox.scrollLeft = months ? tableBox.scrollWidth : 0;
  byId("alt-missing").hidden = !missing.length;
  byId("alt-missing").textContent = dashNote(missing);
  // By month without a color, although colors are on: too few years to say what is high or low
  const young = color && settings.colors.kind === "history" ? youngOf(lines, color) : [];
  byId("alt-marks").hidden = !marks.size && !young.length;
  byId("alt-marks").textContent = [
    ...[...marks].map(([status, means]) => `${status[0]} = ${status}: ${means}.`),
    ...(young.length
      ? [
          `Colors are not shown for series with fewer than ${settings.colors.years} years of data: ${young.join("; ")}.`,
        ]
      : []),
  ].join(" ");
  for (const p of document.querySelectorAll("#alternatives .howto")) p.hidden = p.dataset.view !== state.view;
  byId("alt-grouped").hidden = state.sort === "groups" || (mixed && months);
  const order = grouped
    ? ""
    : state.sort === "release"
      ? ", latest release first"
      : `, ${settings.sortWord.toLowerCase()} ${alt.RATES[state.sort]} first${months ? ", each at its latest month" : ""}`;
  const visible = lines.filter((l) => l.kind === "row").length;
  byId("alt-count").textContent = searching
    ? `${found.length} of ${list.length} measures match “${state.query.trim()}”${order}.`
    : grouped
      ? `${list.length} measures, ${visible === list.length ? "all" : visible} shown.`
      : `${shown.length} measures${order}.`;
  if (left) byId("alt-count").textContent += ` ${left}`;
  // the file holds the rows on show, in their order: a closed group is not in it
  const inView = lines.filter((l) => l.kind === "row").map((l) => l.row);
  byId("alt-nofile").hidden = !inView.some((r) => r.download === false);
  const csv = document.querySelector('[data-csv-view="alt-view"]');
  csv.disabled = !inView.some((r) => r.download !== false); // nothing to put in a file
  byId("alt-title").textContent = months
    ? `${settings.title} by ${quarters ? "quarter" : "month"}, ${mixed ? alt.MONTH_RATES[key][0].toLowerCase() + alt.MONTH_RATES[key].slice(1) : alt.MONTH_RATES[key]}`
    : mixed
      ? settings.title
      : `${settings.title}, ${alt.COLUMNS}`;
  if (mixed)
    byId("alt-subtitle").textContent = months
      ? `${name(period[0])} to ${name(period.at(-1))}. ${settings.quarters ? (quarters ? "Quarterly measures only." : "Monthly measures only.") : ""}`
      : `${state.month === "latest" ? `Latest available ${settings.quarters ? "period" : "month"}` : month(state.month)}. ${settings.headings}`;
  else
    byId("alt-subtitle").textContent = months
      ? `Percent, ${month(period[0])} to ${month(period.at(-1))}; other units are given with the name.`
      : `Percent${state.month === "latest" ? ", latest available month" : `, ${month(state.month)}`}; other units are given with the value.`;
  register("alt-view", () =>
    months
      ? alt.monthsTable(data, inView, key, period, (id) => alt.monthValues(history, id, key, period), {
          release: data.release,
          released: data.released,
          avg: state.avg === "on",
        })
      : alt.table(data, inView, {
          release: data.release,
          released: data.released,
          month: state.month === "latest" ? null : state.month,
          avg: state.avg === "on",
        }),
  );
  if (state.row) drawPanel();
}
/** Rows too young for colors; a group that is all of them is named once. */
function youngOf(lines, color) {
  const out = [];
  for (const [label, rows] of Map.groupBy(
    lines.filter((l) => l.kind === "row").map((l) => l.row),
    (r) => r.groupLabel,
  )) {
    const young = rows.filter((r) => !color.has(r));
    if (young.length === rows.length) out.push(label);
    else out.push(...young.map((r) => r.long ?? r.name));
  }
  return out;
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
  fitMonths(byId("alt-table"), overTime());
  fitBox(box);
  box.scrollLeft = overTime() ? box.scrollWidth : 0;
  refitPanel(panelNode, overTime(), () => (state.row ? drawPanel() : null));
});

/* ---- The measure panel: the rate is chosen here ---- */

const panelNode = byId("alt-detail");
function choose(id) {
  state.row = id;
  panelNode.hidden = false;
  draw();
  placePanel(panelNode, overTime());
  if (!wide() || overTime()) byId("alt-detail-close").focus();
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
/** The dashes of a row in the view on show, each with its reason. */
function dashesOf(row) {
  const why = (m, k) => alt.reason(row, m, k, data.unpublished, month, firstMonth(row.id));
  if (overTime()) {
    const period =
      state.view === "quarters"
        ? monthRange(QUARTERS, state.qfrom, state.qto)
        : monthRange(data.all_months, state.pfrom, state.pto);
    if (!history) return [];
    return alt
      .monthValues(history, row.id, state.mrate, period)
      .flatMap((v, i) =>
        v === null || v === undefined
          ? [{ why: why(period[i], state.mrate), month: period[i], what: null }]
          : [],
      );
  }
  const latest = state.month === "latest";
  if (!latest && !history) return [];
  const at = latest ? row.as_of : state.month;
  const { rate } = latest ? row : alt.atMonth(data, history, at).find((r) => r.id === row.id);
  return (mixed ? mixed.columnsOf(row).map(([k]) => k) : KEYS)
    .filter((k) => rate[k] === null || rate[k] === undefined)
    .map((k) => ({ why: why(at, k), month: at, what: mixed ? mixed.nameOf(row, k) : alt.RATES[k] }));
}
function drawPanel() {
  const row = alt.rows(data).find((r) => r.id === state.row);
  if (!row) return; // closed while its history was loading
  // a share has y/y only; a quarterly series has no m/m (its q/q ann. is in the 3m column)
  const rateKey = mixed
    ? panelKey(row)
    : (row.only ?? (row.frequency === "quarterly" && state.rate === "mm" ? "3m" : state.rate));
  panelNode.hidden = false;
  byId("alt-detail-title").textContent = row.long ?? row.name;
  byId("alt-detail-explain").textContent = row.explain;
  // all four rates here, so phones (which hide m/m in the table) still see it
  const keys = mixed ? KEYS.filter((k) => has(row, k)) : row.only ? [row.only] : KEYS;
  byId("alt-detail-facts").replaceChildren(
    // a month of daily data still running is labeled "to date", with its last day
    el("dt", { text: row.frequency === "quarterly" ? "Latest quarter" : "Latest month" }),
    el("dd", {
      text: row.as_of
        ? `${row.frequency === "quarterly" ? alt.quarterLabel(row.as_of) : month(row.as_of)}${row.to_date ? `, to date (through ${row.through})` : row.preliminary ? ", preliminary" : ""}`
        : "–",
    }),
    ...(row.day ? [el("dt", { text: "Date of the estimate" }), el("dd", { text: day(row.day) })] : []),
    ...keys.flatMap((k) => [
      el("dt", {
        text: mixed
          ? panelRate(row, k)
          : row.unit === "level"
            ? `Value (${row.unit_label})`
            : row.frequency === "quarterly"
              ? ({ "3m": "q/q ann.", "6m": "2q ann.", yy: "4q (y/y)" }[k] ?? alt.RATES[k])
              : alt.RATES[k],
      }),
      el("dd", {
        text:
          row.rate[k] === null
            ? "–"
            : mixed
              ? `${mixed.cell(row, row.rate[k], k)}${mixed.unitText(row, k)}`
              : row.unit === "level"
                ? `${rate(row.rate[k], row.digits ?? 1)}${row.unit_label === "%" ? "%" : ` ${row.unit_label}`}`
                : `${fmt(row.rate[k], k)}%`,
      }),
    ]),
  );
  const why = rowNote(dashesOf(row), row.frequency === "quarterly");
  byId("alt-detail-missing").hidden = !why;
  byId("alt-detail-missing").textContent = why;
  for (const b of document.querySelectorAll("#alt-rates button")) {
    b.setAttribute("aria-pressed", String(b.value === rateKey));
    if (mixed) b.textContent = mixed.shortOf(row, b.value);
    b.hidden = mixed
      ? !has(row, b.value)
      : Boolean(row.only && b.value !== row.only) || (row.frequency === "quarterly" && b.value === "mm");
  }
  byId("alt-rates").hidden = row.unit === "level"; // a level has no rate to choose
  byId("alt-detail-compare").value = state.compare;
  const pairs = settings.compare.when?.(row) ?? true; // like with like only
  byId("alt-detail-compare").closest(".tool").hidden =
    !pairs || (mixed && (rateKey !== "lv" || row.id === settings.compare.id));
  byId("alt-detail-add").href = addLink(
    base,
    row.id,
    mixed
      ? (BUILDER[row.unit]?.[rateKey] ?? { d1: "c1", d3: "c3", d12: "c12" }[rateKey] ?? "val")
      : row.unit === "rate"
        ? rateKey
        : "val",
  );
  // where the numbers come from, linked to the Methods section that explains them
  const from = alt.origin(row, data.publishers);
  byId("alt-detail-origin").textContent = from.text;
  byId("alt-detail-origin").href = `${base}methods/#${from.anchor}`;
  // a Bank's or Treasury's series: its credit, as its terms ask, and the date it was read
  byId("alt-detail-source").textContent = row.credit
    ? `${row.credit.replace(/\.$/, "")}. Retrieved ${day(row.retrieved)}${row.status === "stale" ? "; the latest update could not be retrieved, and these are the most recent data available" : ""}. Not covered by this site’s CC BY license.${row.published ? ` Published ${row.published}; dots mark the dates.` : ""}`
    : `${row.source}.`;
  if (row.page) byId("alt-detail-source").append(" ", el("a", { href: row.page, text: "Publisher’s page" }));
  if (!history) {
    showLoading(byId("alt-detail-chart"), "the history");
    load(settings.files.history).then(
      (h) => {
        history = alt.ready(data, h);
        drawPanel();
      },
      () => showFailed(byId("alt-detail-chart"), drawPanel, "the history"),
    );
    return;
  }
  const h = (id) => ({ months: history.months, ...history.rows[id] });
  const main = settings.compare.id;
  const other =
    state.compare === main && pairs && !(mixed && rateKey !== "lv") && row.id !== main
      ? alt.rows(data).find((r) => r.id === main)
      : null;
  panelDates = panelBounds(h(row.id), rateKey);
  const shown = spanOf(state.range, panelDates.first, panelDates.last);
  showDates(shown);
  const model = panel(
    data,
    row,
    h(row.id),
    { ...state, rate: rateKey, whole: true },
    shown,
    other,
    other ? h(main) : null,
  );
  // a line breaks at a month never published; a survey at its own dates has no such months
  if (mixed || (!row.published && model.kind === "line"))
    for (const line of [model, model.compare].filter(Boolean))
      line.points = withGaps(line.points, line === model && row.frequency === "quarterly");
  // the 2% line is for percent rates and expectations, not shares, indexes or contributions
  const noLine =
    !settings.reference || row.unit === "share" || (row.unit === "level" && row.unit_label !== "%");
  if (noLine) Object.assign(model, { reference: null, referenceLabel: "" });
  Object.assign(model, { title: `${row.name}, ${alt.RATES[rateKey]}`, label: alt.RATES[rateKey] });
  // a level is named and printed in its own unit, not as a y/y in percent
  if (row.unit === "level")
    Object.assign(model, {
      title: row.name,
      label: "value",
      unit: row.unit_label === "%" ? "%" : ` ${row.unit_label}`,
      digits: row.digits ?? 1,
      dots: Boolean(row.published),
    });
  if (mixed)
    Object.assign(model, {
      title: `${row.long}, ${panelRate(row, rateKey)}`,
      label: panelRate(row, rateKey),
      kind: rateKey === "d1" ? "columns" : "line",
      unit: mixed.unitText(row, rateKey),
      write: (v) => mixed.cell(row, v, rateKey),
      level: rateKey === "lv",
    });
  model.status = (m) => alt.statusAt(row, m);
  // a line of this row's own: the FOMC's longer-run growth, on the y/y of real GDP
  const mark =
    settings.mark?.id === row.id && settings.mark.key === rateKey ? data[settings.mark.field] : null;
  if (mark) Object.assign(model, { reference: mark.value, referenceLabel: `${rate(mark.value)}%` });
  if (mixed && settings.quarters && row.frequency === "quarterly") model.when = quarterLabel;
  byId("alt-detail-note").hidden = noLine && !mark;
  drawSeries(byId("alt-detail-chart"), byId("alt-detail-key"), model);
}
for (const b of document.querySelectorAll("#alt-rates button")) {
  b.addEventListener("click", () => {
    state.rate = b.value;
    save();
    drawPanel();
  });
}
/* Rows of different units: the columns a row has, their names in the panel, and the rates of Build a chart */
const has = (row, k) =>
  mixed.columnsOf(row).some(([x]) => x === k) &&
  !(row.unit === "change" && k !== "d1") &&
  (row.rate[k] !== null || !alt.structural(alt.reason(row, row.as_of, k)));
const panelKey = (row) =>
  state.rate !== settings.rate && has(row, state.rate) ? state.rate : mixed.mainOf(row);
const panelRate = (row, k) => mixed.nameOf(row, k);
const PERCENT = { d1: "mm", d3: "3m", d6: "6m", d12: "yy" };
const BUILDER = {
  jobs: { lv: "lvl", d1: "val", d3: "a3", d12: "a12" },
  change: { d1: "val" },
  index: PERCENT,
  wage: PERCENT,
  real: PERCENT,
  nominal: PERCENT,
  pace: PERCENT,
  homes: { ...PERCENT, lv: "val" },
};
let panelDates = null; // the first and last month of the measure on show
const showDates = dateControl(
  "alt-dates",
  () => panelDates,
  (value) => {
    state.range = value;
    save();
    drawPanel();
  },
);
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
const quarterEnds = settings.quarters ? monthEnds(state, "qfrom", "qto") : () => {};
const views = panelByView(panelNode, state, () => null);
const sync = toolbar(
  "alt-settings",
  state,
  () => {
    views();
    ends(data.all_months);
    quarterEnds(QUARTERS);
    draw();
  },
  {
    pto: LAST_CORE,
    pfrom: monthRange(data.all_months, null, LAST_CORE)[0],
    ...(settings.quarters ? { qto: LAST_QUARTER, qfrom: monthRange(QUARTERS, null, LAST_QUARTER)[0] } : {}),
  },
);
byId("alt-find").value = state.query;
byId("alt-find").addEventListener("input", (e) => {
  state.query = e.target.value;
  draw();
});
if (state.row) {
  panelNode.hidden = false;
  placePanel(panelNode, overTime());
}
draw();

/* A link can name a group (#pce): it is brought into view once, and the name leaves the address, so that "Copy link" shares the settings only. */
const named = location.hash.slice(1);
const place = [...document.querySelectorAll('#alt-table .head-toggle[data-kind="section"]')]
  .find((b) => b.dataset.id === named)
  ?.closest("tr");
if (place) {
  document.fonts.ready.then(() => {
    // under the top bar and the table's headings, which stay in view
    const above =
      document.querySelector(".topbar").offsetHeight +
      byId("alt-table").tHead.getBoundingClientRect().height +
      8;
    window.scrollTo({ top: window.scrollY + place.getBoundingClientRect().top - above });
    window.history.replaceState(null, "", location.pathname + location.search);
  });
}
