import { movedHistory } from "../../lib/jobs-data.js";

// Earlier months of the Labor market's What moved, loaded the first time a reader picks one.
export const GET = () => new Response(JSON.stringify(movedHistory()));
