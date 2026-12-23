// One series against another: each month a dot, joined in order, the latest month marked.
import * as Plot from "@observablehq/plot";
import * as fig from "./figure.js";
import { month, rate } from "./format.js";

/** `rows`: [{month, x, y}], null where not published: the line stops there. `o`: {width, label, xName, yName}. */
export function drawScatter(rows, o) {
  const full = rows.filter((r) => r.x !== null && r.y !== null);
  const last = full.at(-1);
  const span = (k) => { const v = full.map((r) => r[k]); const [a, b] = [Math.min(...v), Math.max(...v)]; const pad = (b - a || 1) * 0.08; return [a - pad, b + pad]; };
  const tick = (d) => rate(d, 1);
  const right = (r) => r.x > (span("x")[0] + span("x")[1]) / 2;
  const name = (r, dy) => Plot.text([r], { x: "x", y: "y", text: (d) => month(d.month), textAnchor: right(r) ? "end" : "start", dx: right(r) ? -9 : 9, dy, fill: "var(--ink)", fontSize: fig.TEXT, stroke: "var(--surface)", strokeWidth: 4, fontWeight: r === last ? 600 : 400 });
  return Plot.plot({
    width: o.width, height: 420, marginLeft: 40, marginRight: 14, marginTop: 28, marginBottom: 44, style: fig.chartStyle, ariaLabel: o.label,
    x: { domain: span("x"), label: null }, y: { domain: span("y"), label: null },
    marks: [
      Plot.gridY({ ticks: 5, stroke: "var(--grid)", strokeOpacity: 1 }), Plot.gridX({ ticks: 6, stroke: "var(--grid)", strokeOpacity: 1 }),
      Plot.axisX({ ticks: 6, tickSize: 0, tickFormat: tick, fill: "var(--muted)", fontSize: fig.TEXT, label: null }),
      Plot.axisY({ ticks: 5, tickSize: 0, tickFormat: tick, fill: "var(--muted)", fontSize: fig.TEXT, label: null }),
      Plot.text([`${o.yName}, %`], { frameAnchor: "top-left", dx: -36, dy: -22, fill: "var(--muted)", fontSize: fig.TEXT }),
      Plot.text([`${o.xName}, %`], { frameAnchor: "bottom-right", dy: 36, fill: "var(--muted)", fontSize: fig.TEXT }),
      Plot.line(rows, { x: (r) => r.x ?? NaN, y: (r) => r.y ?? NaN, stroke: "var(--s1)", strokeWidth: 1, strokeOpacity: 0.55 }),
      Plot.dot(full, { x: "x", y: "y", r: 3, fill: "var(--s1)", stroke: "var(--surface)", strokeWidth: 0.75 }),
      Plot.dot([last], { x: "x", y: "y", r: 6, fill: "var(--s2)", stroke: "var(--surface)", strokeWidth: 1.5 }),
      full.length > 1 ? name(full[0], 0) : null, name(last, -10),
    ],
  });
}

/** The nearest dot under the pointer, or the next month with the arrow keys, named in the readout. */
export function pointAt(chart, rows, say, readout) {
  const svg = chart.tagName.toLowerCase() === "svg" ? chart : chart.querySelector("svg");
  const full = rows.filter((r) => r.x !== null && r.y !== null);
  const [x, y] = [chart.scale("x"), chart.scale("y")];
  const spots = full.map((r) => [x.apply(r.x), y.apply(r.y)]);
  const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  for (const [k, v] of Object.entries({ r: 7, fill: "none", stroke: "var(--ink)", "stroke-width": 1.5, visibility: "hidden", "pointer-events": "none" })) ring.setAttribute(k, v);
  svg.append(ring);
  let at = full.length - 1;
  const show = (i, on = true) => {
    at = Math.max(0, Math.min(full.length - 1, i));
    ring.setAttribute("cx", spots[at][0]);
    ring.setAttribute("cy", spots[at][1]);
    ring.setAttribute("visibility", on ? "visible" : "hidden");
    readout.textContent = say(full[at]);
  };
  const rest = () => show(full.length - 1, false);
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const k = (svg.viewBox?.baseVal?.width || box.width) / box.width;
    const [px, py] = [(e.clientX - box.left) * k, (e.clientY - box.top) * k];
    show(spots.reduce((best, [a, b], i) => ((a - px) ** 2 + (b - py) ** 2 < (spots[best][0] - px) ** 2 + (spots[best][1] - py) ** 2 ? i : best), 0));
  });
  svg.addEventListener("pointerleave", rest);
  svg.setAttribute("tabindex", "0");
  svg.setAttribute("role", "img");
  svg.addEventListener("focus", () => show(at));
  svg.addEventListener("blur", rest);
  svg.addEventListener("keydown", (e) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: full.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(to);
  });
  rest();
}
