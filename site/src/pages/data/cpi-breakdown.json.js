import { payload } from "../../lib/breakdown-data.js";

// The CPI table of the Breakdown page, loaded when a reader switches to CPI.
export const GET = () => new Response(JSON.stringify(payload("cpi")));
