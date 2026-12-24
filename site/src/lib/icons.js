// The one disclosure arrow: a 14 px chevron drawn in SVG (text arrows render small). It points
// right when closed and down when open (CSS turns it, from the button's aria-expanded).
const SVG = "http://www.w3.org/2000/svg";
export function chevron(size = 14) {
  const svg = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({
    class: "arrow",
    viewBox: "0 0 14 14",
    width: String(size),
    height: String(size),
    "aria-hidden": "true",
    focusable: "false",
  }))
    svg.setAttribute(k, v);
  const path = document.createElementNS(SVG, "path");
  for (const [k, v] of Object.entries({
    d: "M5 3l4 4-4 4",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.8",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }))
    path.setAttribute(k, v);
  svg.append(path);
  return svg;
}

/** A small line chart, on every row whose name opens a chart. */
export function chartIcon(size = 14) {
  const svg = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({
    class: "chart-icon",
    viewBox: "0 0 14 14",
    width: String(size),
    height: String(size),
    "aria-hidden": "true",
    focusable: "false",
  }))
    svg.setAttribute(k, v);
  const path = document.createElementNS(SVG, "path");
  for (const [k, v] of Object.entries({
    d: "M1.5 1.5v11h11M4 9l2.5-3 2 1.8L12 3.5",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.4",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }))
    path.setAttribute(k, v);
  svg.append(path);
  return svg;
}

/** A name with its chart icon: the icon stays on the line of the name's last word. */
export function nameWithIcon(name) {
  const span = (className, ...kids) => {
    const node = Object.assign(document.createElement("span"), { className });
    node.append(...kids);
    return node;
  };
  const cut = name.lastIndexOf(" ") + 1;
  return span(
    "",
    ...(cut ? [span("pick-name", name.slice(0, cut))] : []),
    span("keep", span("pick-name", name.slice(cut)), chartIcon()),
  );
}
