import { focusInPanel, initFloatingPanel } from "./floatingPanel.js?v=20261210.5";

// Keep the native select as the form value and fallback when JavaScript is unavailable.
export function initCustomSelects(selectors, { floating = false, iconForOption } = {}) {
  const controls = [];
  for (const selector of selectors) {
    const select = document.querySelector(selector);
    const label = select?.labels[0];
    if (!select || !label || select.hidden || !select.options.length) continue;
    controls.push(enhanceSelect(select, label, floating, iconForOption));
  }
  return controls;
}

function enhanceSelect(select, label, floating, iconForOption) {
  const listeners = new AbortController();
  const { signal } = listeners;
  const field = select.parentElement;
  const trigger = document.createElement("button");
  const panel = document.createElement("ul");
  const fieldName = [...label.childNodes].filter((node) => node !== select)
    .map((node) => node.textContent).join("").trim();
  trigger.id = select.id + "-trigger";
  trigger.className = "cs-trigger";
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", select.id + "-options");
  panel.id = select.id + "-options";
  panel.className = "cs-panel";
  panel.setAttribute("aria-label", fieldName);
  panel.hidden = true;

  let options = [];
  let choices = [];

  function renderLabel(button, option, fallback = "") {
    const text = option?.label || fallback;
    const value = option?.value ?? "";
    if (button.dataset.label === text && button.dataset.optionValue === value) return;
    button.dataset.label = text;
    button.dataset.optionValue = value;
    const path = iconForOption?.(value);
    button.replaceChildren();
    if (path) {
      const icon = document.createElement("img");
      icon.className = "cs-option-icon";
      icon.alt = "";
      icon.src = path;
      button.append(icon);
    }
    button.append(text);
  }

  function syncSelection() {
    const nextOptions = [...select.options];
    if (options.length !== nextOptions.length || nextOptions.some((option, index) => option !== options[index])) {
      options = nextOptions;
      choices = options.map((option, index) => {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.className = "cs-opt";
        button.type = "button";
        button.addEventListener("click", () => {
          const changed = select.selectedIndex !== index;
          select.selectedIndex = index;
          close(true);
          if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
        });
        item.append(button);
        return button;
      });
      panel.replaceChildren(...choices.map((button) => button.parentElement));
    }
    trigger.disabled = select.disabled;
    if (trigger.disabled) close();
    renderLabel(trigger, select.selectedOptions[0], "Select");
    trigger.setAttribute("aria-label", fieldName + ": " + trigger.dataset.label);
    choices.forEach((button, index) => {
      const option = options[index];
      renderLabel(button, option);
      button.disabled = option.disabled || option.closest("optgroup")?.disabled === true;
      button.parentElement.hidden = option.hidden;
      button.setAttribute("aria-pressed", String(index === select.selectedIndex));
    });
  }

  function enabledChoices() {
    return choices.filter((choice) => !choice.disabled && !choice.parentElement.hidden);
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    floatingPanel?.hide();
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function open(fromEnd = false) {
    syncSelection();
    const enabled = enabledChoices();
    if (!enabled.length) return;
    panel.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    if (floatingPanel) {
      floatingPanel.place();
      requestAnimationFrame(floatingPanel.place);
    }
    const current = choices[select.selectedIndex];
    const target = enabled.includes(current) ? current : enabled.at(fromEnd ? -1 : 0);
    focusInPanel(panel, target);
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
    const enabled = enabledChoices();
    const index = enabled.indexOf(document.activeElement);
    let next = 0;
    if (event.key === "End") next = enabled.length - 1;
    if (event.key === "ArrowDown") next = (index + 1) % enabled.length;
    if (event.key === "ArrowUp") next = (index - 1 + enabled.length) % enabled.length;
    event.preventDefault();
    focusInPanel(panel, enabled[next]);
  });
  field.addEventListener("focusout", (event) => {
    if (!field.contains(event.relatedTarget)) close();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!field.contains(event.target)) close();
  }, { signal });
  select.addEventListener("change", syncSelection);
  window.addEventListener("pageshow", syncSelection, { signal });

  select.after(trigger, panel);
  const floatingPanel = floating ? initFloatingPanel(trigger, panel, close, signal) : null;
  label.htmlFor = trigger.id;
  select.hidden = true;
  syncSelection();
  return {
    close,
    refresh: syncSelection,
    destroy() {
      close();
      listeners.abort();
    },
  };
}
