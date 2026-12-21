import { readText } from "../../lib/data.js";

// Shares for a reader's own threshold; the page loads this only when the control is used.
export const GET = () => new Response(readText("breadth_custom.json"));
