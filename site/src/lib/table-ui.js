// Shared table behavior (docs/DESIGN.md, "Shared components"): column headings stay in view.
// A table that fits its box scrolls with the page, and its headings stick to the top of the
// window. A table wider than its box (narrow screens, By month) scrolls inside a box of limited
// height, both ways, and its headings stick to the top of that box.

/** Mark a table's scroll box "flat" (fits: the page scrolls) or "boxed" (scrolls inside). A boxed
 * table is a labeled region in the tab order, so keyboard users can enter it, scroll it with the
 * arrow keys and leave it with Tab; at its top or bottom the page goes on scrolling. A thin line
 * on a side shows that more columns are hidden there. */
export function fitBox(scroller) {
  if (!scroller) return;
  scroller.classList.remove("flat", "boxed");
  const wide = scroller.scrollWidth > scroller.clientWidth + 1;
  scroller.classList.add(wide ? "boxed" : "flat");
  if (wide) {
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    const caption =
      scroller.querySelector("caption")?.textContent ||
      scroller.closest("figure, section")?.querySelector("h1, h2")?.textContent ||
      "Table";
    scroller.setAttribute("aria-label", `${caption.trim()}: scrolls sideways`);
  } else {
    scroller.removeAttribute("tabindex");
    scroller.removeAttribute("role");
    scroller.removeAttribute("aria-label");
  }
  edges(scroller);
  if (!scroller.dataset.edges) {
    scroller.dataset.edges = "1";
    scroller.addEventListener("scroll", () => edges(scroller), { passive: true });
  }
}

/** The cue: "more-left" and "more-right" while columns are hidden on that side. */
function edges(scroller) {
  const wide = scroller.classList.contains("boxed");
  const cat = scroller.querySelector("thead th.cat");
  scroller.classList.toggle(
    "sticky-col",
    Boolean(cat) && getComputedStyle(cat).position === "sticky" && getComputedStyle(cat).left !== "auto",
  );
  scroller.classList.toggle("more-left", wide && scroller.scrollLeft > 1);
  scroller.classList.toggle(
    "more-right",
    wide && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1,
  );
}

/** Keep a box's state right as the window changes size. */
export function watchBox(scroller, after = () => {}) {
  let timer = null;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fitBox(scroller);
      after();
    }, 150);
  });
  fitBox(scroller);
}

/** By month: the box shows whole columns only. Month columns have a fixed whole-pixel width; the
 * name column takes what is left once as many months as fit are counted, so the box always ends
 * on a column edge, scrolls a column at a time, and opens at the newest month. */
// the name column narrows (names wrap) before months are dropped: 12 months fit at 1280 px
const NAME_MIN = 110;
const NAME_MIN_NESTED = 176; // By category: names are indented by level
export function fitMonths(table, months) {
  const scroller = table.closest(".breakdown-scroll");
  scroller.style.scrollPaddingLeft = "";
  table.style.removeProperty("--name");
  table.style.setProperty("--box", `${scroller.clientWidth}px`);
  if (!months) {
    scroller.scrollLeft = 0;
    return;
  }
  const cols = table.tHead.querySelectorAll("th.month").length;
  const step = table.tHead.querySelector("th.month")?.offsetWidth ?? 0;
  if (step) {
    // phones hide the older months: the table then fits as it is
    const room = scroller.clientWidth;
    const fit = Math.max(
      1,
      Math.min(
        cols,
        Math.floor((room - (table.id === "breakdown-table" ? NAME_MIN_NESTED : NAME_MIN)) / step),
      ),
    );
    const name = room - fit * step;
    table.style.setProperty("--name", `${name}px`);
    scroller.style.scrollPaddingLeft = `${name}px`;
  }
  scroller.scrollLeft = scroller.scrollWidth;
}

/* ---- The side panel: beside the table; below it in By month, which needs the whole width; over
   the page on smaller screens ---- */

export const wide = () => window.matchMedia("(min-width: 88rem)").matches;
const phone = () => !window.matchMedia("(min-width: 40.01rem)").matches;
export function placePanel(panel, months, scroll = true) {
  const below = months && !phone();
  panel.classList.toggle("under", below);
  panel.classList.toggle("overlay", !below && !wide());
  if (scroll && below && !panel.hidden) panel.scrollIntoView({ block: "nearest" });
}
/** After the window changes width (a phone or tablet turned, a window narrowed): an open panel goes
 * where that width puts it, and its chart is drawn again to fit. */
export function refitPanel(panel, months, redraw) {
  if (panel.hidden) return;
  if (panel.classList.contains("under") || panel.classList.contains("overlay"))
    placePanel(panel, months, false);
  redraw();
}
/** Call on each change of a setting: By month closes the panel, and leaving it brings it back. */
export function panelByView(panel, state, startRow) {
  let [last, kept] = [state.view, undefined];
  return () => {
    if (state.view === last) return;
    last = state.view;
    if (last !== "rates") [kept, state.row] = [state.row, null];
    else state.row = state.row ?? (kept === undefined ? startRow() : kept);
    panel.hidden = state.row === null;
    placePanel(panel, last !== "rates");
  };
}

/* ---- Loading, no data, and failed-to-load states, the same words everywhere ---- */

/** Show "Loading…" in `holder`. */
export function showLoading(holder, what = "the data") {
  const p = document.createElement(holder.tagName === "P" ? "span" : "p");
  p.className = "state-loading";
  p.setAttribute("role", "status");
  p.textContent = `Loading ${what}…`;
  holder.replaceChildren(p);
}

/** Show "Could not load …" with a Retry button that calls `retry`. */
export function showFailed(holder, retry, what = "the data") {
  const p = document.createElement(holder.tagName === "P" ? "span" : "p");
  p.className = "state-failed";
  p.setAttribute("role", "alert");
  const button = Object.assign(document.createElement("button"), {
    type: "button",
    className: "link",
    textContent: "Retry",
  });
  button.addEventListener("click", retry);
  p.append(`Could not load ${what}. Check the connection, then try again.`, button);
  holder.replaceChildren(p);
}

/** Fill a table body with rows of cells; the first cell is a row header. */
export function fillRows(tbody, rows) {
  tbody.replaceChildren(
    ...rows.map((cells) => {
      const tr = document.createElement("tr");
      cells.forEach((cell, i) => {
        const node = document.createElement(i ? "td" : "th");
        if (!i) node.scope = "row";
        node.textContent = cell;
        tr.append(node);
      });
      return tr;
    }),
  );
}
