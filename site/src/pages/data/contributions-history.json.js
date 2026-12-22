import { readText } from "../../lib/data.js";

// Earlier months of What moved, loaded the first time a reader picks one.
export const GET = () => new Response(readText("contributions_history.json"));
