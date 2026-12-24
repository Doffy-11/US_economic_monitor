export const el = (name, attributes = {}, text) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Redraw when the container's width changes, and once at the start. */
export function onWidth(container, draw) {
  let seen = 0;
  let frame = 0;
  // redraw on the next frame, not inside the observer's callback: a redraw that changes the
  // container's size there makes browsers report a resize loop
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const now = Math.floor(container.clientWidth);
      if (now && now !== seen) draw((seen = now));
    });
  }).observe(container);
}

/** Make a row of a chart report itself on hover, tap and keyboard focus. */
export function reports(node, readout, text) {
  node.setAttribute("tabindex", "0");
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", text);
  const rest = readout.dataset.rest;
  for (const event of ["pointerenter", "focus"])
    node.addEventListener(event, () => (readout.textContent = text));
  for (const event of ["pointerleave", "blur"])
    node.addEventListener(event, () => (readout.textContent = rest));
}

/** Labels in the right margin, pushed apart where they would touch. */
export function spread(ends) {
  const spots = ends.sort((a, b) => a.at - b.at);
  for (let pass = 0; pass < 30; pass++) {
    for (let i = 1; i < spots.length; i++) {
      const overlap = 15 - (spots[i].at - spots[i - 1].at);
      if (overlap > 0.1) {
        spots[i - 1].at -= overlap / 2;
        spots[i].at += overlap / 2;
      }
    }
  }
  return spots;
}
