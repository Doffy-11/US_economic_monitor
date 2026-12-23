import { readText } from "../../lib/data.js";

// Monthly history of every labor market measure, for the panel and By month; loaded on first use.
export const GET = () => new Response(readText("labor/history.json"));
