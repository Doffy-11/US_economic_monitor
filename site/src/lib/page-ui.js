// Loaded on every page (layouts/Page.astro): every table's scroll box gets the shared behavior
// of lib/table-ui.js. Boxes refit when their table fills in, opens (details) or the window
// changes. By category and Compare inflation measures handle their own big tables.
import "./tips.js";
import { fitBox } from "./table-ui.js";

const boxes = [...document.querySelectorAll(".scroll")].filter(
  (s) => s.querySelector("table") && !s.classList.contains("breakdown-scroll"),
);
const refit = () => boxes.forEach(fitBox);
let timer = null;
const later = () => {
  clearTimeout(timer);
  timer = setTimeout(refit, 100);
};
for (const box of boxes) new MutationObserver(later).observe(box, { childList: true, subtree: true });
for (const d of document.querySelectorAll("details")) d.addEventListener("toggle", later);
window.addEventListener("resize", later);
refit();
