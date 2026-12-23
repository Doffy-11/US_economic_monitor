import { payload } from "../../lib/breakdown-data.js";

// The CPI table of Inflation by category, loaded when a reader switches to CPI.
export const GET = () => new Response(JSON.stringify(payload("cpi")));
