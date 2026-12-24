// Moves the dates of a page to the reader's own day (calendar.js), and again when the page is returned to.
// Loaded on every page that has release dates.
import { WEEKS, easternDay, inView, nextDay, nextList, plusDays } from "./calendar.js";
import { el } from "./dom.js";
import { get, set } from "./url.js";

const calendar = JSON.parse(document.getElementById("calendar-data").textContent);
const page = document.getElementById("calendar");
let shown = null;

function lists(today) {
  for (const cell of document.querySelectorAll("[data-next]"))
    cell.textContent = nextDay(calendar, cell.dataset.next, today);
  for (const box of document.querySelectorAll("[data-releases]")) {
    const rows = nextList(calendar, box.dataset.releases.split(" "), today);
    const parts = [...box.querySelectorAll(".next-list")];
    const first = parts[0].children.length;
    parts.forEach((list, i) =>
      list.replaceChildren(
        ...rows
          .slice(i ? first : 0, i ? undefined : first)
          .map((r) => el("div", {}, el("dt", { text: r.text }), el("dd", { text: r.when }))),
      ),
    );
  }
}

/* ---- The Release calendar ---- */

const GROUPS = page ? [...page.querySelectorAll("[name=group]")].map((b) => b.value) : [];
const state = { group: page ? get("calendar-show", GROUPS, "all") : "all", all: false };
function table(today) {
  const until = state.all ? null : plusDays(today, WEEKS * 7);
  let count = 0;
  for (const body of page.querySelectorAll("tbody")) {
    let some = false;
    for (const row of body.querySelectorAll("tr[data-date]")) {
      const { start, date, groups } = row.dataset;
      row.hidden = !inView({ start, date, groups: groups.split(" ") }, { today, group: state.group, until });
      if (!row.hidden) {
        some = true;
        count += 1;
      }
    }
    body.hidden = !some;
  }
  page.querySelector("table").hidden = !count;
  document.getElementById("calendar-none").hidden = count > 0;
  for (const b of page.querySelectorAll("[name=group]"))
    b.setAttribute("aria-pressed", String(b.value === state.group));
  const all = document.getElementById("calendar-all");
  all.textContent = state.all ? all.dataset.less : all.dataset.more;
  all.setAttribute("aria-expanded", String(state.all));
}

function today() {
  const now = easternDay();
  if (now === shown) return;
  shown = now;
  lists(now);
  if (page) table(now);
}
if (page) {
  page.addEventListener("click", (e) => {
    const group = e.target.closest("[name=group]");
    if (group) {
      state.group = group.value;
      set("calendar-show", state.group, "all");
    } else if (e.target.id === "calendar-all") state.all = !state.all;
    else return;
    table(shown);
  });
}
today();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) today();
});
