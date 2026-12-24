import { payload } from "../../lib/jobs-data.js";
import { measures } from "../../lib/labor-data.js";

// The table of the Jobs page, loaded the first time a reader opens By industry.
export const GET = () => new Response(JSON.stringify(payload(measures().release)));
