// "Download this view": a CSV of exactly what a figure shows, built in the browser from the data
// behind the chart. Each chart registers a function that returns its current table.

/** One CSV cell: numbers as they are, missing as empty, text quoted when it needs to be. */
const cell = (value) => {
  if (value === null || value === undefined || (typeof value === "number" && !Number.isFinite(value)))
    return "";
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = ({ columns, rows }) =>
  [columns, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";

const views = new Map();

/** `build` returns {name, columns, rows} for what the figure shows right now. */
export function register(id, build) {
  views.set(id, build);
}

function download(table) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toCsv(table)], { type: "text/csv;charset=utf-8" }));
  link.download = `${table.name}.csv`;
  document.body.append(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 0);
}

if (typeof document !== "undefined" && !window.__csvWired) {
  window.__csvWired = true;
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-csv-view]");
    const build = button && views.get(button.dataset.csvView);
    if (build) download(build());
  });
}
