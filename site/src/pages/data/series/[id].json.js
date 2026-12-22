import { files } from "../../../lib/builder-data.js";

// One file per series of the Chart builder; the page loads a series only when it is chosen.
export function getStaticPaths() {
  return Object.keys(files()).map((id) => ({ params: { id } }));
}

export const GET = ({ params }) => new Response(JSON.stringify(files()[params.id]));
