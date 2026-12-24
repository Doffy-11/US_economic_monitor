import { bankFile } from "../../lib/contributions-bank.js";

// The San Francisco Fed's splits on Contributions over time; loaded when one is first chosen.
export const GET = () => {
  const { months, rows, totals } = bankFile();
  return new Response(
    JSON.stringify({
      months,
      rows: Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, { values: r.values }])),
      totals,
    }),
  );
};
