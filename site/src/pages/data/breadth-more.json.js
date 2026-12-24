import { readJson } from "../../lib/data.js";

// Shares counting each category once, and contributions, for the fixed thresholds; the page
// loads this only when the Count or Show setting is changed.
export const GET = () => {
  const file = readJson("breadth.json");
  const n = file.thresholds.length;
  const measures = Object.fromEntries(
    Object.entries(file.measures).map(([id, m]) => [
      id,
      Object.fromEntries(m.months.map(([month, ...v]) => [month, v.slice(n + 2)])),
    ]),
  );
  return new Response(JSON.stringify({ thresholds: file.thresholds, measures }));
};
