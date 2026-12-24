import { movedHistory } from "../../lib/spending-data.js";

// Earlier months of What moved in consumer spending, loaded the first time a reader picks one.
export const GET = () => new Response(JSON.stringify(movedHistory()));
