// The period shown by the time charts: four preset buttons and a two-handle slider. Either way
// the choice is one value in the address ("5y", or "2019-03_2024-06" for a custom span), so a
// link reproduces the view.
import { month, shift } from "./format.js";
import * as url from "./url.js";

export const RANGES = [
  { id: "1y", label: "1 year", from: (last) => shift(last, -12) },
  { id: "5y", label: "5 years", from: (last) => shift(last, -60) },
  { id: "2019", label: "Since 2019", from: () => "2019-01" },
  { id: "all", label: "All", from: () => "0000-01" },
];
export const DEFAULT_RANGE = "5y";
export const MIN_SPAN = 12; // months between the two handles
export const start = (id, last) => RANGES.find((r) => r.id === id).from(last);

// A custom span: "2019-03_2024-06", or "2019-03_latest" to move forward with new data.
const CUSTOM = /^(\d{4}-(0[1-9]|1[0-2]))_(\d{4}-(0[1-9]|1[0-2])|latest)$/;
export const valid = (v) => RANGES.some((r) => r.id === v) || (CUSTOM.test(v ?? "") && (v.slice(8) === "latest" || v.slice(0, 7) < v.slice(8)));
const months = (a, b) => (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7));

/**
 * The months shown for a setting, within the data's first and last month:
 * { id, from, to, preset }. A custom span is clamped and widened to `least` months if needed.
 */
export function span(value, first, last, least = MIN_SPAN) {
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

/**
 * Wire a row of period buttons and the slider under them. `bounds()` gives the data's
 * { first, last } (it may change with other switches); `draw(span)` draws the charts.
 * Returns a function that redraws with the current choice.
 */
export function rangeButtons(id, name, draw, bounds) {
  const root = document.getElementById(id);
  const buttons = [...root.querySelectorAll("button")];
  const [low, high] = root.parentElement.querySelectorAll(".span input");
  const shown = root.parentElement.querySelector(".span output");
  let value = url.get(name, valid, DEFAULT_RANGE);
  // Phones show the presets only; "Custom" reveals the slider (docs/DESIGN.md).
  const custom = root.parentElement.querySelector(".custom-period");
  const holder = root.closest(".period");
  custom?.addEventListener("click", () => {
    const open = !holder?.classList.contains("custom-open");
    holder?.classList.toggle("custom-open", open);
    custom.setAttribute("aria-expanded", String(open));
  });
  let current;

  const index = (m) => months(bounds().first, m);
  const monthAt = (i) => shift(bounds().first, Number(i));
  const place = () => {
    const { first, last } = bounds();
    current = span(value, first, last);
    for (const input of [low, high]) input.max = months(first, last);
    low.value = index(current.from);
    high.value = index(current.to);
    low.setAttribute("aria-valuetext", month(current.from));
    high.setAttribute("aria-valuetext", month(current.to));
    shown.textContent = `${month(current.from)} to ${month(current.to)}`;
    const track = low.parentElement;
    track.style.setProperty("--a", low.value / low.max);
    track.style.setProperty("--b", high.value / high.max);
    for (const b of buttons) b.setAttribute("aria-pressed", String(current.preset && b.value === current.id));
    if (!current.preset && holder) {
      holder.classList.add("custom-open");
      custom?.setAttribute("aria-expanded", "true");
    }
  };
  const redraw = () => {
    place();
    // An older link ending at the latest month is rewritten as "latest", so it moves forward.
    if (!current.preset && value !== current.id) url.set(name, (value = current.id), DEFAULT_RANGE);
    draw(current);
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      value = button.value;
      url.set(name, value, DEFAULT_RANGE);
      redraw();
    });
  }
  let frame = null;
  const slide = (moved) => () => {
    let [a, b] = [Number(low.value), Number(high.value)];
    if (b - a < MIN_SPAN) {
      if (moved === low) a = Math.max(0, b - MIN_SPAN);
      else b = Math.min(Number(high.max), a + MIN_SPAN);
      if (b - a < MIN_SPAN) [a, b] = moved === low ? [b - MIN_SPAN, b] : [a, a + MIN_SPAN];
    }
    value = span(`${monthAt(a)}_${monthAt(b)}`, bounds().first, bounds().last).id;
    url.set(name, value, DEFAULT_RANGE);
    place();
    frame ??= requestAnimationFrame(() => {
      frame = null;
      draw(current);
    });
  };
  low.addEventListener("input", slide(low));
  high.addEventListener("input", slide(high));
  return redraw;
}
