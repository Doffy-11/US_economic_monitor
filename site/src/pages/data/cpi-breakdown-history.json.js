import { readText } from "../../lib/data.js";

// Every month of every CPI breakdown row (rates and share of spending), for a past month in the
// table or a period in "By month"; the page loads it only when one is chosen.
export const GET = () => new Response(readText("cpi_breakdown_history.json"));
