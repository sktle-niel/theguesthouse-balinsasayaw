export function initFloatingPanel(trigger, panel, close, signal) {
  const dialog = trigger.closest("dialog");
  const topLayer = typeof panel.showPopover === "function";
  const viewport = window.visualViewport;
  const edge = 12;
  const gap = 6;

  if (topLayer) {
    panel.popover = "manual";
    panel.classList.add("is-top-layer");
  }

  function place() {
    if (panel.hidden) return;
    if ((dialog && !dialog.open) || !trigger.getClientRects().length) {
      close();
      return;
    }
    const triggerBounds = trigger.getBoundingClientRect();
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
    const bounds = dialog?.getBoundingClientRect();
    const visibleTop = Math.max(viewportTop, bounds?.top ?? viewportTop);
    const visibleBottom = Math.min(viewportBottom, bounds?.bottom ?? viewportBottom);
    if (triggerBounds.bottom <= visibleTop || triggerBounds.top >= visibleBottom) {
      close();
      return;
    }

    const anchor = topLayer ? triggerBounds : panel.parentElement.getBoundingClientRect();
    const top = topLayer ? viewportTop + edge : visibleTop + 4;
    const bottom = topLayer ? viewportBottom - edge : visibleBottom - 4;
    const offset = topLayer ? gap : 4;
    const above = anchor.top - top - offset;
    const below = bottom - anchor.bottom - offset;

    if (topLayer) {
      const leftEdge = (viewport?.offsetLeft ?? 0) + edge;
      const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 2 * edge;
      const preferredWidth = parseFloat(getComputedStyle(panel).getPropertyValue("--floating-preferred-width")) || 0;
      const width = Math.min(Math.max(anchor.width, preferredWidth), rightEdge - leftEdge);
      const left = Math.max(leftEdge, Math.min(anchor.left, rightEdge - width));
      panel.style.setProperty("--floating-panel-width", `${width}px`);
      panel.style.setProperty("--floating-panel-left", `${left}px`);
      if (!panel.matches(":popover-open")) panel.showPopover();
    }

    panel.style.removeProperty("--floating-panel-height");
    const maximum = parseFloat(getComputedStyle(panel).maxHeight);
    const contentHeight = panel.scrollHeight + 2;
    const preferred = Number.isFinite(maximum) ? Math.min(contentHeight, maximum) : contentHeight;
    const opensUp = below < preferred && above > below;
    panel.classList.toggle("opens-up", opensUp);
    panel.style.setProperty("--floating-panel-height", `${Math.max(0, Math.floor(opensUp ? above : below))}px`);

    if (topLayer) {
      const panelTop = opensUp ? anchor.top - gap - panel.offsetHeight : anchor.bottom + gap;
      panel.style.setProperty("--floating-panel-top", `${panelTop}px`);
    }
  }

  function hide() {
    if (topLayer && panel.matches(":popover-open")) panel.hidePopover();
  }

  dialog?.addEventListener("scroll", place, { passive: true, signal });
  if (!dialog) window.addEventListener("scroll", (event) => {
    if (!(event.target instanceof Node) || !panel.contains(event.target)) place();
  }, { capture: true, passive: true, signal });
  dialog?.addEventListener("transitionend", (event) => {
    if (event.target === dialog) place();
  }, { signal });
  window.addEventListener("resize", place, { signal });
  viewport?.addEventListener("resize", place, { signal });
  viewport?.addEventListener("scroll", place, { signal });
  return { place, hide };
}

export function focusInPanel(panel, control) {
  if (!control) return;
  control.focus({ preventScroll: true });
  if (panel.scrollHeight > panel.clientHeight) {
    const { top, bottom } = control.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    panel.scrollTop += Math.min(0, top - bounds.top) + Math.max(0, bottom - bounds.bottom);
  }
}
