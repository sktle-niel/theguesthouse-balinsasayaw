const endpoint = "/api/admin/booking-email-senders";
const propertyIds = new Set(["guesthouse", "kerusso"]);
const dateTime = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

/**
 * Booking emails view: one Gmail sender per hotel. The App Password is write-only; the API
 * returns addresses only, and saving needs the administrator's current password.
 */
export function initBookingEmailSenderAdmin({ request, notify, onExpired }) {
  const form = document.getElementById("sender-form");
  const { senderEmail, appPassword, currentPassword, saveSender, removeSender } = form.elements;
  const tabs = [...document.querySelectorAll("[data-sender-property]")];
  const editor = document.getElementById("sender-editor");
  const current = document.getElementById("sender-current");
  const status = document.getElementById("sender-status");
  const error = document.getElementById("sender-error");
  const removeDialog = document.getElementById("remove-booking-sender");
  let property = tabs[0].dataset.senderProperty;
  let senders = [];
  let active = false;
  let load;
  let saving;

  const selected = () => senders.find((sender) => sender.property === property);

  function report(issue) {
    if (issue.status === 401) return onExpired();
    error.textContent = issue.status === 429 ? "Too many attempts. Wait a few minutes and try again." : issue.message;
  }

  function controls() {
    const busy = !active || Boolean(load || saving);
    for (const field of [senderEmail, appPassword, currentPassword]) field.disabled = busy;
    for (const tab of tabs) tab.disabled = busy;
    saveSender.disabled = busy;
    removeSender.disabled = busy;
  }

  function render() {
    const sender = selected();
    current.replaceChildren();
    if (sender?.email) {
      const address = document.createElement("strong");
      address.textContent = sender.email;
      current.append(address, document.createTextNode(
        sender.updatedAt ? " · saved " + dateTime.format(new Date(sender.updatedAt)) : ""));
    } else {
      current.textContent = active && !load ? "Not set. Booking emails for this hotel wait until a sender is saved." : "Loading…";
    }
    removeSender.hidden = !sender?.email;
    senderEmail.value = sender?.email ?? "";
    appPassword.value = currentPassword.value = "";
    // Replacing a sender needs a new App Password; the stored one is never sent back.
    appPassword.required = true;
    controls();
  }

  function accept(data) {
    if (!Array.isArray(data?.senders)) throw new Error("Could not read the booking senders.");
    senders = data.senders.filter((sender) => propertyIds.has(sender?.property) &&
      (sender.email === null || typeof sender.email === "string"));
  }

  async function refresh() {
    if (saving) return;
    load?.abort();
    const controller = new AbortController();
    load = controller;
    status.textContent = "Loading booking senders…";
    error.textContent = "";
    controls();
    try {
      const data = await request(endpoint, { signal: controller.signal });
      if (controller.signal.aborted || !active) return;
      accept(data);
      return true;
    } catch (issue) {
      if (controller.signal.aborted || !active) return;
      report(issue);
      return false;
    } finally {
      if (load === controller) {
        load = undefined;
        status.textContent = "";
        render();
      }
    }
  }

  async function change(removing) {
    if (!active || load || saving) return;
    if (!currentPassword.value) {
      error.textContent = "Enter your current password to " + (removing ? "remove" : "save") + " the sender.";
      currentPassword.focus();
      return;
    }
    const target = property;
    const controller = new AbortController();
    saving = controller;
    error.textContent = "";
    status.textContent = removing ? "Removing sender…" : "Signing in to Gmail and saving…";
    controls();
    try {
      const body = removing ? { currentPassword: currentPassword.value }
        : { email: senderEmail.value, appPassword: appPassword.value, currentPassword: currentPassword.value };
      const data = await request(endpoint + "/" + target, { method: removing ? "DELETE" : "PUT", body, signal: controller.signal });
      if (controller.signal.aborted || !active) return;
      accept(data);
      notify(removing ? "Booking sender removed." : "Booking sender saved.");
    } catch (issue) {
      if (!controller.signal.aborted && active) report(issue);
    } finally {
      if (saving === controller) {
        saving = undefined;
        status.textContent = "";
        // Keep what was typed after an error so the owner can correct it; clear secrets either way.
        const failed = Boolean(error.textContent);
        const typedEmail = senderEmail.value;
        render();
        if (failed && !removing) senderEmail.value = typedEmail;
      }
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (form.reportValidity()) void change(false);
  });
  removeSender.addEventListener("click", () => {
    if (!currentPassword.value) return void change(true);
    removeDialog.returnValue = "";
    removeDialog.showModal();
  });
  removeDialog.addEventListener("close", () => {
    if (removeDialog.returnValue === "remove") void change(true);
  });
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (property === tab.dataset.senderProperty) return;
      property = tab.dataset.senderProperty;
      editor.setAttribute("aria-labelledby", tab.id);
      for (const item of tabs) {
        item.tabIndex = item === tab ? 0 : -1;
        item.setAttribute("aria-selected", String(item === tab));
      }
      error.textContent = "";
      render();
    });
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs.find((item) => item !== tab);
      next.click();
      next.focus();
    });
  }

  return {
    open() { active = true; return refresh(); },
    close() {
      if (!active) return;
      active = false;
      load?.abort();
      saving?.abort();
      load = saving = undefined;
      if (removeDialog.open) removeDialog.close();
      senders = [];
      status.textContent = error.textContent = "";
      render();
    },
  };
}
