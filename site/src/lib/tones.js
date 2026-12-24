// By month colors of a Compare table, from its settings (compare-settings.js).
import { cutsFor, legend, tone } from "./breakdown-view.js";
import { rate } from "./format.js";

const at = (sorted, p) => {
  // linear between the two nearest values
  const i = (sorted.length - 1) * p;
  const [a, b] = [sorted[Math.floor(i)], sorted[Math.ceil(i)]];
  return a + (b - a) * (i - Math.floor(i));
};

/** The four cut points of a series at one rate: the tenth, 25th, 75th and 90th percentiles of its
 * own values since `since` (or its first). Null when its history is shorter than `years`. */
export function historyCuts(months, values, { since, years }) {
  const own = months
    .map((m, i) => [m, values[i]])
    .filter(([m, v]) => m >= since && v !== null && v !== undefined);
  if (!own.length) return null;
  const month = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  if (month(own.at(-1)[0]) - month(own[0][0]) + 1 < years * 12) return null;
  const sorted = own.map(([, v]) => v).sort((a, b) => a - b);
  return [0.1, 0.25, 0.75, 0.9].map((p) => at(sorted, p));
}
/** "above2" (top tenth), "above" (next 15 percent), "falling2" (bottom tenth), "falling" (next 15
 * percent) or "". Two shades of orange and two of blue: high or low for this series, not good or bad. */
export function historyTone(value, cuts) {
  if (!cuts || value === null || value === undefined) return "";
  if (value >= cuts[3]) return "above2";
  if (value >= cuts[2]) return "above";
  if (value <= cuts[0]) return "falling2";
  return value <= cuts[1] ? "falling" : "";
}

/** (row, value) => the color of a cell at one rate. `history`: {months, rows: {id: {rate: []}}}. */
export function colorer(settings, data, history, key) {
  if (settings.colors.kind === "steps")
    return (row, value) => (row.unit === "rate" ? tone(value, cutsFor(data, key), key) : "");
  const cuts = new Map();
  const cutsOf = (row) => {
    if (!cuts.has(row.id))
      cuts.set(row.id, historyCuts(history.months, history.rows[row.id]?.[key] ?? [], settings.colors));
    return cuts.get(row.id);
  };
  const color = (row, value) => historyTone(value, cutsOf(row));
  color.has = (row) => cutsOf(row) !== null; // long enough a history to have colors
  return color;
}

/** The key above the table: {shades: [{tone, text}], low, none}. */
export function key(settings, data, rateKey) {
  if (settings.colors.kind === "steps")
    return {
      shades: legend(data, rateKey).shades,
      low: [{ tone: "falling", text: "Prices falling" }],
      none: `No color: 0 to ${rate(data.goal, 0)}%, or not a rate in percent`,
    };
  return {
    shades: [
      { tone: "above2", text: "Top tenth" },
      { tone: "above", text: "Next 15 percent" },
    ],
    low: [
      { tone: "falling2", text: "Bottom tenth" },
      { tone: "falling", text: "Next 15 percent" },
    ],
    none: "No color: the middle half",
    note: "Orange is high and blue is low relative to the series’ own history.",
  };
}
