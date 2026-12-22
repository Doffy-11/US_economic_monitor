import { readText } from "../../lib/data.js";

// Inputs of "Make your own"; loaded the first time a reader leaves something out.
export const GET = () => new Response(readText("pce_custom.json"));
