// Wires a Toolbar: toggles and dropdowns write into `state`, then `change()` redraws.
// Returns sync(), which shows `state` in the controls and refreshes the phone summary.
export function toolbar(id, state, change) {
  const root = document.getElementById(id);
  for (const button of root.querySelectorAll(".tool[data-setting] button")) {
    button.addEventListener("click", () => {
      state[button.name] = button.value;
      change();
    });
  }
  for (const select of root.querySelectorAll(".tool[data-setting] select")) {
    select.addEventListener("change", () => {
      state[select.name] = select.value;
      change();
    });
  }
  const openers = [...root.querySelectorAll(".change, .change-settings")];
  for (const opener of openers) {
    opener.addEventListener("click", () => {
      const open = !root.classList.contains("open");
      root.classList.toggle("open", open);
      for (const o of openers) {
        o.setAttribute("aria-expanded", String(open));
        o.textContent = open ? "Done" : o.classList.contains("change") ? "Change" : "Change settings";
      }
    });
  }
  const more = root.querySelector(".more-options");
  more?.addEventListener("click", () => {
    const panel = document.getElementById(more.getAttribute("aria-controls"));
    panel.hidden = !panel.hidden;
    more.setAttribute("aria-expanded", String(!panel.hidden));
  });
  return function sync(extra = []) {
    for (const button of root.querySelectorAll(".tool[data-setting] button")) button.setAttribute("aria-pressed", String(state[button.name] === button.value));
    for (const select of root.querySelectorAll(".tool[data-setting] select")) if (state[select.name] !== undefined) select.value = state[select.name];
    // The phone summary: every visible choice, then anything the page adds (the period).
    const shown = [...root.querySelectorAll(".tool")].filter((tool) => !tool.hidden).map((tool) => {
      const pressed = tool.querySelector('button[aria-pressed="true"]');
      if (pressed) return pressed.textContent;
      const select = tool.querySelector("select");
      return select?.selectedOptions[0]?.textContent ?? "";
    }).filter(Boolean);
    root.querySelector(".summary-text").textContent = [...shown, ...extra].join(" · ");
  };
}
