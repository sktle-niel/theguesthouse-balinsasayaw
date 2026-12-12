import { propertyById } from "../lib/catalog.js?v=20261210.38";
import { CLOCK_PATTERN, formatClock } from "../lib/stayTimes.js?v=20261212.8";

const byId = (id) => document.getElementById(id);

/**
 * Check-in and check-out times per property. The owner picks Standard (2:00 PM and 12:00 PM)
 * or Custom, which reveals two time fields. The dialog edits the property whose tab is selected
 * on the Room management page.
 */
export function initStayTimesAdmin({ request, notify, onExpired }) {
  const opener = byId("stay-times-open");
  const dialog = byId("stay-times-dialog");
  const form = byId("stay-times-form");
  const fields = byId("stay-times-fields");
  const custom = byId("stay-times-custom");
  const error = byId("stay-times-error");
  const save = byId("stay-times-save");
  const { checkin, checkout } = form.elements;
  let editing = null;
  let busy = false;

  function selectedProperty() {
    return document.querySelector("[data-room-property][aria-selected=\"true\"]")?.dataset.roomProperty ?? "guesthouse";
  }

  function mode() {
    return form.elements.mode.value === "custom" ? "custom" : "standard";
  }

  function showMode() {
    const isCustom = mode() === "custom";
    custom.hidden = !isCustom;
    checkin.required = checkout.required = isCustom;
  }

  function setBusy(pending) {
    busy = pending;
    fields.disabled = save.disabled = pending;
  }

  function report(issue) {
    if (issue.status === 401) { dialog.close(); onExpired(); return; }
    error.textContent = issue.status === 429 ? "Too many updates. Wait a minute and try again." : issue.message;
  }

  async function open() {
    if (busy || dialog.open) return;
    const property = selectedProperty();
    editing = null;
    error.textContent = "";
    byId("stay-times-property").textContent = propertyById(property)?.name ?? "";
    form.reset();
    showMode();
    setBusy(true);
    dialog.showModal();
    try {
      const { stayTimes } = await request("/api/admin/stay-times");
      const setting = Array.isArray(stayTimes) ? stayTimes.find((item) => item.property === property) : null;
      if (!dialog.open) return;
      if (!setting || !CLOCK_PATTERN.test(setting.checkin) || !CLOCK_PATTERN.test(setting.checkout)) {
        throw new Error("Could not load the current times. Close this and try again.");
      }
      editing = { property, revision: setting.revision };
      form.elements.mode.value = setting.mode === "custom" ? "custom" : "standard";
      checkin.value = setting.checkin;
      checkout.value = setting.checkout;
      showMode();
      setBusy(false);
    } catch (issue) {
      if (dialog.open) report(issue);
      fields.disabled = true;
      busy = false;
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || !editing || !form.reportValidity()) return;
    const chosen = mode();
    const body = chosen === "custom"
      ? { mode: chosen, checkin: checkin.value, checkout: checkout.value, revision: editing.revision }
      : { mode: chosen, revision: editing.revision };
    if (chosen === "custom" && !(CLOCK_PATTERN.test(body.checkin) && CLOCK_PATTERN.test(body.checkout))) {
      error.textContent = "Enter both a check-in and a check-out time.";
      return;
    }
    error.textContent = "";
    setBusy(true);
    try {
      const result = await request(`/api/admin/stay-times/${encodeURIComponent(editing.property)}`, { method: "PATCH", body });
      if (result.property !== editing.property) throw new Error("Could not verify the update. Open the times again to check them.");
      dialog.close();
      notify(chosen === "custom"
        ? `Check-in from ${formatClock(body.checkin)}, check-out until ${formatClock(body.checkout)} saved.`
        : "Standard times saved: check-in 2:00 PM, check-out 12:00 PM.");
    } catch (issue) {
      report(issue);
    } finally {
      setBusy(false);
    }
  }

  opener.addEventListener("click", open);
  byId("stay-times-close").addEventListener("click", () => dialog.close());
  fields.addEventListener("change", showMode);
  form.addEventListener("submit", submit);
}
