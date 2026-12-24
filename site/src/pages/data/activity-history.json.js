import { readText } from "../../lib/data.js";

// Monthly and quarterly history of every real activity measure in a file, for the panel and the views over time.
export const GET = () => new Response(readText("activity/history.json"));
