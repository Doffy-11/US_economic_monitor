// The nested table and its side panel, from the settings: By category on the PCE and the CPI page, and By
// industry on the Jobs page, whose figures and words are in breakdown-jobs.js (`own`). Started by two-views.js.
// Every number comes from the pipeline's files; the browser only chooses, sorts and formats.
import { register } from "./csv.js";
import { month, rate, rateOf } from "./format.js";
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
import { chevron, nameWithIcon } from "./icons.js";
import { addLink } from "./builder-view.js";
import { toolbar } from "./toolbar.js";
import { getData } from "./load.js";
import { source } from "./breakdown-source.js";
import * as url from "./url.js";
import * as view from "./breakdown-view.js";
import { DEFAULT_RANGE, dateControl, span, valid } from "./ranges.js";
import { drawSeries } from "./series-panel.js";
import { historyTone } from "./tones.js";

const { data } = source;
const { ix, own, settings: SETTINGS } = view.setup(data.index);
// the rows of the month shown: the latest from the page, a past one rebuilt from the history
let idx = view.index(data.rows);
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

const state = Object.fromEntries(
  Object.entries(SETTINGS).map(([k, v]) => [k, url.get(v.name, v.values, v.fallback)]),
);
if (!ix.starts.includes(state.from)) state.from = ix.root;
state.index = data.index;
url.set("breakdown-index", null, null); // each index has its own page
state.query = url.get("breakdown-q", (v) => typeof v === "string" && v.length <= 40, "");
// wide screens start with the panel of total PCE open; elsewhere it opens when a row is chosen.
// The address says "none" when a reader has closed it
const OPENS = window.matchMedia("(min-width: 88rem)").matches;
const full = () => state.view !== "bars"; // By month and Change need the whole width
const startRow = () => (OPENS && !full() ? ix.root : null);
state.row = url.get("breakdown-row", (v) => v === "none" || idx.byId.has(v), startRow());
let picked = url.get("breakdown-row", (v) => idx.byId.has(v), null) !== null; // chosen, not the one open at first
if (state.row === "none") state.row = null;
state.range = url.get("breakdown-range", valid, DEFAULT_RANGE);
// the month of the bars, and the period of "By month" (at most twelve months); latest by default
const isMonth = (v) => data.all_months.includes(v);
state.month = url.get("breakdown-month", isMonth, data.as_of);
state.pto = url.get("breakdown-to", isMonth, data.as_of);
state.pfrom = url.get("breakdown-from-month", isMonth, view.monthRange(data.all_months, null, state.pto)[0]);
// the two dates of Change: To, and From when "Compare with" is Custom
state.vto = url.get("breakdown-change-to", isMonth, data.as_of);
state.vfrom = url.get(
  "breakdown-change-from",
  isMonth,
  view.changeDates({ vto: state.vto, versus: "12" }).from,
);
let said = "";
if (state.versus === "custom" && state.vfrom >= state.vto) {
  const [a, b] = [state.vfrom, state.vto];
  const fixed_ = a > b ? { from: b, to: a } : view.orderDates(data.all_months, a, b, "vto");
  [state.vfrom, state.vto] = [fixed_.from, fixed_.to];
  said =
    a > b
      ? "The two dates in this link were in reverse order and have been swapped."
      : `The two dates in this link were the same. The first is now ${month(state.vfrom)}.`;
}
let open = view.defaultOpen(idx, state.from);
// the rows the reader opened or closed are part of the link
const openText = () => view.openText(idx, state.from, open);
const linkedOpen = url.get("breakdown-open", (v) => /^[A-Za-z0-9.]{1,6000}$/.test(v ?? ""), null);
if (linkedOpen) open = view.openFrom(idx, state.from, linkedOpen);

// Larger data load on first use: recent months for "By month", one file per row for the panel.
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
let recent = null;
const history = new Map();
let past = {}; // the rows of the past month on show
let every = null; // every month of every row, loaded the first time a past month is chosen
const numbers = new Map(); // one month's numbers, for Change
/** The files of single months that are not here yet, asked for; false while one is loading. */
function haveMonths(want, what) {
  const missing = want.filter((m) => !numbers.has(`${data.index}-${m}`));
  if (!missing.length) return true;
  const was = state.view;
  Promise.all(
    missing.map((m) =>
      load(`months/${data.index}-${m}.json`).then((d) => numbers.set(`${data.index}-${m}`, d)),
    ),
  ).then(
    () => {
      if (state.view === was) draw();
    },
    () => {
      if (state.view !== was) return;
      showFailed(byId("breakdown-count"), draw, what);
      if (state.row) showFailed(byId("detail-chart"), draw, what);
    },
  );
  return false;
}
let compared = { key: "", rows: null };
/** Load a file of the page's index. */
function loadFor(file, keep, failed) {
  load(`${data.index}-${file}`).then((d) => {
    keep(d);
    draw();
  }, failed);
}
/** Change: the rows with the numbers of both dates; false while a date is loading. */
function rowsForChange() {
  const dates = view.changeDates(state);
  const want = [dates.from, dates.to].filter((m) => isMonth(m));
  if (!haveMonths(want, "the two dates")) return false;
  const key = `${data.index} ${dates.from} ${dates.to}`;
  if (compared.key !== key) {
    if (own)
      return (compared = {
        key,
        rows: own.between(
          data.rows,
          ...[dates.from, dates.to].map(
            (m) =>
              numbers.get(`jobs-${m}`) ??
              Object.fromEntries(data.rows.map((r) => [r.id, { lv: null, share: null }])),
          ),
        ),
      }).rows;
    const none = Object.fromEntries(Object.keys(view.RATES).map((k) => [k, null]));
    const at = (m) =>
      numbers.get(`${data.index}-${m}`) ??
      Object.fromEntries(data.rows.map((r) => [r.id, { rate: none, share_start: none, contribution: none }]));
    compared = { key, rows: view.between(data.rows, at(dates.from), at(dates.to)) };
  }
  return compared.rows;
}
/** The menus of Change: a date or a step that cannot be used is gray, with its reason. */
function dressDates() {
  const set = (name, reason) => {
    for (const o of byId("breakdown-settings").querySelectorAll(`select[name="${name}"] option`)) {
      const r = reason(o.value);
      o.disabled = Boolean(r);
      o.textContent = `${name === "versus" ? view.WITH[o.value] : month(o.value)}${r ? ` (${r})` : ""}`;
    }
  };
  const bad = (m) => view.cannot(data, state.rate, m);
  const custom = state.versus === "custom";
  const from = (m) => view.changeDates({ vto: m, versus: state.versus, vfrom: state.vfrom }).from;
  const compare = (m) => (bad(m) ? `${month(m)}: ${bad(m)}` : "");
  set("vto", (m) => bad(m) || (custom ? (m === state.vfrom ? "same month as From" : "") : compare(from(m))));
  set("vfrom", (m) => bad(m) || (m === state.vto ? "same month as To" : ""));
  set("versus", (n) => (n === "custom" ? "" : compare(view.changeDates({ vto: state.vto, versus: n }).from)));
}
/** Rows for the chosen month; false while the history is loading. */
function rowsForMonth() {
  if (state.month === data.as_of) return data.rows;
  if (own)
    return (
      haveMonths([state.month], "the month") &&
      (past.month === state.month
        ? past
        : (past = { month: state.month, rows: own.atMonth(data.rows, numbers.get(`jobs-${state.month}`)) })
      ).rows
    );
  if (!every) {
    loadFor(
      "breakdown-history.json",
      (h) => {
        every = h;
      },
      () => showFailed(byId("breakdown-count"), draw, "the month"),
    );
    return false;
  }
  return view.atMonth(data.rows, every, state.month);
}

const fmtRate = (v) => rateOf(state.rate, v);
const fmtShare = (v) => (v === null || v === undefined ? "–" : rate(v, Math.abs(v) < 1 ? 2 : 1));
const unit = () => "pp";

/** The months "By month" shows: the chosen period, at most twelve months. */
const shown = () => view.monthRange(data.all_months, state.pfrom, state.pto);
/** The values of one row over the months shown: from the recent file when the period is the
 * latest months it holds, otherwise from the full history (loaded on first use). */
function monthValues(id) {
  const want = shown();
  if (recent && want.every((m) => recent.months.includes(m)))
    return want.map((m) => recent.rows[id]?.[state.rate][recent.months.indexOf(m)] ?? null);
  if (every) return want.map((m) => every.rows[id]?.[state.rate][every.months.indexOf(m)] ?? null);
  return null;
}

function head(months) {
  const cell = (cls, text, title = null) =>
    el("th", {
      scope: "col",
      class: cls,
      text,
      ...(title ? { title, "aria-label": `${text}: ${title}` } : {}),
    });
  if (own && !months) {
    const { from, to } = view.changeDates(state);
    const cells =
      state.view === "change"
        ? [
            cell("wide", `Jobs, ${month(from)}`),
            cell("wide", `Jobs, ${month(to)}`),
            cell("wide", `Share, ${month(from)}, %`),
            cell("wide", `Share, ${month(to)}, %`),
            cell("", "Change, %"),
            cell("barcol", "Change, thousands"),
          ]
        : own.COLUMNS.map(([, text, title, wide]) => cell(wide ? "wide" : "", text, title));
    return byId("breakdown-table").tHead.replaceChildren(el("tr", {}, cell("cat", "Industry"), ...cells));
  }
  if (state.view === "change") {
    const { from, to } = view.changeDates(state);
    const r = view.RATES[state.rate];
    return byId("breakdown-table").tHead.replaceChildren(
      el(
        "tr",
        {},
        el("th", { scope: "col", class: "cat", text: "Category" }),
        ...[
          `${r}, ${month(from)}`,
          `${r}, ${month(to)}`,
          `Contribution, ${month(from)}`,
          `Contribution, ${month(to)}`,
        ].map((text) => el("th", { scope: "col", class: "wide", text })),
        el("th", { scope: "col", class: "barcol", text: "Change in contribution" }),
      ),
    );
  }
  // By month: no separate rate column, the newest month shows it
  // By month: no Share column (it could only be half in view) and no separate rate column
  const cells = [el("th", { scope: "col", class: "cat", text: own ? "Industry" : "Category" })];
  if (!months)
    cells.push(
      el("th", { scope: "col", class: "wide", text: ix.share }),
      el("th", { scope: "col", text: view.RATES[state.rate] }),
    );
  // oldest to newest, left to right; phones keep the three newest
  if (months)
    shown().forEach((m, i, all) =>
      cells.push(
        el("th", {
          scope: "col",
          class: `month${i < all.length - 3 ? " wide" : ""}`,
          text: month(m).replace(" 20", " "),
        }),
      ),
    );
  else cells.push(el("th", { scope: "col", class: "barcol", text: view.BARS[state.bar] }));
  byId("breakdown-table").tHead.replaceChildren(el("tr", {}, ...cells));
}

/** A dash carries its reason: on the cell, and in the list under the table. */
let dashes = new Map();
function explain(td, row, key, m, what) {
  const reason = own ? own.why(data, row, key, m) : view.why(data, row, key, m, what);
  if (!reason) return td;
  td.title = `${reason[0].toUpperCase()}${reason.slice(1)}.`;
  if (!dashes.has(reason)) dashes.set(reason, new Set());
  dashes.get(reason).add(row.name);
  return td;
}
function drawDashes() {
  const box = byId("breakdown-dashes");
  box.hidden = !dashes.size;
  const most = 6;
  box.replaceChildren(
    ...(dashes.size
      ? [
          el("b", { text: "Values not shown:" }),
          el(
            "ul",
            {},
            ...[...dashes].map(([reason, names]) => {
              const all = [...names];
              // a reason that holds for every row needs no list of names
              const who = /government shutdown/.test(reason)
                ? "All or most items"
                : `${all.slice(0, most).join("; ")}${all.length > most ? `; and ${all.length - most} more` : ""}`;
              return el("li", { text: `${who}: ${reason}.` });
            }),
          ),
        ]
      : []),
  );
}

function bar(value, scale, text = null) {
  const td = el("td", { class: "barcol" });
  const cell = el("div", { class: "bar-cell" });
  td.append(cell);
  if (value === null || value === undefined) {
    cell.append(el("span", { class: "bar-num", text: "–" }));
    return td;
  }
  const box = view.barBox(value, scale);
  const tone =
    own || state.view === "change" || state.bar === "contribution" ? "plain" : value >= 0 ? "up" : "down";
  // the zero line shows only when some bars are negative
  const track = el("span", {
    class: "bar-track",
    "aria-hidden": "true",
    style: scale.zero > 0 || state.view === "change" ? `--zero: ${scale.zero * 100}%` : "",
  });
  if (scale.zero > 0 || state.view === "change") track.classList.add("has-negative");
  track.append(el("span", { class: `bar-fill ${tone}`, style: `left: ${box.left}%; width: ${box.width}%` }));
  cell.append(
    track,
    el("span", { class: "bar-num", text: text ?? view.points(value, view.digitsFor(state)) }),
  );
  return td;
}

function saveSettings() {
  for (const [key, setting] of Object.entries(SETTINGS))
    if (key !== "index") url.set(setting.name, state[key], setting.fallback);
  url.set("breakdown-q", state.query, "");
  url.set("breakdown-open", openText(), "");
  url.set("breakdown-row", state.row ?? (startRow() ? "none" : ""), startRow() ?? "");
  url.set("breakdown-from", state.from, ix.root);
  url.set("breakdown-range", state.range, DEFAULT_RANGE);
  url.set("breakdown-month", state.month, data.as_of);
  url.set("breakdown-change-to", state.vto, data.as_of);
  url.set("breakdown-change-from", state.versus === "custom" ? state.vfrom : "", "");
  url.set("breakdown-to", state.pto, data.as_of);
  url.set("breakdown-from-month", state.pfrom, view.monthRange(data.all_months, null, state.pto)[0]);
  if (!own) {
    // the same view on the other page; its rows are its own
    const kept = [...new URLSearchParams(location.search)].filter(
      ([k]) =>
        k.startsWith("breakdown-") && !["breakdown-row", "breakdown-open", "breakdown-from"].includes(k),
    );
    const other = data.index === "pce" ? "cpi" : "pce";
    byId("breakdown-other").search = new URLSearchParams([[`${other}-show`, "categories"], ...kept]);
  }
}

function draw() {
  dashes = new Map();
  // keep the period within twelve months, whichever end was moved
  const clamped = shown();
  [state.pfrom, state.pto] = [clamped[0], clamped.at(-1)];
  const change = state.view === "change";
  if (state.versus !== "custom") state.vfrom = view.changeDates(state).from;
  const months = state.view === "months";
  dressDates();
  const only = (name, on) => {
    byId("breakdown-settings").querySelector(`[data-setting="${name}"]`).hidden = !on;
  };
  // each view has its own settings
  if (own) only("rate", months);
  for (const k of [...(own ? [] : ["bar"]), "month", "order"]) only(k, !full() || (k === "order" && months));
  for (const k of ["pfrom", "pto"]) only(k, months);
  for (const k of ["versus", "vto", "corder"]) only(k, change);
  only("vfrom", change && state.versus === "custom");
  byId("breakdown-said").textContent = change ? said : "";
  const monthRows = change ? rowsForChange() : rowsForMonth();
  if (monthRows === false && change) {
    saveSettings();
    sync();
    howto();
    return clear("the two dates");
  }
  if (monthRows === false) {
    showLoading(byId("breakdown-count"), "the month");
    if (state.row) waitPanel();
    return;
  }
  if (monthRows !== idx.rows) {
    idx = view.index(monthRows);
    idx.rows = monthRows;
  }
  saveSettings();
  const rows = view.visible(data, idx, state, open, state.query);
  // one scale for every visible row, the start row included
  const scale = view.barScale(rows.map((r) => (own ?? view).barValue(r.row, state)));
  byId("breakdown-legend").hidden = !months;
  if (!own) {
    const legend = view.legend(data, state.rate);
    byId("legend-above").textContent = legend.above;
    view.drawShades(byId("breakdown-shades"), legend.shades);
    byId("legend-falling").textContent = legend.falling;
    byId("legend-between").textContent = legend.between;
  }
  byId("breakdown-month-note").hidden = !months;
  howto();
  sync(); // after the settings in view are known: the phone summary names only those
  const period = shown();
  const dates = view.changeDates(state);
  byId("breakdown-summary").hidden = !change;
  byId("breakdown-summary").textContent = !change
    ? ""
    : own
      ? own.changeLine(idx.byId.get(ix.root), dates)
      : view.changeLine(idx, state, dates);
  byId("breakdown-change-note").hidden = !change;
  byId("breakdown-title").textContent = own
    ? own.title(view.startName(idx, state.from), state)
    : view.title(idx, state);
  byId("breakdown-subtitle").textContent = own
    ? own.subtitle(state, dates, period)
    : `Percent${months ? "" : `; contributions in percentage points of ${ix.label}`}. ${state.layout === "ranked" ? "Lowest-level categories, ranked. " : ""}${change ? `${month(dates.from)} to ${month(dates.to)}` : months ? `${month(period[0])} to ${month(period.at(-1))}` : month(state.month)}.`;
  head(months);
  byId("breakdown-table").classList.toggle("months", months);
  byId("breakdown-table").classList.toggle("change", change);
  const failed = () => showFailed(byId("breakdown-count"), draw, "the months");
  const monthsMissing = months && (!recent || (!every && !period.every((m) => recent.months.includes(m))));
  if (months && !recent)
    loadFor(
      "breakdown-recent.json",
      (d) => {
        recent = d;
      },
      failed,
    );
  if (months && recent && !every && !period.every((m) => recent.months.includes(m)))
    loadFor(
      "breakdown-history.json",
      (h) => {
        every = h;
      },
      failed,
    );
  const body = rows.map(({ row, level, hasKids, open: isOpen }) => {
    const th = el("th", { scope: "row", class: "cat" });
    const name = el("div", { class: "cat-inner", style: `--level: ${level}` });
    th.append(name);
    if (hasKids) {
      const twisty = el("button", {
        type: "button",
        class: "twisty",
        "aria-expanded": String(isOpen),
        "aria-label": `${isOpen ? "Close" : "Open"} ${row.name}`,
      });
      twisty.append(chevron());
      twisty.addEventListener("click", () => {
        if (open.has(row.id)) open.delete(row.id);
        else open.add(row.id);
        draw();
      });
      name.append(twisty);
    } else name.append(el("span", { class: "twisty-space" }));
    const pick = el(
      "button",
      { type: "button", class: "pick", "aria-pressed": String(state.row === row.id) },
      nameWithIcon(row.name),
    );
    pick.addEventListener("click", () => choose(row.id));
    name.append(pick);
    const tr = el(
      "tr",
      {
        "data-id": row.id,
        class: `${state.row === row.id ? "chosen " : ""}level-${state.layout === "ranked" ? "flat" : Math.min(level, 3)}`,
      },
      th,
    );
    if (own && !months) {
      const figures = change
        ? [
            ["lv", row.was.lv, dates.from],
            ["lv", row.now.lv, dates.to],
            ["share", row.was.share, dates.from],
            ["share", row.now.share, dates.to],
            ["pct", row.diff.pct, dates.from],
          ]
        : own.COLUMNS.map(([k]) => [k, row.now[k], state.month]);
      const wide = change ? [true, true, true, true, false] : own.COLUMNS.map((c) => c[3]);
      tr.append(
        ...figures.map(([k, v, m], i) => {
          const td = el("td", {
            class: wide[i] ? "wide" : "",
            text: v === null ? "–" : k === "pct" ? rate(v, 1) : own.number(row, k, v),
          });
          return v === null ? explain(td, row, k === "pct" ? "lv" : k, m) : td;
        }),
      );
      if (change) {
        // the bar: the change in thousands
        const value = own.barValue(row, state);
        const last = bar(value, scale, own.number(row, "d1", value));
        tr.append(value === null ? explain(last, row, "lv", dates.from) : last);
      }
      return tr;
    }
    if (change) {
      const cell = (v, what, m, text) => {
        const td = el("td", { class: "wide", text: v === null ? "–" : text(v) });
        return v === null ? explain(td, row, state.rate, m, what) : td;
      };
      const pp = (v) => view.points(v, view.digitsFor(state));
      const k = state.rate;
      const last = bar(row.diff[k], scale);
      if (row.diff[k] === null)
        explain(last, row, k, row.was.contribution[k] === null ? dates.from : dates.to, "contribution");
      tr.append(
        cell(row.was.rate[k], "rate", dates.from, fmtRate),
        cell(row.rate[k], "rate", dates.to, fmtRate),
        cell(row.was.contribution[k], "contribution", dates.from, pp),
        cell(row.contribution[k], "contribution", dates.to, pp),
        last,
      );
      return tr;
    }
    if (!months) {
      const share = el("td", { class: "wide", text: fmtShare(view.shareValue(row, state)) });
      tr.append(
        view.shareValue(row, state) === null ? explain(share, row, state.rate, state.month, "share") : share,
      );
    }
    if (months) {
      const values_ = monthValues(row.id);
      period.forEach((m, i) => {
        const v = values_ ? values_[i] : null;
        const color = own
          ? historyTone(v, recent?.cuts[row.id][state.rate])
          : view.tone(v, view.cutsFor(data, state.rate), state.rate);
        const td = el("td", {
          class: `month tone-${color || "none"}${i < period.length - 3 ? " wide" : ""}`,
          text: values_ ? (own ? own.number(row, state.rate, v) : view.monthText(v, state.rate)) : "…",
        });
        tr.append(values_ && v === null ? explain(td, row, state.rate, m, "rate") : td);
      });
    } else {
      const [r, b] = [view.rateValue(row, state), view.barValue(row, state)];
      const cells = [el("td", { text: fmtRate(r) }), bar(b, scale)];
      if (r === null) explain(cells[0], row, state.rate, state.month, "rate");
      if (b === null) explain(cells[1], row, state.rate, state.month, state.bar);
      tr.append(...cells);
    }
    return tr;
  });
  byId("breakdown-table").tBodies[0].replaceChildren(...body);
  drawDashes();
  byId("breakdown-gap").textContent = own
    ? own.gapText(idx, state, rows)
    : change
      ? view.changeGapText(idx, state, rows)
      : months || state.bar !== "contribution"
        ? ""
        : [view.mainGapText(idx, state), data.index === "cpi" ? view.WEIGHTS_CHANGE : ""]
            .filter(Boolean)
            .join(" ");
  // by month opens at the newest month, on the right
  const scroller = document.querySelector(".breakdown-scroll");
  fitBox(scroller);
  fitMonths(byId("breakdown-table"), months);
  if (monthsMissing) showLoading(byId("breakdown-count"), "the months");
  else
    byId("breakdown-count").textContent =
      `${rows.length} ${rows.length === 1 ? "row" : "rows"} shown${state.query ? ` for “${state.query}”` : ""}.`;
  register("breakdown-view", () =>
    own
      ? own.table(data, rows, state, {
          dates,
          period,
          values: (id) => monthValues(id) ?? period.map(() => null),
        })
      : change
        ? view.changeTable(data, rows, state, dates, { release: data.release })
        : months
          ? view.monthsTable(data, rows, state, period, (id) => monthValues(id) ?? period.map(() => null), {
              release: data.release,
            })
          : view.table(data, rows, state, { release: data.release, month: state.month }),
  );
  if (state.row) drawPanel();
}

/* ---- The category panel: time series first, parts second, source last ---- */

const panelNode = byId("breakdown-detail");

/** Make a row visible in the table: open the way to it, then show and highlight it. */
function reveal(id) {
  if (state.layout === "nested") {
    const start = state.from;
    let r = idx.byId.get(id);
    const way = [];
    while (r && r.parent !== null && r.id !== start) {
      way.push(r.parent);
      r = idx.byId.get(r.parent);
    }
    if (r?.id !== start) {
      state.from = ix.root;
      open = view.defaultOpen(idx, ix.root);
    }
    way.forEach((p) => open.add(p));
  }
}

function choose(id, fromPanel = false) {
  state.row = id;
  picked = true;
  if (fromPanel) reveal(id);
  draw();
  panelNode.hidden = false;
  placePanel(panelNode, full());
  if ((!wide() || full()) && !fromPanel) byId("detail-close").focus();
  if (fromPanel && wide() && !full())
    document.querySelector(`tr[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
}

byId("detail-close").addEventListener("click", () => {
  const last = state.row;
  state.row = null;
  picked = false;
  panelNode.hidden = true;
  draw();
  document.querySelector(`tr[data-id="${last}"] .pick`)?.focus();
});
document.addEventListener("keydown", (e) => {
  // Escape closes the panel at every width; focus returns to the row that opened it
  if (e.key === "Escape" && !panelNode.hidden) byId("detail-close").click();
});

function needHistory(id) {
  if (history.has(id)) return null;
  return load(`${data.index}-breakdown/${id}.json`).then((h) => history.set(id, h));
}

/** The panel while the month's numbers load: its name, no older numbers, and "Loading…". */
function waitPanel() {
  panelNode.hidden = false;
  byId("detail-title").textContent = idx.byId.get(state.row).name;
  byId("detail-facts").replaceChildren();
  byId("detail-parts-block").hidden = true;
  showLoading(byId("detail-chart"), "the month");
}

function drawPanel() {
  if (state.view === "change" && idx.rows !== compared.rows) return; // its two dates are still loading
  const row = idx.byId.get(state.row);
  // jobs in thousands are not compared across industries: their y/y is
  const compares = !own || state.figure === "yy";
  const other = compares ? view.compareWith(idx, row.id, state.compare) : null;
  if (own) {
    byId("detail-figure").value = state.figure;
    byId("detail-compare").closest(".tool").hidden = !compares;
  }
  panelNode.hidden = false;
  byId("detail-title").textContent = `${row.name}`;
  // BEA's official name, when the page uses a plainer one
  const official = view.official(row);
  byId("detail-bea").hidden = !official || official === row.name;
  byId("detail-bea").textContent = `${ix.agency} name: ${official}`;
  byId("detail-origin").textContent = row.rest
    ? "Author’s calculations"
    : `Published by the U.S. Bureau of ${ix.agency === "BEA" ? "Economic Analysis" : "Labor Statistics"}`;
  // the breadcrumb: each level above the row is a button that opens that level's panel
  const above = view.trailIds(idx, row.id).slice(0, -1);
  byId("detail-trail").replaceChildren(
    ...(above.length
      ? above.flatMap((t, i) => {
          const b = el("button", { type: "button", class: "crumb", text: t.name });
          b.addEventListener("click", () => choose(t.id, true));
          return i ? [" › ", b] : [b];
        })
      : ["Total"]),
  );
  // a dash in the panel gives its reason in words
  const fact = (v, show, what) => {
    const reason = v === null || v === undefined ? view.why(data, row, state.rate, state.month, what) : "";
    return v === null || v === undefined ? ["–", reason] : [show(v), ""];
  };
  // Change: the same facts at both dates, the weight included, then the change
  const twice = (label, was, now, show, what) =>
    Object.entries({ [dates.from]: was, [dates.to]: now }).map(([m, v]) => [
      `${label}, ${month(m)}`,
      v === null ? "–" : show(v),
      v === null ? view.why(data, row, state.rate, m, what) : "",
    ]);
  const dates = view.changeDates(state);
  const k = state.rate;
  const inPoints = (v) => `${view.points(v, view.digitsFor(state))} ${unit()}`;
  const facts = own
    ? own.facts(data, row, state, dates)
    : state.view === "change"
      ? [
          ...twice(view.RATES[k], row.was.rate[k], row.rate[k], (v) => `${fmtRate(v)}%`, "rate"),
          ...twice(
            `${ix.shareFact}, start of ${view.RATES[k]} window`,
            row.was.share_start[k],
            row.share_start[k],
            (v) => `${fmtShare(v)}%`,
            "share",
          ),
          ...twice("Contribution", row.was.contribution[k], row.contribution[k], inPoints, "contribution"),
          ["Change in contribution", row.diff[k] === null ? "–" : inPoints(row.diff[k]), ""],
        ]
      : [
          [view.RATES[state.rate], ...fact(view.rateValue(row, state), (v) => `${fmtRate(v)}%`, "rate")],
          [
            `${ix.shareFact}, start of ${view.RATES[state.rate]} window`,
            ...fact(view.shareValue(row, state), (v) => `${fmtShare(v)}%`, "share"),
          ],
          [
            view.BARS[state.bar],
            ...fact(
              view.barValue(row, state),
              (v) => `${view.points(v, view.digitsFor(state))} ${unit()}`,
              state.bar,
            ),
          ],
        ];
  byId("detail-facts").replaceChildren(
    ...facts.flatMap(([k, v, reason]) => [
      el("dt", { text: k }),
      el("dd", { text: v }),
      ...(reason
        ? [el("dd", { class: "fact-why", text: `${reason[0].toUpperCase()}${reason.slice(1)}.` })]
        : []),
    ]),
  );
  byId("detail-compare").value = state.compare;
  // parts, by the table's bar setting
  const parts = (own ?? view).parts(idx, row.id, state);
  byId("detail-parts-block").hidden = !parts.length;
  byId("detail-parts-title").textContent = own
    ? own.partsTitle(state)
    : `Largest components, ${state.view === "change" ? "change in contribution" : view.BARS[state.bar].toLowerCase()} (${view.RATES[state.rate]})`;
  byId("detail-parts").replaceChildren(
    ...parts.map((p) => {
      const button = el("button", { type: "button", class: "pick", text: p.name });
      button.addEventListener("click", () => choose(p.id, true));
      return el(
        "li",
        {},
        button,
        el("span", {
          class: "part-num",
          text: own
            ? own.partValue(p, state)
            : `${view.points(view.barValue(p, state), view.digitsFor(state))} ${unit()}`,
        }),
      );
    }),
  );
  byId("detail-add").href = addLink(
    base,
    data.alias[row.id] ?? `${data.index}-${row.id}`,
    own ? own.chartRate(state.figure) : state.rate,
  );
  byId("detail-source").textContent = own
    ? own.source(row)
    : data.index === "cpi"
      ? `BLS item ${row.id}: ${row.adjusted ? `CUSR0000${row.id} (m/m, 3m, 6m) and CUUR0000${row.id} (y/y)` : `CUUR0000${row.id}, not seasonally adjusted`}.`
      : row.line
        ? `BEA Table ${data.tables.prices}, line ${row.line}; spending from Table ${data.tables.spending}.`
        : "Author’s calculations: core services (Table 2.4.4U, line 376) excluding housing (line 153), by spending share.";
  const waiting = [needHistory(row.id), other ? needHistory(other.id) : null].filter(Boolean);
  if (waiting.length) {
    showLoading(byId("detail-chart"), "the history");
    const asked = row.id;
    Promise.all(waiting).then(
      () => (state.row === asked ? drawPanel() : null),
      () => showFailed(byId("detail-chart"), drawPanel, "the history"),
    );
    return;
  }
  const past_ = history.get(row.id);
  panelDates = view.panelBounds(past_, own ? state.figure : state.rate);
  const period = span(state.range, panelDates.first, panelDates.last);
  showDates(period);
  const model = own
    ? own.panel(row, past_, state, period, other, other ? history.get(other.id) : null)
    : view.panel(data, row, past_, state, period, other, other ? history.get(other.id) : null);
  drawSeries(byId("detail-chart"), byId("detail-key"), model);
}

let panelDates = null; // the first and last month of the row on show
const showDates = dateControl(
  "detail-dates",
  () => panelDates,
  (value) => {
    state.range = value;
    saveSettings();
    drawPanel();
  },
);
byId("detail-compare").addEventListener("change", (e) => {
  state.compare = e.target.value;
  saveSettings();
  drawPanel();
});

byId("detail-figure")?.addEventListener("change", (e) => {
  state.figure = e.target.value;
  saveSettings();
  drawPanel();
});

/* ---- Settings ---- */

/** The note is about what is on show: the bars, the colored months or the two dates. */
function howto() {
  for (const p of document.querySelectorAll("#breakdown .howto")) p.hidden = p.dataset.view !== state.view;
}
/** The menus, and what counts as a default. */
function dress() {
  const root = byId("breakdown-settings");
  const fill = (name, pairs) =>
    root
      .querySelector(`select[name="${name}"]`)
      .replaceChildren(...pairs.map(([v, text]) => el("option", { value: v, text })));
  const months = data.all_months.toReversed().map((m) => [m, month(m)]);
  for (const name of ["month", "pfrom", "pto", "vfrom", "vto"]) fill(name, months);
  fill(
    "from",
    ix.starts.map((id) => [id, view.startName(idx, id)]),
  );
  Object.assign(sync.defaults, {
    from: ix.root,
    month: data.as_of,
    pto: data.as_of,
    pfrom: view.monthRange(data.all_months, null, data.as_of)[0],
    vto: data.as_of,
    vfrom: view.changeDates({ vto: data.as_of, versus: "12" }).from,
  });
  howto();
  if (!own) byId("detail-compare").querySelector('[value="core"]').textContent = `Core ${ix.label}`;
}
/** Take the title and the numbers away while others load. */
function clear(what) {
  for (const id of [
    "breakdown-title",
    "breakdown-subtitle",
    "breakdown-gap",
    "breakdown-summary",
    "detail-title",
    "detail-trail",
    "detail-facts",
    "detail-source",
    "detail-key",
  ])
    byId(id).replaceChildren();
  byId("breakdown-table").tHead.replaceChildren();
  byId("breakdown-table").tBodies[0].replaceChildren();
  for (const id of ["breakdown-dashes", "breakdown-legend", "detail-bea", "detail-parts-block"])
    byId(id).hidden = true;
  byId("detail-chart-numbers")?.replaceChildren();
  showLoading(byId("breakdown-count"), what);
  if (state.row) showLoading(byId("detail-chart"), what);
}
let shownFrom = state.from;
const ends = view.monthEnds(state);
/** From and To of Custom, in order and different: the end just chosen stands. */
function datesInOrder(chosen) {
  const { from, to } = view.orderDates(
    data.all_months,
    isMonth(state.vfrom) ? state.vfrom : data.all_months[0],
    state.vto,
    chosen,
  );
  return { vfrom: from, vto: to };
}
let [lastView, kept, lastFrom] = [state.view, undefined, state.vfrom];
/** After a change of view: a row the reader chose stays chosen. The panel open at first closes in
 * the views that need the whole width, and comes back in Bars. */
function views() {
  if (state.view === lastView) return;
  const wasFull = lastView !== "bars";
  lastView = state.view;
  if (full() && !wasFull && !picked) [kept, state.row] = [state.row, null];
  if (!full()) [state.row, kept] = [state.row ?? (kept === undefined ? startRow() : kept), undefined];
  panelNode.hidden = state.row === null;
  placePanel(panelNode, full(), false);
}
const sync = toolbar(
  "breakdown-settings",
  state,
  () => {
    views();
    ends(data.all_months);
    said = "";
    if (state.versus === "custom")
      Object.assign(state, datesInOrder(state.vfrom !== lastFrom ? "vfrom" : "vto"));
    lastFrom = state.vfrom;
    if (state.from !== shownFrom) open = view.defaultOpen(idx, (shownFrom = state.from));
    draw();
  },
  { pto: data.as_of, pfrom: view.monthRange(data.all_months, null, data.as_of)[0] },
);
const search = byId("breakdown-search");
search.value = state.query;
search.addEventListener("input", () => {
  state.query = search.value;
  draw();
});
byId("breakdown-open-all").addEventListener("click", () => {
  open = view.allOpen(idx, state.from);
  draw();
});
byId("breakdown-close-all").addEventListener("click", () => {
  open = new Set();
  draw();
});
byId("breakdown-copy").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(location.href);
    e.target.textContent = "Link copied";
  } catch {
    e.target.textContent = "Copy failed. Use the address bar";
  }
  setTimeout(() => (e.target.textContent = "Copy link"), 2000);
});
dress();
if (state.row) placePanel(panelNode, full());
draw();

watchBox(document.querySelector(".breakdown-scroll"), () => {
  fitMonths(byId("breakdown-table"), state.view === "months");
  refitPanel(panelNode, full(), () => (state.row ? drawPanel() : null));
});
