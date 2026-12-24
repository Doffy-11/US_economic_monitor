import { industries } from "../../lib/jobs-data.js";

// Every month of every industry, for a period of By month that is not the latest one.
export const GET = () =>
  new Response(JSON.stringify({ months: industries().history.months, rows: industries().history.rows }));
