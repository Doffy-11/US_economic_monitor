import { readText } from "../../lib/data.js";

export const GET = () => new Response(readText("rates_quarterly.csv"));
