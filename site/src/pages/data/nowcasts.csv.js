import { readText } from "../../lib/data.js";

// The New York Fed's estimates and BEA's first ones; GDPNow is in no file (config/sources.yaml).
export const GET = () => new Response(readText("activity/nowcasts.csv"));
