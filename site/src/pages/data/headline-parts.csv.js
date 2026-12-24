import { readText } from "../../lib/data.js";

export const GET = () => new Response(readText("headline_parts.csv"));
