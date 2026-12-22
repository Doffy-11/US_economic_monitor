import { readJson } from "../../../lib/data.js";

// One file per category: every month at the four rates, for the category panel. A reader loads
// only the rows they open (and the one they compare with).
const history = readJson("cpi_breakdown_history.json");

export function getStaticPaths() {
  return Object.keys(history.rows).map((id) => ({ params: { id } }));
}

export const GET = ({ params }) => {
  const { points, ...rates } = history.rows[params.id];
  return new Response(JSON.stringify({ months: history.months, ...rates }));
};
