import { readText } from "../../lib/data.js";

// Every month of every PCE breakdown row (rates and share of spending), for a past month in the
// table or a period in "By month"; the page loads it only when one is chosen.
export const GET = () => new Response(readText("pce_breakdown_history.json"));
