import { industries, industryHistory } from "../../../lib/jobs-data.js";

// One industry's history, loaded when it is chosen.
export const getStaticPaths = () => industries().file.rows.map((r) => ({ params: { id: r.id } }));
export const GET = ({ params }) => new Response(JSON.stringify(industryHistory(params.id)));
