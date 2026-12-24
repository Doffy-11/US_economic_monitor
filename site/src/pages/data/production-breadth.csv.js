import { readText } from "../../lib/data.js";

export const GET = () => new Response(readText("activity/production_breadth.csv"));
