// Shared table behavior (docs/DESIGN.md, "Shared components"): column headings stay in view.
// A table that fits its box scrolls with the page, and its headings stick to the top of the
// window. A table wider than its box (narrow screens, By month) scrolls inside a box of limited
// height, both ways, and its headings stick to the top of that box.

/** Mark a table's scroll box "flat" (fits: the page scrolls) or "boxed" (scrolls inside). */
export function fitBox(scroller) {
  if (!scroller) return;
  scroller.classList.remove("flat", "boxed");
  const wide = scroller.scrollWidth > scroller.clientWidth + 1;
  scroller.classList.add(wide ? "boxed" : "flat");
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
