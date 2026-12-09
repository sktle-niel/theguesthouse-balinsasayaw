// Keep the native select as the form value and fallback when JavaScript is unavailable.
export function initCustomSelects(selectors) {
  for (const selector of selectors) {
    const select = document.querySelector(selector);
    const label = select?.labels[0];
    if (!select || !label || select.hidden || !select.options.length) continue;
    enhanceSelect(select, label);
  }
}

function enhanceSelect(select, label) {
  const field = select.parentElement;
  const trigger = document.createElement("button");
  const panel = document.createElement("ul");
  const fieldName = label.textContent.trim();
  trigger.id = select.id + "-trigger";
  trigger.className = "cs-trigger";
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", select.id + "-options");
  panel.id = select.id + "-options";
  panel.className = "cs-panel";
  panel.setAttribute("aria-label", fieldName);
  panel.hidden = true;

  const choices = Array.from(select.options, (option, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "cs-opt";
    button.type = "button";
    button.textContent = option.label;
    button.disabled = option.disabled || option.closest("optgroup")?.disabled === true;
    button.addEventListener("click", () => {
      const changed = select.selectedIndex !== index;
      select.selectedIndex = index;
      if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
      close(true);
    });
    item.append(button);
    panel.append(item);
    return button;
  });

  function syncSelection() {
    const current = select.selectedOptions[0]?.label || "Select";
    trigger.textContent = current;
    trigger.setAttribute("aria-label", fieldName + ": " + current);
    choices.forEach((button, index) => {
      button.setAttribute("aria-pressed", String(index === select.selectedIndex));
    });
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function open(fromEnd = false) {
    const enabled = choices.filter((choice) => !choice.disabled);
    if (!enabled.length) return;
    syncSelection();
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    const current = choices[select.selectedIndex];
    const target = current && !current.disabled ? current : enabled.at(fromEnd ? -1 : 0);
    target.focus({ preventScroll: true });
  }

  trigger.addEventListener("click", () => {
    if (panel.hidden) open();
    else close(true);
  });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    if (panel.hidden) {
      if (event.target === trigger && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        open(event.key === "ArrowUp");
      }
      return;
    }
    const enabled = choices.filter((choice) => !choice.disabled);
    const index = enabled.indexOf(document.activeElement);
    let next = 0;
    if (event.key === "End") next = enabled.length - 1;
    if (event.key === "ArrowDown") next = (index + 1) % enabled.length;
    if (event.key === "ArrowUp") next = (index - 1 + enabled.length) % enabled.length;
    event.preventDefault();
    enabled[next]?.focus({ preventScroll: true });
  });
  field.addEventListener("focusout", (event) => {
    if (!field.contains(event.relatedTarget)) close();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!field.contains(event.target)) close();
  });
  select.addEventListener("change", syncSelection);
  window.addEventListener("pageshow", syncSelection);

  select.after(trigger, panel);
  label.htmlFor = trigger.id;
  select.hidden = true;
  syncSelection();
}
