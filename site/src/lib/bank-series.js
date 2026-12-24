// Bank and Treasury series in the page (their data come from bank-data.js at build time).
/** [{month, values}] of some series, from the first to the last month with any value. */
export function monthly(data, ids) {
  const all = data.months.map((month, i) => ({
    month,
    values: ids.map((id) => data.rows[id].values[i] ?? null),
  }));
  const has = (r) => r.values.some((v) => v !== null);
  return all.slice(all.findIndex(has), all.findLastIndex(has) + 1);
}
