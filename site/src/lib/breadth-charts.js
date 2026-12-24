// Draws the breadth charts for the chosen index and scope: shares above each threshold, and the
// share with 3m ann. above y/y. The switches are kept in the address.
import * as Plot from "@observablehq/plot";
import {
  coverageRows,
  customKind,
  customShares,
  moveRows,
  name,
  percent,
  pick,
  rows,
  settings,
  valueText,
  viewHowto,
  viewNote,
  viewTitle,
  wording,
} from "./breadth.js";
import { fillRows, showFailed, showLoading } from "./table-ui.js";
import { toolbar } from "./toolbar.js";
import * as fig from "./figure.js";
import { month } from "./format.js";
import { dates, within } from "./ranges.js";
import { register } from "./csv.js";
import { breadthAbove, breadthFaster } from "./tables.js";
import { getData } from "./load.js";
import * as url from "./url.js";
import { onWidth } from "./svg.js";

const page = JSON.parse(document.getElementById("breadth-data").textContent);
const T = page.thresholds;
const toDate = (key) => new Date(`${key}-01T00:00:00Z`);
const next = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
const mid = (r) => new Date((+r.date + +next(r.date)) / 2);
const [LOW, HIGH, STEP] = page.custom_range;
const allowed = (v) =>
  /^\d+(\.\d+)?$/.test(v ?? "") &&
  Number(v) >= LOW &&
  Number(v) <= HIGH &&
  Math.abs((Number(v) - LOW) / STEP - Math.round((Number(v) - LOW) / STEP)) < 1e-9;
// PCE first: finer categories and a denominator that does not change (docs/METHODS.md).
const state = {
  view: url.get("breadth-view", ["above", "faster"], "above"),
  family: url.get("breadth-index", ["cpi", "pce"], "pce"),
  scope: url.get("breadth-scope", ["core", "ex"], "core") === "ex" ? "core_ex_shelter" : "core",
  custom: (() => {
    const v = url.get("breadth-custom", allowed, null);
    return v === null ? null : Number(v);
  })(),
  weight: url.get("breadth-weight", ["spending", "equal"], "spending"),
  show: url.get("breadth-show", ["share", "contribution"], "share"),
};

/* ---- Counted shares and contributions: loaded the first time Count or Show is changed ---- */

let moreFile = null;
let moreLoading = null;
const needsMore = () =>
  settings(state).weight === "equal" || (state.view === "above" && state.show === "contribution");
function loadMore() {
  moreLoading ??= getData("breadth-more.json")
    .then((data) => (moreFile = data))
    .catch((e) => {
      moreLoading = null;
      throw e;
    }); // a failed load is forgotten, so Retry fetches again
  return moreLoading;
}

/* ---- The reader's threshold: its shares are loaded the first time it is used ---- */

let customFile = null;
let loading = null;
function loadCustom() {
  loading ??= getData("breadth-custom.json")
    .then((data) => (customFile = data))
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}
const byId = (id) => document.getElementById(id);

function chart(holder, data, lines, label, refs = [0, 100], domain = [0, 100], fmt = percent) {
  const width = Math.max(260, Math.floor(holder.clientWidth));
  const latest = data.findLast((r) => lines.some((l) => r[l.key] !== null));
  // each line is named at its end with its latest value: "at or above 3%: 51%"
  const items = lines.map((l, i) => ({ ...l, ...fig.SERIES[i], label: `${l.label}: ${fmt(latest[l.key])}` }));
  const points = items.flatMap((s) => data.filter((r) => r[s.key] !== null).map((r) => [mid(r), r[s.key]]));
  const dates = [data[0].date, next(data.at(-1).date)];
  const ends = fig.legend(
    items,
    points,
    items.map((s) => [mid(latest), latest[s.key]]),
    fig.TEXT,
    8,
    true,
  );
  const say = (r) =>
    `${month(r.month)}: ${lines.map((l) => `${l.label}: ${r[l.key] === null || r[l.key] === undefined ? "not available" : fmt(r[l.key])}`).join("; ")}`;
  const longest = Math.max(...items.map((s) => s.label.length));
  const figure = Plot.plot({
    // axis numbers sit left of the plot, clear of the lines
    width,
    height: 380,
    marginLeft: 34,
    marginRight: 14 + longest * 7,
    marginTop: 16,
    marginBottom: 28,
    style: fig.chartStyle,
    ariaLabel: label,
    x: { type: "utc", domain: dates, label: null },
    y: { domain, label: null },
    marks: [
      fig.timeAxis13(dates, month),
      fig.grid((d) => d),
      fig.baseline(),
      Plot.axisY({ tickSize: 0, tickPadding: 6, fill: "var(--muted)", fontSize: fig.TEXT, label: null }),
      fig.reference(refs),
      ...items.map((s) => fig.line(data, { x: mid, y: (r) => r[s.key] ?? NaN }, s)),
      ends,
    ],
  });
  const plot = holder.querySelector(".plot");
  plot.replaceChildren(figure);
  // the shared crosshair: pointer or arrow keys, with month, values and unit in the readout
  let readout = holder.querySelector(".chart-readout");
  if (!readout) {
    readout = Object.assign(document.createElement("p"), { className: "chart-readout" });
    readout.setAttribute("aria-live", "polite");
    plot.before(readout);
  }
  readout.textContent = say(latest);
  fig.crosshair(
    figure,
    data.map((r) => ({ ...r, date: mid(r) })),
    say,
    readout,
  );
  if (!plot.id) plot.id = "breadth-plot";
  fig.describe(
    plot,
    figure,
    `Line chart: ${label}, monthly from ${month(data[0].month)} to ${month(data.at(-1).month)}. Latest, ${say(latest)}.`,
    ["Month", ...lines.map((l) => l.label)],
    data.map((r) => [
      month(r.month),
      ...lines.map((l) => (r[l.key] === null || r[l.key] === undefined ? "–" : fmt(r[l.key]))),
    ]),
  );
}

const bounds = () => {
  const m = page.measures[`${state.family}_${state.scope}`];
  return { first: m.months[0][0], last: m.as_of };
};

function draw(span) {
  url.set("breadth-view", state.view, "above");
  url.set("breadth-index", state.family, "pce");
  url.set("breadth-scope", state.scope === "core" ? "core" : "ex", "core");
  // "Counted equally" applies to shares only: Contribution turns it off
  if (state.view === "above" && state.show === "contribution") state.weight = "spending";
  url.set("breadth-weight", state.weight, "spending");
  url.set("breadth-show", state.show, "share");
  const key = `${state.family}_${state.scope}`;
  const m = page.measures[key];
  const above = state.view === "above";
  const s = settings({ ...state });
  // "Counted equally" applies to shares only: off, with the reason, when Contribution is chosen
  const equalOff = above && state.show === "contribution";
  const equalButton = byId("breadth-settings").querySelector('[data-setting="weight"] button[value="equal"]');
  equalButton.disabled = equalOff;
  byId("breadth-equal-off").hidden = !equalOff;
  const more = moreFile ? moreFile.measures[key] : null;
  const custom =
    above && state.custom !== null && customFile
      ? customShares(customFile, key, state.custom, customKind(s))
      : null;
  const extra = custom ? { threshold: state.custom, values: custom } : null;
  const data = rows(m, T, more)
    .filter((r) => within(span)(r.month))
    .map((r) => {
      const v = pick(r, s);
      return {
        ...r,
        date: toDate(r.month),
        ...Object.fromEntries(T.map((t, i) => [`t${i}`, v?.[i] ?? null])),
        faster: v?.[0] ?? null,
        ...(custom ? { custom: custom[r.month] ?? null } : {}),
      };
    });
  const words = wording(m, s);
  const contribution = above && s.show === "contribution";
  const fmt = (v) => valueText(v, s);
  byId("breadth-custom-setting").hidden = !above;
  byId("breadth-settings").querySelector(".more-options").hidden = !above;
  byId("breadth-title").textContent = viewTitle(m, state.view, T, custom ? state.custom : null, s);
  byId("breadth-subtitle").textContent =
    `${state.view === "faster" && s.weight === "equal" ? `Percent of ${name(m).replace("Core", "core")} categories, monthly` : words.unit}, ${month(span.from)} to ${month(span.to)}.`;
  byId("breadth-howto").textContent = viewHowto(state.view, s);
  byId("breadth-note").textContent = viewNote(state.view, s);
  byId("breadth-settings").querySelector('[data-setting="show"]').hidden = !above;
  sync([...(custom ? [`threshold ${state.custom}%`] : []), `${month(span.from)} to ${month(span.to)}`]);
  byId("breadth-source").textContent =
    m.family === "cpi" ? "U.S. Bureau of Labor Statistics" : "U.S. Bureau of Economic Analysis";
  // numbers of another setting never stand under this one's title: "Loading…" until they arrive
  const waiting =
    needsMore() && !moreFile ? loadMore : above && state.custom !== null && !customFile ? loadCustom : null;
  if (waiting) {
    const plot = byId("breadth-chart").querySelector(".plot");
    byId("breadth-chart").querySelector(".chart-readout")?.replaceChildren();
    byId(`${plot.id}-numbers`)?.replaceChildren();
    showLoading(plot, "the shares");
    waiting().then(redraw, () => showFailed(plot, redraw, "the shares"));
    return;
  }
  if (above) {
    const lines = T.map((t, i) => ({ key: `t${i}`, label: `at or above ${t}%` }));
    if (custom) lines.push({ key: "custom", label: `at or above ${state.custom}%` });
    // contributions: from zero to the largest value shown, in whole points
    const top = contribution
      ? Math.max(
          1,
          Math.ceil(
            Math.max(
              ...data
                .flatMap((r) => [...T.map((t, i) => r[`t${i}`]), r.custom ?? null])
                .filter((v) => v !== null),
            ),
          ),
        )
      : 100;
    chart(
      byId("breadth-chart"),
      data,
      lines,
      `${viewTitle(m, "above", T, custom ? state.custom : null, s)}; the numbers are in the CSV file`,
      contribution ? [0] : [0, 100],
      [0, top],
      fmt,
    );
    register("breadth-view", () => breadthAbove(m, T, span, extra, s, more));
  } else {
    chart(
      byId("breadth-chart"),
      data,
      [{ key: "faster", label: "3m ann. above y/y" }],
      `${viewTitle(m, "faster", T, null, s)}; the numbers are in the CSV file`,
      [0, 50, 100],
    );
    register("breadth-view", () => breadthFaster(m, T, span));
  }
  const moves = moveRows(m, span.from, span.to);
  const box = byId("breadth-moves");
  box.hidden = !above || !moves.length;
  box.querySelector("summary").textContent =
    `Monthly changes of more than ${page.move_points} points (${moves.length})`;
  byId("breadth-moves-caption").textContent =
    `${name(m)}: months in which the share at or above a threshold changed by more than ${page.move_points} points from the previous month for which data are available. The category named accounts for more than half of the change.`;
  fillRows(box.querySelector("tbody"), moves);
  byId("breadth-coverage-caption").textContent = `${name(m)}, period shown.`;
  fillRows(byId("breadth-coverage").querySelector("tbody"), coverageRows(m, T, span.from, span.to));
  byId("breadth-count").hidden = above;
  fillRows(
    byId("breadth-count-table").tBodies[0],
    rows(m, T)
      .slice(-13)
      .reverse()
      .map((r) => [month(r.month), percent(r.above), percent(r.count)]),
  );
  byId("breadth-count-caption").textContent =
    `${name(m)}: share with 3m ann. above y/y, weighted by spending and counting each category once.`;
}

const sync = toolbar("breadth-settings", state, () => redraw());
const redraw = dates("breadth-dates", "breadth-range", draw, bounds);
const slider = byId("breadth-custom");
const shown = byId("breadth-custom-value");
function setCustom(value) {
  state.custom = value;
  url.set("breadth-custom", value === null ? null : String(value), null);
  shown.textContent = value === null ? "not set" : `${value}%`;
  redraw();
}
slider.addEventListener("input", () => setCustom(Number(slider.value)));
byId("breadth-custom-reset").addEventListener("click", () => {
  slider.value = LOW;
  setCustom(null);
});
if (state.custom !== null) {
  slider.value = state.custom;
  setCustom(state.custom);
  // a shared link with a threshold opens "More options", so the setting is visible
  byId("breadth-settings-more").hidden = false;
  byId("breadth-settings").querySelector(".more-options").setAttribute("aria-expanded", "true");
}

onWidth(byId("breadth-chart"), redraw);
