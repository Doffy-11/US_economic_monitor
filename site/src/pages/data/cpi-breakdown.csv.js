import { readText } from "../../lib/data.js";

export const GET = () => new Response(readText("cpi_breakdown.csv"));
