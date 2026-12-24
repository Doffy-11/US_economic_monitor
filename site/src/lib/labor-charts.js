// The main chart of a Labor market or Real activity page: its switch, its dates and its downloads. What each choice
// shows is in labor-view.js. The page carries the series it opens on; the others load when chosen.
import * as fig from "./figure.js";
import { number, text } from "./builder-view.js";
import { register } from "./csv.js";
import { count, longMonth, month, shift, whole } from "./format.js";
import { getData } from "./load.js";
import { dates, within } from "./ranges.js";
import { quarterLabel } from "./alternatives-view.js";
import { drawScatter, pointAt } from "./scatter.js";
import { onWidth } from "./svg.js";
import { showFailed, showLoading } from "./table-ui.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import { statusOf } from "./status.js";
import * as view from "./labor-view.js";

const data = JSON.parse(document.getElementById("labor-data").textContent);
const byId = (id) => document.getElementById(id);
const settings = view.settingsOf(data.page);
const state = Object.fromEntries(
  settings.map(([k, s]) => [k, url.get(s.name, Object.keys(s.options), s.fallback)]),
);
const files = new Map(Object.entries(data.files));
const pending = new Map();
const load = (id) => {
  if (!pending.has(id))
    pending.set(
      id,
      getData(`series/${id}.json`)
        .then((f) => files.set(id, f))
        .catch((e) => {
          pending.delete(id);
          throw e;
        }),
    );
  return pending.get(id);
};
/* A view with more lines than fit: five places, each with its color; a line keeps its place */
const PLACES = view.MOST_LINES;
const picker = byId("labor-lines");
const PICK = view.PAGES[data.page].pick;
let picked = !PICK ? [] : url.get(PICK, (v) => /^[a-z0-9_.]+$/.test(v ?? ""), "").split(".");
const opening = (c) => {
  const ids = c.open ?? c.lines.map(([id]) => id);
  return Array.from({ length: PLACES }, (_, i) => ids[i] ?? "");
};
function now() {
  const c = view.chart(data.page, state);
  if (!c.choose) return c;
  // the measures of the picker; in a view that has only some of them (inflation-adjusted), the others keep their places
  const known = c.known ?? c.lines.map(([id]) => id);
  const drawn = (id) => c.lines.find(([x]) => x === `${id}${c.suffix ?? ""}`);
  picked = Array.from({ length: PLACES }, (_, i) =>
    known.includes(picked[i]) && picked.indexOf(picked[i]) === i ? picked[i] : "",
  );
  if (!picked.some((id) => id && drawn(id))) picked = opening(c);
  const on = picked.map((id, i) => [id, i]).filter(([id]) => id && drawn(id));
  return { ...c, all: c.lines, lines: on.map(([id]) => drawn(id)), looks: on.map(([, i]) => fig.SERIES[i]) };
}
function choices(c) {
  if (!picker) return;
  picker.hidden = !c.choose;
  url.set(
    PICK,
    c.choose && picked.join(".") !== opening(c).join(".") ? picked.join(".").replace(/\.+$/, "") : "",
    "",
  );
  if (!c.choose) return;
  const has = (id) => c.all.some(([x]) => x === `${id}${c.suffix ?? ""}`);
  const free = () => {
    const i = picked.indexOf("");
    return i < 0 ? picked.findIndex((id) => !has(id)) : i;
  };
  const focus = document.activeElement?.value;
  picker.querySelector(".line-choices").replaceChildren(
    ...c.all.map(([line, , name]) => {
      const id = c.suffix ? line.slice(0, -c.suffix.length) : line;
      const box = Object.assign(document.createElement("input"), {
        type: "checkbox",
        value: id,
        checked: picked.includes(id),
      });
      box.disabled = !box.checked && free() < 0;
      box.addEventListener("change", () => {
        const place = free();
        picked = box.checked
          ? picked.map((x, i) => (i === place ? id : x))
          : picked.map((x) => (x === id ? "" : x));
        redraw();
      });
      const label = document.createElement("label");
      label.append(box, ` ${name}`);
      return label;
    }),
  );
  if (focus) picker.querySelector(`input[value="${focus}"]`)?.focus();
}
/** Real activity names quarters where every line is quarterly. */
const byQuarter = () => data.monitor === "activity" && now().lines.every(([id]) => data.series[id].published);
const bounds = () => {
  const c = now();
  const on = view.seriesOf(c).map(([id]) => data.series[id]);
  const [first, last] = [on.map((s) => s.first).sort(), on.map((s) => s.last).sort()];
  // one series against another: the months that have both
  return c.kind === "scatter"
    ? { first: first.at(-1), last: last[0] }
    : { first: first[0], last: last.at(-1), quarterly: byQuarter() };
};

let turn = 0;
function draw(span) {
  const c = now();
  const mine = ++turn;
  if (c.choose) state.lines = picked.filter(Boolean); // a setting can depend on them
  for (const [k, s] of settings) {
    const on = !s.when || s.when(state);
    byId("labor-settings").querySelector(`[data-setting="${k}"]`).hidden = !on;
    url.set(s.name, on ? state[k] : s.fallback, s.fallback);
  }
  choices(c);
  const name = byQuarter() ? quarterLabel : month;
  sync([`${name(span.from)} to ${name(span.to)}`]);
  const all = view.seriesOf(c);
  byId("labor-builder").href =
    `${data.base}chart-builder/?chart-series=${all.map(([id, k]) => `${id}*${k}`).join(".")}&chart-range=${span.id}`;
  const root = byId("labor-chart");
  const missing = [...new Set(all.map(([id]) => id))].filter((id) => !files.has(id));
  if (missing.length) {
    root.querySelector(".figure-title").textContent = c.title;
    byId("labor-note").textContent = "";
    byId("labor-csv").disabled = true;
    root.classList.add("waiting");
    showLoading(byId("labor-chart-plot"), "the series");
    Promise.all(missing.map(load)).then(
      () => (mine === turn ? redraw() : null),
      () => (mine === turn ? showFailed(byId("labor-chart-plot"), redraw, "a series") : null),
    );
    return;
  }
  root.classList.remove("waiting");
  byId("labor-csv").disabled = false;
  const at = ([id, key], m) => {
    const f = files.get(id);
    return f[key][(m.slice(0, 4) - f.from.slice(0, 4)) * 12 + (m.slice(5, 7) - f.from.slice(5, 7))] ?? null;
  };
  const { first, last } = bounds();
  const months = [];
  for (let m = first; m <= last; m = shift(m, byQuarter() ? 3 : 1)) if (within(span)(m)) months.push(m);
  const entry = (i) => data.series[c.lines[i][0]];
  let [write, cell] = [
    (v, i = 0) => text(v, entry(i), c.lines[i][1]),
    (v) => number(v, entry(0), c.lines[0][1]),
  ];
  if (c.decimals !== undefined)
    [write, cell] = [(v) => `${count(v, c.decimals, true)} thousand`, (v) => count(v, c.decimals, true)];
  const goal = c.reference && data.reference;
  byId("labor-note").replaceChildren(
    Object.assign(document.createElement("b"), { textContent: "Note:" }),
    ` ${c.note}${goal ? ` The horizontal line is the median longer-run projection of FOMC participants, ${longMonth(goal.month)}.` : ""}`,
  );
  const source =
    [...new Set(all.map(([id]) => data.series[id].source))].join("; ") + (goal ? `. ${goal.credit}` : "");
  const csv = {
    name: `${c.id}-${span.from}-to-${span.to}`,
    unit:
      c.kind === "bars"
        ? "thousands"
        : c.at
          ? "index"
          : ({
              ratio: "ratio",
              rule: "pp",
              homes: "thousands of homes, annual rate",
              homestock: "thousands of homes",
            }[c.scale] ?? "%"),
    source,
  };
  if (c.kind === "scatter")
    return scatter(
      c,
      months.map((m) => ({ month: m, x: at(c.lines[0], m), y: at(c.lines[1], m) })),
      csv,
    );
  show("labor-chart", {
    kind: c.kind === "bars" ? "stack" : "lines",
    title: c.title,
    unit: c.unit,
    names: c.lines.map(([, , n]) => n),
    line: c.line?.[2] ?? null,
    lineUnit: csv.unit,
    scale: c.scale,
    write,
    cell,
    tick: c.kind === "bars" ? (v) => whole(v) : undefined,
    gaps: Object.assign({}, ...c.lines.map((l, i) => entry(i).gaps ?? {})),
    reference: goal
      ? {
          value: goal.value,
          label: `FOMC longer run${goal.dated ? `, ${month(goal.month)}` : ""}: ${number(goal.value, entry(0), "val")}%`,
          free: true,
        }
      : (c.at ?? null),
    status: (i, m) => statusOf(entry(i), entry(i).last, m),
    gapsOf: c.lines.map((_, i) => entry(i).gaps),
    ...quarters(c, entry),
    looks: c.looks,
    rows: months.map((m) => ({
      month: m,
      values: c.lines.map((l) => at(l, m)),
      line: c.line ? at(c.line, m) : null,
    })),
    csv,
  });
}

/** What a chart with quarterly series needs: a dot at each quarter, and each series at its own latest date. */
function quarters(c, entry) {
  const published = c.lines.map((_, i) => entry(i).published ?? null);
  if (!published.some(Boolean)) return {};
  const every = published.every(Boolean);
  return {
    own: true,
    breaks: true,
    published,
    quarterly: byQuarter(),
    rhythm: every ? "quarterly" : "monthly and quarterly",
    nameOf: (m, i) => (every || (i !== undefined && published[i]) ? quarterLabel(m) : month(m)),
  };
}

function scatter(c, all, csv) {
  const root = byId("labor-chart");
  // months at either end without both values are not on the chart
  const has = (r) => r.x !== null && r.y !== null;
  const rows = all.slice(Math.max(0, all.findIndex(has)), all.findLastIndex(has) + 1);
  const plot = root.querySelector(".plot");
  const [x, y] = c.lines.map(([, , n]) => n);
  const write = (v) => `${number(v, data.series[c.lines[0][0]], "val")}%`;
  root.querySelector(".figure-title").textContent = c.title;
  root.querySelector(".figure-legend").hidden = true;
  byId("labor-csv").disabled = !rows.some(has);
  if (!rows.some(has))
    return void plot.replaceChildren(
      Object.assign(document.createElement("p"), {
        className: "state-empty",
        textContent: "No data for this period.",
      }),
    );
  root.querySelector(".figure-unit").textContent =
    `${c.unit}, monthly, ${month(rows[0].month)} to ${month(rows.at(-1).month)}.`;
  const figure = drawScatter(rows, {
    width: Math.max(260, Math.floor(root.clientWidth)),
    label: c.title,
    xName: x,
    yName: y,
  });
  plot.replaceChildren(figure);
  const say = (r) => `${month(r.month)}: ${x.toLowerCase()} ${write(r.x)}; ${y.toLowerCase()} ${write(r.y)}`;
  pointAt(figure, rows, say, root.querySelector(".chart-readout"));
  const cell = (v) => (v === null ? "–" : number(v, data.series[c.lines[0][0]], "val"));
  fig.describe(
    plot,
    figure,
    `Dot chart: ${c.title}, one dot a month, joined in order, from ${month(rows[0].month)} to ${month(rows.at(-1).month)}. Latest, ${say(rows.at(-1))}.`,
    ["Month", `${x}, %`, `${y}, %`],
    rows.map((r) => [month(r.month), cell(r.x), cell(r.y)]),
  );
  register("labor-chart", () => ({
    name: csv.name,
    columns: ["month", `${x}, %`, `${y}, %`, "source"],
    rows: rows.map((r) => [r.month, r.x, r.y, csv.source]),
  }));
}

const sync = toolbar("labor-settings", state, () => redraw());
const redraw = dates("labor-dates", data.range, draw, bounds);
redraw();
onWidth(byId("labor-chart"), redraw);
