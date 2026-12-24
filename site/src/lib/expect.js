// Inflation expectations: the switch between the Overview and the histories. A series' numbers
// load when it is first shown (the files of Build a chart); those in no file come with the page.
import { register } from "./csv.js";
import { month, shift } from "./format.js";
import { getData } from "./load.js";
import { dates, valid, within } from "./ranges.js";
import { statusOf } from "./status.js";
import { onWidth } from "./svg.js";
import { showFailed, showLoading } from "./table-ui.js";
import { show } from "./time-figure.js";
import { toolbar } from "./toolbar.js";
import * as url from "./url.js";
import * as view from "./expect-view.js";

const page = JSON.parse(document.getElementById("expect-data").textContent);
const byId = (id) => document.getElementById(id);
const state = Object.fromEntries(
  Object.entries(view.SETTINGS).map(([k, s]) => [k, url.get(s.name, Object.keys(s.options), s.fallback)]),
);
// before December 2026 the page had no switch, and opened on households: an address with dates only
if (url.get("expect-who", (v) => v !== null, null) === null && url.get("expect-range", valid, null))
  state.who = "households";

const files = new Map(
  Object.entries(page.series)
    .filter(([, s]) => s.data)
    .map(([id, s]) => [id, s.data]),
);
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
const chart = () => view.chart(state, page.latest);
const bounds = () => {
  const on = (
    state.who === "overview" ? view.chart({ ...view.DEFAULTS, who: "households" }, page.latest) : chart()
  ).lines.map(([id]) => page.series[id]);
  return {
    first: on.map((s) => s.first).sort()[0],
    last: on
      .map((s) => s.last)
      .sort()
      .at(-1),
  };
};
function months(from, to) {
  const out = [];
  for (let m = from; m <= to; m = shift(m, 1)) out.push(m);
  return out;
}
function sourcesOf(list) {
  byId("expect-sources").replaceChildren(
    ...view.credits(list).map((parts) => {
      const li = document.createElement("li");
      li.append(
        ...parts.map((p) =>
          p.href ? Object.assign(document.createElement("a"), { href: p.href, textContent: p.text }) : p.text,
        ),
      );
      return li;
    }),
  );
}

let turn = 0;
function draw() {
  for (const [k, s] of Object.entries(view.SETTINGS)) {
    const on = !s.when || s.when(state);
    byId("expect-settings").querySelector(`[data-setting="${k}"]`).hidden = !on;
    url.set(s.name, on ? state[k] : s.fallback, s.fallback);
  }
  const first = state.who === "overview";
  byId("expect-overview").hidden = !first;
  byId("expect-history").hidden = first;
  byId("expect-open").hidden = first;
  byId("expect-dates").hidden = first; // latest values only: there is no period to choose
  const lines = first ? page.overview.groups.flatMap((g) => g.rows.map((r) => [r.id])) : chart().lines;
  sourcesOf([...new Set(lines.map(([id]) => page.series[id].source))].map((i) => page.sources[i]));
  const held = lines.filter(([id]) => page.series[id].download === false).length;
  byId("expect-csv").hidden = byId("expect-dot").hidden = held === lines.length;
  byId("expect-nofile").hidden = !held;
  if (first) {
    turn++;
    url.set("expect-range", "", "");
    sync();
    byId("expect-csv").disabled = false;
    register("expect-chart", () => view.overviewTable(page.overview));
  } else redraw();
}
function drawHistory(span) {
  const c = chart();
  const mine = ++turn;
  sync([`${month(span.from)} to ${month(span.to)}`]);
  byId("expect-builder").href =
    `${page.base}chart-builder/?chart-series=${c.lines.map(([id]) => `${id}*val`).join(".")}&chart-range=${span.id}`;
  const missing = c.lines.map(([id]) => id).filter((id) => !files.has(id));
  if (missing.length) {
    // never the last view's chart, or its file, under the new name
    byId("expect-chart").querySelector(".figure-title").textContent = c.title;
    byId("expect-note").textContent = "";
    byId("expect-csv").disabled = true;
    byId("expect-chart").classList.add("waiting");
    showLoading(byId("expect-chart-plot"), "the series");
    Promise.all(missing.map(load)).then(
      () => (mine === turn ? redraw() : null),
      () => (mine === turn ? showFailed(byId("expect-chart-plot"), redraw, "a series") : null),
    );
    return;
  }
  byId("expect-chart").classList.remove("waiting");
  const on = c.lines.map(([id]) => ({ ...page.series[id], ...files.get(id) }));
  const value = (s, m) => {
    const i = (m.slice(0, 4) - s.from.slice(0, 4)) * 12 + (m.slice(5, 7) - s.from.slice(5, 7));
    return s.val[i] ?? null;
  };
  const { first, last } = bounds();
  const early = on.find((s) => s.preliminary);
  const running = on.find((s) => s.through);
  byId("expect-note").textContent =
    `Note: ${c.note}${early ? ` The estimate for ${month(early.last)} is preliminary.` : ""}${running ? ` The latest month is the average through ${running.through}.` : ""}`;
  const credits = [...new Set(on.map((s) => s.source))].map((i) => page.sources[i].credit);
  show("expect-chart", {
    kind: "lines",
    title: c.title,
    unit: c.unit,
    names: c.lines.map(([, n]) => n),
    digits: c.digits ?? 1,
    suffix: c.index ? "" : "%",
    line: null,
    status: (i, m) => statusOf({ to_date: on[i].through, preliminary: on[i].preliminary }, on[i].last, m),
    published: on.map((s) => s.published),
    own: true,
    reference: c.goal === false ? null : page.goal,
    rows: months(first, last)
      .filter(within(span))
      .map((m) => ({ month: m, values: on.map((s) => value(s, m)) })),
    // a view whose every series is in no file has no CSV at all
    csv: on.some((s) => s.download === false)
      ? null
      : {
          name: `inflation-expectations-${c.id}-${span.from}-to-${span.to}`,
          unit: c.index ? "index" : "%",
          source: credits.join(" "),
        },
  });
}

const sync = toolbar("expect-settings", state, () => draw());
const redraw = dates("expect-dates", "expect-range", drawHistory, bounds);
draw();
onWidth(byId("expect-history"), () => (state.who === "overview" ? null : redraw()));
