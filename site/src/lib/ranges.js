// The period shown by the time charts: four presets, or From and To. Either way the choice is one
// value in the address ("5y", or "2019-03_2024-06" for a custom span), so a link reproduces the view.
import { month, quarter, shift } from "./format.js";
import * as url from "./url.js";

export const RANGES = [
  { id: "1y", label: "1 year", from: (last) => shift(last, -12) },
  { id: "5y", label: "5 years", from: (last) => shift(last, -60) },
  { id: "2019", label: "Since 2019", from: () => "2019-01" },
  { id: "all", label: "All", from: () => "0000-01" },
];
export const DEFAULT_RANGE = "5y";
export const MIN_SPAN = 1; // months between From and To, at least
export const start = (id, last) => RANGES.find((r) => r.id === id).from(last);

// A custom span: "2019-03_2024-06", or "2019-03_latest" to move forward with new data.
const CUSTOM = /^(\d{4}-(0[1-9]|1[0-2]))_(\d{4}-(0[1-9]|1[0-2])|latest)$/;
/** Periods the side panels once offered; their links still open the same months. */
const FORMER = { "2y": (last) => `${shift(last, -23)}_latest`, 2016: () => "2016-01_latest" };
export const valid = (v) =>
  Object.hasOwn(FORMER, v ?? "") ||
  RANGES.some((r) => r.id === v) ||
  (CUSTOM.test(v ?? "") && (v.slice(8) === "latest" || v.slice(0, 7) < v.slice(8)));
const months = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));

/**
 * The months shown for a setting, within the data's first and last month:
 * { id, from, to, preset }. A custom span is clamped and widened to `least` months if needed.
 */
export function span(value, first, last, least = MIN_SPAN) {
  if (Object.hasOwn(FORMER, value ?? "")) return span(FORMER[value](last), first, last, least);
  const preset = RANGES.find((r) => r.id === value);
  if (preset) {
    const from = preset.from(last);
    return { id: preset.id, preset: true, from: from < first ? first : from, to: last };
  }
  if (!valid(value)) return span(DEFAULT_RANGE, first, last, least);
  let [from, to] = [value.slice(0, 7), value.slice(8)];
  if (to === "latest" || to > last) to = last;
  if (from < first) from = first;
  if (months(from, to) < least) {
    to = shift(from, least) > last ? last : shift(from, least);
    from = months(from, to) < least ? (shift(to, -least) < first ? first : shift(to, -least)) : from;
  }
  return { id: `${from}_${to === last ? "latest" : to}`, preset: false, from, to };
}

/** A span is inside it: the month filter every chart and CSV table uses. */
export const within = (s) => (m) => m >= s.from && m <= s.to;

const option = (m, text) => Object.assign(document.createElement("option"), { value: m, textContent: text });
function fill(select, months, chosen, name) {
  const wanted = `${months[0]} ${months.at(-1)} ${months.length}`;
  if (select.dataset.filled !== wanted) {
    select.replaceChildren(...months.toReversed().map((m) => option(m, name(m))));
    select.dataset.filled = wanted;
  }
  select.value = chosen;
}

/**
 * Wire a Dates control (components/Dates.astro). `bounds()` gives the data's { first, last }, and `quarterly` when
 * they are quarters, by their last month: the menus then list quarters;
 * `change(value)` gets the reader's choice, a preset or a span. Returns show(span): the page
 * calls it with the span it draws, and the buttons and menus follow.
 */
export function dateControl(id, bounds, change) {
  const root = document.getElementById(id);
  const buttons = [...root.querySelectorAll(".toggle button")];
  const [from, to] = [...root.querySelectorAll("select")];
  const custom = root.querySelector(".dates-custom");
  const unfold = (open) => {
    root.querySelector(".dates-span").hidden = !open;
    custom.setAttribute("aria-expanded", String(open));
  };
  custom?.addEventListener("click", () => unfold(custom.getAttribute("aria-expanded") !== "true"));
  for (const b of buttons) b.addEventListener("click", () => change(b.value));
  for (const select of [from, to]) {
    select.addEventListener("change", () => {
      let [a, b] = [from.value, to.value];
      // the end just chosen stands; the other moves when they cross
      const step = bounds().quarterly ? 3 : 1;
      if (a >= b) [a, b] = select === from ? [a, shift(a, step)] : [shift(b, -step), b];
      change(`${a}_${b >= bounds().last ? "latest" : b}`);
    });
  }
  return (shown) => {
    const { first, last, quarterly } = bounds();
    const step = quarterly ? 3 : 1;
    const all = Array.from({ length: months(first, last) / step + 1 }, (_, i) => shift(first, i * step));
    const name = quarterly ? quarter : month;
    fill(from, all.slice(0, -1), quarterly ? all.find((m) => m >= shown.from) : shown.from, name); // a year starts in its first quarter
    fill(to, all.slice(1), quarterly ? all.findLast((m) => m <= shown.to) : shown.to, name);
    for (const b of buttons) b.setAttribute("aria-pressed", String(shown.preset && b.value === shown.id));
    // a link with its own months shows them
    if (custom && !shown.preset) unfold(true);
  };
}

/**
 * A Dates control kept in the address under `name`. `draw(span)` draws the charts. Returns a
 * function that redraws with the current choice.
 */
export function dates(id, name, draw, bounds) {
  let value = url.get(name, valid, DEFAULT_RANGE);
  const redraw = () => {
    const { first, last } = bounds();
    const shown = span(value, first, last);
    // the address gets the months shown (one that ends at the latest month says "latest", so it moves
    // forward); the months asked for are kept, for a view whose data start earlier or end later
    url.set(name, shown.id, DEFAULT_RANGE);
    show(shown);
    draw(shown);
  };
  const show = dateControl(id, bounds, (v) => {
    value = v;
    redraw();
  });
  return redraw;
}
