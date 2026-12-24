// The Labor market monitor's files, at build time (data/processed/labor/, written by pipeline/export/labor.py).
import { readJson } from "./data.js";

let cache = null;
/** {file: groups and rows, history: {months, rows: {id: {lv, d1, d3, d12}}}, release} */
export const measures = () =>
  (cache ??= {
    file: readJson("labor/compare.json"),
    history: readJson("labor/history.json"),
    release: readJson("labor/release.json"),
  });
