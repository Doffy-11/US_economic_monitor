// A page with two views, one at a time: Contributions over time, then every category or industry. The switch
// "Show" is the first control of each view's own settings (Toolbar.astro, `view`); the choice is in the address.
// The table's data and script load the first time it is shown.
import { getData } from "./load.js";
import { source } from "./breakdown-source.js";
import { VIEWS } from "./page-views.js";
import { showFailed, showLoading } from "./table-ui.js";
import * as url from "./url.js";

const root = document.getElementById("two-views");
const page = VIEWS[root.dataset.page];
const ids = Object.keys(page.options);
const count = document.getElementById("breakdown-count");
let started = false;

async function start() {
  if (started) return;
  started = true;
  showLoading(count, "the table");
  try {
    source.data = await getData(root.dataset.file);
    await import("./breakdown.js");
  } catch {
    started = false;
    showFailed(count, start, "the table");
  }
}
function show(id) {
  for (const panel of root.querySelectorAll("[data-panel]")) panel.hidden = panel.dataset.panel !== id;
  url.set(page.name, id, page.fallback);
  if (id !== page.fallback) start();
  window.dispatchEvent(new Event("resize")); // a table measured while it was hidden is measured again
}
for (const button of root.querySelectorAll("button[data-view]"))
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    show(button.dataset.view);
    root
      .querySelector(`[data-panel="${button.dataset.view}"] button[data-view="${button.dataset.view}"]`)
      .focus();
  });
show(url.get(page.name, ids, page.fallback));
