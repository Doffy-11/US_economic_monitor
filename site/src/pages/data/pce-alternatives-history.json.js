import { readText } from "../../lib/data.js";

// Monthly history of every alternative measure, for the panel; loaded when a measure is chosen.
export const GET = () => new Response(readText("pce_alternatives_history.json"));
