// The overview: a few of the latest numbers from each topic, as facts. No verdicts.
import { month, rate } from "./format.js";
import { readings } from "./pulse.js";
import { label } from "./moved.js";
import { name as breadthName, percent } from "./breadth.js";
import { NAMES as PATH_NAMES, two } from "./path.js";

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const pct = (v) => (v === null || v === undefined ? "not available" : `${rate(v)}%`);
const signed = (v) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;

export function pulse(file) {
  const data = readings(file);
  return ["cpi_headline", "cpi_core", "pce_headline", "pce_core"].map((id) => {
    const x = data[id];
    return `${x.name}, ${month(x.asOf)}: 12-month ${pct(x.latest[12])}; 3-month annualized ${pct(x.latest[3])}.`;
  });
}

export function moved(file) {
  return ["cpi_core", "pce_core"].map((id) => {
    const m = file.measures[id];
    return `${capital(label(m))}, ${month(m.as_of)}: ${signed(m.total.now)} over one month; average of the prior 12 months ${signed(m.total.usual)}.`;
  });
}

export function breadth(file) {
  const [t] = file.thresholds;
  return ["cpi_core", "pce_core"].map((id) => {
    const m = file.measures[id];
    const row = m.months.find(([key]) => key === m.as_of);
    const n = file.thresholds.length;
    return `${breadthName(m)}, ${month(m.as_of)}: ${percent(row[1])} of spending with 12-month inflation above ${t}%; ${percent(row[1 + n])} with a 3-month rate above the 12-month rate.`;
  });
}

export function path(file) {
  return Object.entries(file.measures).map(([id, m]) => {
    const mid = m.required[Math.floor(m.required.length / 2)];
    return `${PATH_NAMES[id]}, ${month(m.as_of)}: monthly pace for a 12-month rate of ${file.goal}% in ${mid[1]} months ${two(mid[2])}%; latest 3-month average ${two(m.paces.recent.monthly)}%.`;
  });
}

export function gauges(file) {
  return ["cpi", "pce"].map((family) => {
    const items = ["median", "trimmed_mean"].map((part) => file.series[`${family}_${part}`]).filter(Boolean);
    const parts = items.map((s) => `${s.name.toLowerCase()} ${pct(s.months.find(([m]) => m === s.as_of)[2])}`);
    return `${family.toUpperCase()}, ${month(items[0].as_of)}, 12-month rate: ${parts.join(", ")}.`;
  });
}
