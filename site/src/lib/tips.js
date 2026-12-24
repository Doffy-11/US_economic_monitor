// A measure's description in a small box, where it is not on screen: a name with `data-tip` shows it
// after a short pause, when pointed at or reached with the keyboard. Escape closes it. Loaded on every page.
const PAUSE = 400;
const GAP = 6;
let box = null;
let on = null; // the name whose box is open or about to open
let timer = null;

function close() {
  clearTimeout(timer);
  if (box) box.hidden = true;
  on?.removeAttribute("aria-describedby");
  on = null;
}
function open() {
  if (!on?.isConnected) return close();
  if (!box) {
    box = Object.assign(document.createElement("div"), { id: "tip", className: "tip", hidden: true });
    box.setAttribute("role", "tooltip");
    document.body.append(box);
    // the reader can move onto the box, to select its words
    box.addEventListener("pointerenter", () => clearTimeout(timer));
    box.addEventListener("pointerleave", close);
  }
  box.textContent = on.dataset.tip.replace(/\.?$/, ".");
  box.hidden = false;
  on.setAttribute("aria-describedby", "tip");
  // under the name, or above it where there is no room: never over it
  const name = on.getBoundingClientRect();
  const { width, height } = box.getBoundingClientRect();
  const under = name.bottom + GAP;
  box.style.left = `${Math.max(8, Math.min(name.left, document.documentElement.clientWidth - width - 8))}px`;
  box.style.top = `${under + height > window.innerHeight - 8 ? name.top - GAP - height : under}px`;
}
function wait(name) {
  if (name === on) return clearTimeout(box?.hidden === false ? timer : null);
  close();
  on = name;
  timer = setTimeout(open, PAUSE);
}
const nameOf = (e) => e.target.closest?.("[data-tip]");

document.addEventListener("pointerover", (e) => {
  if (e.pointerType === "mouse" && nameOf(e)) wait(nameOf(e));
});
document.addEventListener("pointerout", (e) => {
  const name = nameOf(e);
  if (!name || name !== on || name.contains(e.relatedTarget)) return;
  clearTimeout(timer);
  timer = setTimeout(close, 150); // time to reach the box
});
document.addEventListener("focusin", (e) => {
  if (nameOf(e)?.matches(":focus-visible")) wait(nameOf(e));
});
document.addEventListener("focusout", (e) => {
  if (nameOf(e) === on) close();
});
document.addEventListener("pointerdown", (e) => {
  if (!box?.contains(e.target)) close();
});
document.addEventListener("click", (e) => {
  if (!box?.contains(e.target)) close();
});
// scrolling closes an open box; one about to open waits until it stops
window.addEventListener(
  "scroll",
  () => {
    if (box?.hidden === false) return close();
    if (!on) return;
    clearTimeout(timer);
    timer = setTimeout(open, PAUSE);
  },
  { passive: true, capture: true },
);
// the first Escape closes the box only, not the side panel
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape" || !box || box.hidden) return;
    e.stopPropagation();
    close();
  },
  true,
);
