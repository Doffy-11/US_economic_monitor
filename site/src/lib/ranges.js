// Period buttons shared by the time charts. The choice is kept in the address, so a link
// reproduces the view.
import { shift } from "./format.js";

export const RANGES = [
  { id: "1y", label: "1 year", from: (last) => shift(last, -12) },
  { id: "5y", label: "5 years", from: (last) => shift(last, -60) },
  { id: "2019", label: "Since 2019", from: () => "2019-01" },
  { id: "all", label: "All", from: () => "0000-01" },
];
export const DEFAULT_RANGE = "5y";
export const start = (id, last) => RANGES.find((r) => r.id === id).from(last);

export function setParam(key, value, usual) {
  const url = new URL(location.href);
  if (value === usual) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(null, "", url);
}

/** Wire a row of period buttons; returns a function that redraws with the current choice. */
export function rangeButtons(id, param, draw) {
  const buttons = [...document.querySelectorAll(`#${id} button`)];
  const asked = new URLSearchParams(location.search).get(param);
  let current = RANGES.some((r) => r.id === asked) ? asked : DEFAULT_RANGE;
  const redraw = () => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.value === current));
    draw(current);
  };
  for (const button of buttons) {
    button.addEventListener("click", () => {
      current = button.value;
      setParam(param, current, DEFAULT_RANGE);
      redraw();
    });
  }
  return redraw;
}
