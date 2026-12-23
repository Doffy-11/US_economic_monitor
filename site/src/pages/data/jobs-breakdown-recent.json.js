import { recent } from "../../lib/jobs-data.js";

// The last twelve months of every industry and the cut points of its colors, for By month.
export const GET = () => new Response(JSON.stringify(recent()));
