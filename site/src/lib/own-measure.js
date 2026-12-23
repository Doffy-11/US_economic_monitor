// Make your own, under the Compare table of Inflation: the result at four rates above a checklist
// of the PCE tree. The arithmetic is in alternatives-view.js; tests check it against the pipeline.
import { rate, rateOf, signed } from "./format.js";
import { chevron } from "./icons.js";
import { el } from "./dom.js";
import { showFailed } from "./table-ui.js";

const byId = (id) => document.getElementById(id);
const fmt = (v, k = "yy") => rateOf(k, v);

/** The settings of the address that name a category of the PCE tree. */
export const known = (data, ids) => new Set(ids.filter((id) => data.categories.some((c) => c.id === id)));

/** Wires the section and returns its draw function. `draw` draws the whole page. */
export function ownMeasure({ data, state, alt, load, draw }) {
  const KEYS = Object.keys(alt.RATES);
  const cats = new Map(data.categories.map((c) => [c.id, c]));
  const kids = new Map();
  for (const c of data.categories) if (c.parent && c.parent !== "1") kids.set(c.parent, [...(kids.get(c.parent) ?? []), c.id]);
  let customData = null;
  const SHORTCUTS = ["73", "371", "153", "172", "375"];
  const ownOpen = new Set(["374"]); // main groups, with core's three parts
  const ticked = (id) => state.outs.has(id);
  function covered(id) {
    for (let c = cats.get(id); c && c.parent && c.parent !== "1"; c = cats.get(c.parent)) if (state.outs.has(c.parent)) return true;
    return false;
  }
  function toggle(id, on) {
    if (on) {
      state.outs.add(id);
      // leaving out a group leaves out everything in it: drop its parts from the list
      const drop = (k) => (kids.get(k) ?? []).forEach((c) => { state.outs.delete(c); drop(c); });
      drop(id);
    } else state.outs.delete(id);
    draw();
  }
  function resultRows() {
    const core = alt.rows(data).find((r) => r.id === "core");
    const row = (name, values, cls = "") => el("tr", { class: cls }, el("th", { scope: "row", class: "cat", text: name }), ...KEYS.map((k) => el("td", { class: "num", text: fmt(values[k], k) })));
    // nothing left out: that is PCE as BEA publishes it
    if (!state.outs.size) return [row("Your measure: PCE as published, nothing left out", alt.rows(data).find((r) => r.id === "pce").rate, "yours"), row(core.name, core.rate)];
    if (!customData) {
      load("pce-custom.json").then((d) => { customData = d; drawOwn(); }, () => showFailed(byId("alt-tags"), drawOwn, "your measure's data"));
      return [row("Your measure (loading)", {}, "yours"), row(core.name, core.rate)];
    }
    const mine = alt.custom(customData, state.outs).rate;
    if (KEYS.every((k) => mine[k] === null)) return [row("Your measure: every category is left out, so there is nothing to measure", mine, "yours"), row(core.name, core.rate)];
    // the difference from core PCE, in percentage points, from full precision and rounded once
    const diff = alt.difference(mine, core.rate);
    const diffRow = el("tr", { class: "diff" }, el("th", { scope: "row", class: "cat", text: "Difference from core PCE, pp" }),
      ...KEYS.map((k) => el("td", { class: "num", text: diff[k] === null ? "–" : signed(diff[k], k === "mm" ? 2 : 1) })));
    return [row("Your measure", mine, "yours"), row(core.name, core.rate), diffRow];
  }
  function item(c, level, searching) {
    const hasKids = kids.has(c.id);
    const parts = [];
    if (hasKids && !searching) {
      const isOpen = ownOpen.has(c.id);
      const twisty = el("button", { type: "button", class: "twisty", "aria-expanded": String(isOpen), "aria-label": `${isOpen ? "Close" : "Open"} ${c.name}` }, chevron());
      twisty.addEventListener("click", () => {
        if (ownOpen.has(c.id)) ownOpen.delete(c.id);
        else ownOpen.add(c.id);
        drawOwn();
      });
      parts.push(twisty);
    } else parts.push(el("span", { class: "twisty-space" }));
    // our own row (core services excluding housing) has no BEA line to leave out: choose its parts
    if (c.id === "xh") parts.push(el("span", { class: "own-label", text: c.name }));
    else {
      const box = el("input", { type: "checkbox", id: `out-${c.id}` });
      box.checked = ticked(c.id) || covered(c.id);
      box.disabled = covered(c.id);
      box.addEventListener("change", () => toggle(c.id, box.checked));
      parts.push(box, el("label", { for: `out-${c.id}`, text: `${c.name} (${c.share === null ? "–" : rate(c.share, 1)}%)` }));
    }
    return el("div", { class: "own-item", style: `--level: ${level}` }, ...parts);
  }
  function drawOwn() {
    byId("alt-result-rows").replaceChildren(...resultRows());
    // what is left out, as tags that put a category back, with their count and a reset
    const outs = [...state.outs].map((id) => cats.get(id)).filter(Boolean);
    const tags = byId("alt-tags");
    if (!outs.length) tags.replaceChildren(el("p", { class: "own-count", text: "Nothing left out." }));
    else {
      const reset = el("button", { type: "button", class: "link", text: "Reset" });
      reset.addEventListener("click", () => {
        state.outs.clear();
        draw();
        byId("alt-search").focus();
      });
      tags.replaceChildren(el("p", { class: "own-count", text: `Left out: ${outs.length} ${outs.length === 1 ? "category" : "categories"}. ` }, reset),
        el("ul", { class: "tag-list" }, ...outs.map((c) => {
          const b = el("button", { type: "button", class: "tag", "aria-label": `Put back ${c.name}` }, el("span", { text: c.name }), el("span", { class: "tag-x", "aria-hidden": "true", text: "×" }));
          b.addEventListener("click", () => {
            toggle(c.id, false);
            (byId("alt-tags").querySelector(".tag") ?? byId("alt-search")).focus();
          });
          return el("li", {}, b);
        })));
    }
    byId("alt-shortcuts").replaceChildren(...SHORTCUTS.map((id) => {
      const b = el("button", { type: "button", class: "secondary", "aria-pressed": String(ticked(id)), text: cats.get(id).name });
      b.addEventListener("click", () => toggle(id, !ticked(id)));
      return b;
    }));
    const q = byId("alt-search").value.trim().toLowerCase();
    const list = [];
    if (q) {
      for (const c of data.categories) if (c.name.toLowerCase().includes(q) || (c.bea ?? "").toLowerCase().includes(q)) list.push(item(c, 0, true));
    } else {
      const walk = (c, level) => {
        list.push(item(c, level, false));
        if (ownOpen.has(c.id)) (kids.get(c.id) ?? []).forEach((k) => walk(cats.get(k), level + 1));
      };
      data.categories.filter((c) => c.depth === 1).forEach((c) => walk(c, 0));
    }
    byId("alt-list").replaceChildren(...list.slice(0, 200));
  }
  byId("alt-search").addEventListener("input", drawOwn);
  if (state.outs.size) byId("alt-own").open = true;
  return drawOwn;
}
