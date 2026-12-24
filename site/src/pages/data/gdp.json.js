import { readText } from "../../lib/data.js";

// Every component of GDP by quarter; the GDP page loads it when By component is chosen.
export const GET = () => new Response(readText("activity/gdp.json"));
