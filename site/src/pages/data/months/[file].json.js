import { payload } from "../../../lib/breakdown-data.js";
import { monthNumbers } from "../../../lib/breakdown-view.js";
import { readJson } from "../../../lib/data.js";
import { industries, monthNumbers as jobsNumbers } from "../../../lib/jobs-data.js";

// One small file per index and month: every category's rates, weights and contributions that
// month, for the Change view of PCE and CPI by category, which loads the two dates it compares; and every
// industry's, for Change and the past months of By industry.
const INDEXES = Object.fromEntries(
  ["pce", "cpi"].map((index) => [
    index,
    { data: payload(index), history: readJson(`${index}_breakdown_history.json`) },
  ]),
);

export const getStaticPaths = () => [
  ...industries().history.months.map((month) => ({
    params: { file: `jobs-${month}` },
    props: { index: "jobs", month },
  })),
  ...Object.entries(INDEXES).flatMap(([index, { data }]) =>
    data.all_months.map((month) => ({ params: { file: `${index}-${month}` }, props: { index, month } })),
  ),
];

export const GET = ({ props: { index, month } }) =>
  new Response(
    JSON.stringify(
      index === "jobs"
        ? jobsNumbers(month)
        : monthNumbers(INDEXES[index].data.rows, INDEXES[index].history, month),
    ),
  );
