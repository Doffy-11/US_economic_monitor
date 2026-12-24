import { readText } from "../../lib/data.js";

export const GET = () => new Response(readText("activity/spending_moved.csv"));
