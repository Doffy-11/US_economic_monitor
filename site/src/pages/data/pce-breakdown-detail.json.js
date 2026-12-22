import { readJson } from "../../lib/data.js";

// Each row's recent months and yearly history, for the "By month" view and the category panel.
// Loaded the first time a reader asks for them, never with the default view.
export const GET = () => {
  const file = readJson("pce_breakdown.json");
  const rows = Object.fromEntries(file.rows.map((r) => [r.id, { recent: r.recent, yearly: r.yearly }]));
  return new Response(JSON.stringify({ as_of: file.as_of, months: file.months, rows }));
};
