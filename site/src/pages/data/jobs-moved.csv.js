import { movedCsv } from "../../lib/jobs-data.js";

export const GET = () => new Response(movedCsv());
