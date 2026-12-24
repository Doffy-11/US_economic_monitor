/** The two views of the PCE, CPI and Jobs pages: the name of the setting, and the choices. */
const [contributions, label, fallback] = ["Contributions over time", "Show", "contributions"];
export const VIEWS = {
  pce: { name: "pce-show", label, options: { contributions, categories: "By category" }, fallback },
  cpi: { name: "cpi-show", label, options: { contributions, categories: "By category" }, fallback },
  jobs: { name: "jobs-show", label, options: { contributions, industries: "By industry" }, fallback },
};
