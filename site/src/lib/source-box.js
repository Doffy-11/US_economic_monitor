// The box of Source dates: opens when pointed at, clicked or reached with Enter; stays open while the pointer is in it;
// Escape, a click elsewhere or leaving it closes it. A click keeps it open until then.
const holder = document.getElementById("source-dates");
const button = document.getElementById("source-dates-open");
const box = document.getElementById("source-dates-box");
const GAP = 6;
let [pinned, timer] = [false, null];

/** Above the line, or below it where there is more room; never under the top bar, nor over 60% of the window. */
function place() {
  const bar = document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0;
  const line = holder.getBoundingClientRect(); // the whole line: it can wrap on phones
  const [over, under] = [line.top - Math.max(0, bar) - 2 * GAP, window.innerHeight - line.bottom - 2 * GAP];
  const wanted = Math.min(box.scrollHeight + 2, window.innerHeight * 0.6);
  const below = over < wanted && under > over;
  box.classList.toggle("below", below);
  box.style.maxHeight = `${Math.max(120, Math.min(window.innerHeight * 0.6, below ? under : over))}px`;
}
function show(open, keep = false) {
  clearTimeout(timer);
  pinned = open && keep;
  if (open === !box.hidden) return;
  box.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  if (open) place();
}
const mouse = (e) => e.pointerType === "mouse";
button.addEventListener("pointerenter", (e) => {
  if (mouse(e) && box.hidden) {
    clearTimeout(timer);
    timer = setTimeout(show, 120, true);
  }
});
box.addEventListener("pointerenter", () => clearTimeout(timer));
holder.addEventListener("pointerleave", (e) => {
  clearTimeout(timer);
  if (mouse(e) && !pinned) timer = setTimeout(show, 250, false);
});
button.addEventListener("pointerleave", (e) => {
  if (mouse(e) && !pinned) {
    clearTimeout(timer);
    timer = setTimeout(show, 250, false);
  }
});
// a click on a box already open by hovering keeps it; the next one closes it
button.addEventListener("click", () => show(!pinned, true));
document.addEventListener("click", (e) => {
  if (!holder.contains(e.target)) show(false);
});
holder.addEventListener("focusout", (e) => {
  if (e.relatedTarget && !holder.contains(e.relatedTarget)) show(false);
});
document.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Escape" || box.hidden) return;
    e.stopPropagation(); // the box only, not the side panel
    if (box.contains(document.activeElement)) button.focus();
    show(false);
  },
  true,
);
window.addEventListener("resize", () => {
  if (!box.hidden) place();
});
