import { payload } from "../../lib/breakdown-data.js";

// The table of the PCE page, loaded the first time a reader opens By category.
export const GET = () => new Response(JSON.stringify(payload("pce")));
