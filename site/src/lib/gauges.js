// Text of "Underlying gauges", from gauges.json. Facts only.
import { list, longMonth, month, rate } from "./format.js";
import { spelled } from "./labels.js";

export const FAMILIES = { cpi: "CPI", pce: "PCE" };
export const GROUPS = {
  trimmed: { parts: ["median", "trimmed_mean"], title: "Median and trimmed-mean inflation: 3m ann. and y/y" },
  splits: { parts: ["core_goods", "shelter", "services_ex_shelter"], title: "Core goods, shelter and services excluding shelter: 3m ann. and y/y" },
};

const latest = (s) => s.months.find(([m]) => m === s.as_of);

export function facts(file) {
  return Object.keys(FAMILIES)
    .map((family, i) => {
      const items = Object.values(file.series).filter((s) => s.family === family);
      const parts = items.map((s) => {
        const [, , short, , year] = latest(s);
        return `${s.name.toLowerCase()} ${rate(year)}% (${rate(short)}%)`;
      });
      const head = i ? "y/y (3m ann.)" : `${spelled("yy")}, with the ${spelled("ann3")} in brackets`;
      return `${FAMILIES[family]}, ${longMonth(items[0].as_of)}, ${head}: ${parts.join(", ")}.`;
    })
    .join(" ");
}

export const panelName = (s) => `${s.name}, ${FAMILIES[s.family]}`;

/** How each figure's series are built: method only (the months filled by a rule are in `averaged`). */
export function notes(file, group) {
  if (group === "trimmed") {
    const [cpi, pce] = [file.trims.cpi, file.trims.pce];
    return `Each month the components’ m/m changes are ranked and weighted by spending; the median is the change at the middle of the weight, and the trimmed mean averages what is left after cutting the tails. Our calculation, following the published methods of the Cleveland Fed (median and ${cpi[0] + cpi[1]}% trimmed-mean CPI, median PCE) and the Dallas Fed (trimmed-mean PCE, ${pce[0]}% and ${pce[1]}% from the lower and upper tails); these are not Federal Reserve series. All four cover all items, food and energy included, not core only. 3m ann. and y/y compound the monthly values; where a CPI month was never published, the months it spans use their average m/m, as the Cleveland Fed does.`;
  }
  return "Published BLS and BEA indexes, except CPI services excluding shelter, which BLS does not publish: we chain it from core services and shelter with their relative importance. 3m ann. uses seasonally adjusted indexes; CPI y/y does not. PCE shelter is housing.";
}

/** Months filled by the documented rule, for a collapsible table. */
export const averaged = (file) =>
  [...new Set(Object.values(file.series).flatMap((s) => (GROUPS.trimmed.parts.includes(s.part) ? s.averaged : [])))].sort().map(month);
