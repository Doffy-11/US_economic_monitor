import { readJson } from "../../lib/data.js";

// Each row's recent months at the four rates, for the "By month" view. Loaded the first time
// a reader asks for it, never with the default view.
export const GET = () => {
  const file = readJson("cpi_breakdown.json");
  return new Response(
    JSON.stringify({ months: file.months, rows: Object.fromEntries(file.rows.map((r) => [r.id, r.recent])) }),
  );
};
