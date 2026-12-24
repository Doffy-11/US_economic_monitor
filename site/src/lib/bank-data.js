// Series of the Federal Reserve Banks and the Treasury, at build time, exactly as in
// pce_alternatives.json: nothing is computed here.
import { readJson } from "./data.js";
import { measures } from "./measures-data.js";

/** {months, rows: {id: {name, credit, source, through, values}}}, cut to the months with a value. */
export function bankSeries(ids) {
  const { file } = measures();
  const history = readJson("pce_alternatives_history.json");
  const found = new Map(file.groups.flatMap((g) => g.rows).map((r) => [r.id, r]));
  const has = history.months.map((_, i) => ids.some((id) => (history.rows[id].yy[i] ?? null) !== null));
  const [a, b] = [has.indexOf(true), has.lastIndexOf(true) + 1];
  return {
    months: history.months.slice(a, b),
    rows: Object.fromEntries(
      ids.map((id) => {
        const r = found.get(id);
        return [
          id,
          {
            name: r.name,
            credit: r.credit,
            source: r.source,
            through: r.through ?? null,
            retrieved: r.retrieved ?? null,
            stale: r.status === "stale",
            values: history.rows[id].yy.slice(a, b),
          },
        ];
      }),
    ),
  };
}
