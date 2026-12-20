// Text of "Underlying gauges", from gauges.json. Facts only.
import { list, longMonth, month, rate } from "./format.js";

export const FAMILIES = { cpi: "CPI", pce: "PCE" };
export const GROUPS = {
  trimmed: { parts: ["median", "trimmed_mean"], title: "Median and trimmed-mean inflation, 3 and 12\u2011month annualized rates" },
  splits: { parts: ["core_goods", "shelter", "services_ex_shelter"], title: "Core goods, shelter and services excluding shelter, 3 and 12\u2011month annualized rates" },
};

const latest = (s) => s.months.find(([m]) => m === s.as_of);

export function facts(file) {
  return Object.keys(FAMILIES)
    .map((family) => {
      const items = Object.values(file.series).filter((s) => s.family === family);
      const parts = items.map((s) => {
        const [, short, year] = latest(s);
        return `${s.name.toLowerCase()} ${rate(year)}% (${rate(short)}%)`;
      });
      return `${FAMILIES[family]}, ${longMonth(items[0].as_of)}, 12-month rate (3-month annualized): ${parts.join(", ")}.`;
    })
    .join(" ");
}

export const panelName = (s) => `${s.name}, ${FAMILIES[s.family]}`;

/** Facts on how the series are made, and months filled by a documented rule. */
export function notes(file, group) {
  const parts = [];
  if (group === "trimmed") {
    const [cpi, pce] = [file.trims.cpi, file.trims.pce];
    parts.push(`Our calculation from BLS and BEA components, following the published methods of the Cleveland Fed (median and ${cpi[0] + cpi[1]}% trimmed-mean CPI, median PCE) and the Dallas Fed (trimmed-mean PCE, ${pce[0]}% and ${pce[1]}% trimmed from the lower and upper tails). These are not Federal Reserve series.`);
    const averaged = [...new Set(Object.values(file.series).flatMap((s) => (GROUPS.trimmed.parts.includes(s.part) ? s.averaged : [])))];
    if (averaged.length) parts.push(`CPI was not published for October 2025: ${list(averaged.map(month))} use the average monthly pace of the two months, as the Cleveland Fed does.`);
  } else {
    parts.push("Published BLS and BEA indexes, except CPI services excluding shelter, which BLS does not publish: it is our calculation from core services and shelter, with their weights. PCE shelter is housing.");
  }
  return parts.join(" ");
}
