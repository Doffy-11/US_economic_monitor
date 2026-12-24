import { SETTING_HELP } from "./labels.js";

// Wires a Toolbar: toggles and dropdowns write into `state`, then `change()` redraws.
// Returns sync(), which shows `state` in the controls and refreshes the phone summary.
// "Reset" appears only once a setting differs from its default: the value each control has in
// the page as built, unless `defaults` gives another (a default computed in the browser).
// A one-line help (labels.js, SETTING_HELP) explains the chosen option of settings that need it.
export function toolbar(id, state, change, defaults = {}) {
  const root = document.getElementById(id);
  const keys = [
    ...new Set(
      [...root.querySelectorAll(".tool[data-setting] button, .tool[data-setting] select")].map((c) => c.name),
    ),
  ];
  const built = {};
  for (const key of keys) {
    const pressed = root.querySelector(`.tool[data-setting] button[name="${key}"][aria-pressed="true"]`);
    const select = root.querySelector(`.tool[data-setting] select[name="${key}"]`);
    built[key] = pressed ? pressed.value : select ? select.value : undefined;
  }
  const initial = { ...built, ...defaults };
  const body = root.querySelector(".toolbar-body");
  const reset = Object.assign(document.createElement("button"), {
    type: "button",
    className: "link reset-settings",
    textContent: "Reset",
  });
  reset.hidden = true;
  reset.addEventListener("click", () => {
    for (const key of keys) if (initial[key] !== undefined) state[key] = initial[key];
    change();
    root.querySelector(".tool[data-setting] button, .tool[data-setting] select")?.focus();
  });
  body.append(reset);
  const help = Object.assign(document.createElement("p"), { className: "setting-help" });
  help.setAttribute("aria-live", "polite");
  root.insertBefore(help, root.querySelector(".toolbar-more") ?? null);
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
  const panel = more && document.getElementById(more.getAttribute("aria-controls"));
  const openMore = (open) => {
    panel.hidden = !open;
    more.setAttribute("aria-expanded", String(open));
    helpText();
  };
  more?.addEventListener("click", () => openMore(panel.hidden));
  const changed = (key) => initial[key] !== undefined && String(state[key]) !== String(initial[key]);
  /** The help of the options in view; those behind a closed "More options" stay with them. */
  function helpText() {
    const lines = [...root.querySelectorAll(".tool[data-setting]")]
      .filter((tool) => !tool.hidden && !(panel?.hidden && panel.contains(tool)))
      .map((tool) => SETTING_HELP[tool.dataset.setting]?.[state[tool.dataset.setting]])
      .filter(Boolean);
    help.textContent = lines.join(" ");
    help.hidden = !lines.length;
  }
  let first = true;
  function sync(extra = []) {
    for (const button of root.querySelectorAll(".tool[data-setting] button"))
      button.setAttribute("aria-pressed", String(state[button.name] === button.value));
    for (const select of root.querySelectorAll(".tool[data-setting] select"))
      if (state[select.name] !== undefined) select.value = state[select.name];
    // The phone summary: every visible choice, then anything the page adds (the period).
    const shown = [...root.querySelectorAll(".tool")]
      .filter((tool) => !tool.hidden && !tool.closest(".dates") && !panel?.contains(tool))
      .map((tool) => {
        const pressed = tool.querySelector('button[aria-pressed="true"]');
        if (pressed) return pressed.textContent;
        const select = tool.querySelector("select");
        return select?.selectedOptions[0]?.textContent ?? "";
      })
      .filter(Boolean);
    root.querySelector(".summary-text").textContent = [...shown, ...extra].join(" · ");
    reset.hidden = !keys.some(changed);
    if (panel) {
      // settings behind "More options" that differ from their defaults: counted, and open at first
      const set = [...panel.querySelectorAll(".tool[data-setting]")].filter(
        (tool) => !tool.hidden && changed(tool.dataset.setting),
      ).length;
      more.textContent = set ? `More options (${set} set)` : "More options";
      if (first && set) openMore(true);
      first = false;
    }
    helpText();
  }
  sync.defaults = initial; // a page whose menus change with a setting updates these
  return sync;
}
