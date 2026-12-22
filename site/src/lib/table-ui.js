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
    const caption = scroller.querySelector("caption")?.textContent || scroller.closest("figure, section")?.querySelector("h3")?.textContent || "Table";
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
  scroller.classList.toggle("sticky-col", Boolean(cat) && getComputedStyle(cat).position === "sticky" && getComputedStyle(cat).left !== "auto");
  scroller.classList.toggle("more-left", wide && scroller.scrollLeft > 1);
  scroller.classList.toggle("more-right", wide && scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1);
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
  const button = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: "Retry" });
  button.addEventListener("click", retry);
  p.append(`Could not load ${what}. Check the connection, then try again.`, button);
  holder.replaceChildren(p);
}

/** Fill a table body with rows of cells; the first cell is a row header. */
export function fillRows(tbody, rows) {
  tbody.replaceChildren(...rows.map((cells) => {
    const tr = document.createElement("tr");
    cells.forEach((cell, i) => {
      const node = document.createElement(i ? "td" : "th");
      if (!i) node.scope = "row";
      node.textContent = cell;
      tr.append(node);
    });
    return tr;
  }));
}
