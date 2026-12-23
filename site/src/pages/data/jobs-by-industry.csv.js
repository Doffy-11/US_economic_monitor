import { industriesCsv } from "../../lib/jobs-data.js";

export const GET = () => new Response(industriesCsv());
