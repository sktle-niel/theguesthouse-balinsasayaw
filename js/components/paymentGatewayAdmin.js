import { photoPayload, photoTypes } from "../lib/catalogImages.js?v=20261209.39";
import { initCustomSelects } from "./customSelects.js?v=20261211.10";
import { watchSelectedFile } from "./filePicker.js?v=20261211.14";

const endpoint = "/api/admin/payment-gateway";
const maxBytes = 1024 * 1024;
const providerId = /^[a-z][a-z0-9-]{0,31}$/;
const appLogos = {
  gcash: "gcash-logo.png", maya: "payment-maya.svg", maribank: "payment-maribank.png",
  paypal: "paypal-logo.jpg", bdo: "payment-bdo.svg", bpi: "payment-bpi.svg", metrobank: "payment-metrobank.svg",
  eastwest: "banks/eastwest-bank.webp",
};
const bankLogos = new Set(["aub", "bankcom", "chinabank", "cimb", "gotyme", "landbank",
  "netbank", "ownbank", "pnb", "rcbc", "security", "tonik", "unionbank", "uno"]);

function providerLogo(provider) {
  const filename = Object.hasOwn(appLogos, provider) ? appLogos[provider] : bankLogos.has(provider) && "banks/" + provider + ".webp";
  // Root-absolute: the dashboard runs at nested paths such as /admin/payments.
  return filename ? "/assets/img/" + filename : undefined;
}

export function initPaymentGatewayAdmin({ request, apiBase, notify, onExpired }) {
  const form = document.getElementById("payment-gateway-form");
  const { provider, recipient, photo, saveQr, removeQr } = form.elements;
  const refreshPhotoPicker = watchSelectedFile(photo);
  const tabs = [...document.querySelectorAll("[data-payment-property]")];
  const editor = document.getElementById("payment-gateway-editor");
  const [dropdown] = initCustomSelects(["#payment-gateway-provider"], { floating: true, iconForOption: providerLogo });
  const preview = document.getElementById("payment-gateway-preview");
  const previewTitle = document.getElementById("payment-gateway-preview-title");
  const status = document.getElementById("payment-gateway-status");
  const error = document.getElementById("payment-gateway-error");
  const removeDialog = document.getElementById("remove-payment-qr");
  let property = tabs[0].dataset.paymentProperty;
  let methods = [];
  let active = false;
  let load;
  let saving;
  let draftUrl;

  const current = () => methods.find((method) => method.property === property && method.provider === provider.value);
  const targetUrl = () => endpoint + "/" + property + "/" + provider.value;

  function report(issue) {
    if (issue.status === 401) return onExpired();
    error.textContent = issue.message;
  }

  function controls() {
    const unavailable = !active || Boolean(load || saving);
    provider.disabled = unavailable;
    for (const tab of tabs) tab.disabled = unavailable;
    recipient.disabled = photo.disabled = unavailable || !provider.value;
    saveQr.disabled = photo.disabled || !photo.files.length;
    removeQr.disabled = unavailable;
    dropdown?.refresh();
  }

  function clearPreview() {
    if (draftUrl) URL.revokeObjectURL(draftUrl);
    draftUrl = undefined;
    preview.removeAttribute("src");
    preview.hidden = true;
  }

  function renderSelection() {
    const method = current();
    const published = new Set(methods.filter((entry) => entry.property === property && entry.active).map((entry) => entry.provider));
    for (const option of provider.options) {
      if (option.dataset.name) option.textContent = option.dataset.name + (published.has(option.value) ? " (Published)" : "");
    }
    photo.value = "";
    refreshPhotoPicker();
    recipient.value = method?.recipient ?? "";
    clearPreview();
    removeQr.hidden = !method?.active;
    saveQr.textContent = method?.active ? "Replace QR" : "Publish QR";
    if (method?.active) {
      previewTitle.textContent = "Published QR";
      preview.src = apiBase + targetUrl() + "/" + method.revision;
      preview.hidden = false;
    } else {
      previewTitle.textContent = provider.value ? "No QR published for this payment method." : "Select a bank or app to see its QR.";
    }
    controls();
  }

  async function refresh() {
    if (saving) return;
    load?.abort();
    const controller = new AbortController();
    load = controller;
    status.textContent = "Loading payment methods…";
    error.textContent = "";
    controls();
    try {
      const data = await request(endpoint, { signal: controller.signal });
      if (controller.signal.aborted || !active) return;
      if (!Array.isArray(data?.providers) || !Array.isArray(data.methods)) throw new Error("Could not read payment methods.");
      const selected = provider.value;
      provider.replaceChildren(new Option("Select a bank or app", ""));
      for (const option of data.providers) {
        if (typeof option?.id === "string" && providerId.test(option.id) && typeof option.name === "string") {
          const item = new Option(option.name, option.id);
          item.dataset.name = option.name;
          provider.add(item);
        }
      }
      if ([...provider.options].some(({ value }) => value === selected)) provider.value = selected;
      methods = data.methods.filter((method) => method && Number.isSafeInteger(method.revision) &&
        method.revision > 0 && typeof method.active === "boolean");
      renderSelection();
      return true;
    } catch (issue) {
      if (controller.signal.aborted || !active) return;
      report(issue);
      return false;
    } finally {
      if (load === controller) {
        load = undefined;
        status.textContent = "";
        controls();
      }
    }
  }

  async function update(removing) {
    if (!active || load || saving || !provider.value) return;
    const method = current();
    const selectedProperty = property;
    const selectedProvider = provider.value;
    const revision = method?.revision ?? 0;
    const url = targetUrl();
    const controller = new AbortController();
    saving = controller;
    let refreshNeeded = false;
    error.textContent = "";
    status.textContent = removing ? "Removing QR…" : "Checking and saving QR…";
    controls();
    try {
      const body = removing ? { revision, action: "remove" }
        : { revision, recipient: recipient.value, photo: await photoPayload(photo.files[0]) };
      if (controller.signal.aborted) return;
      const saved = await request(url, { method: "PATCH", body, signal: controller.signal });
      if (saved?.property !== selectedProperty || saved?.provider !== selectedProvider || saved?.revision !== revision + 1) {
        throw new Error("Could not verify the update. Refresh before trying again.");
      }
      if (!controller.signal.aborted && active) {
        notify(removing ? "Receiving QR removed." : "Receiving QR published.");
        refreshNeeded = true;
      }
    } catch (issue) {
      if (!controller.signal.aborted && active) report(issue);
    } finally {
      if (saving === controller) {
        saving = undefined;
        status.textContent = "";
        controls();
      }
    }
    if (refreshNeeded) await refresh();
  }

  provider.addEventListener("change", () => {
    error.textContent = "";
    renderSelection();
  });
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      if (property === tab.dataset.paymentProperty) return;
      property = tab.dataset.paymentProperty;
      editor.setAttribute("aria-labelledby", tab.id);
      for (const item of tabs) {
        item.tabIndex = item === tab ? 0 : -1;
        item.setAttribute("aria-selected", String(item === tab));
      }
      provider.value = "";
      error.textContent = "";
      renderSelection();
    });
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs.find((item) => item !== tab);
      next.click();
      next.focus();
    });
  }
  photo.addEventListener("change", () => {
    const file = photo.files[0];
    error.textContent = "";
    if (!file || !photoTypes.includes(file.type) || file.size === 0 || file.size > maxBytes) {
      renderSelection();
      if (file) error.textContent = "Choose a JPEG, PNG, or WebP QR image up to 1 MB.";
      return;
    }
    clearPreview();
    draftUrl = URL.createObjectURL(file);
    previewTitle.textContent = "QR selected for upload";
    preview.src = draftUrl;
    preview.hidden = false;
    controls();
  });
  preview.addEventListener("error", () => {
    if (preview.hasAttribute("src")) {
      preview.hidden = true;
      error.textContent = "The QR preview could not be loaded.";
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!saveQr.disabled && form.reportValidity()) void update(false);
  });
  removeQr.addEventListener("click", () => {
    removeDialog.returnValue = "";
    removeDialog.showModal();
  });
  removeDialog.addEventListener("close", () => {
    if (removeDialog.returnValue === "remove") void update(true);
  });

  return {
    open() { active = true; return refresh(); },
    close() {
      if (!active) return;
      active = false;
      dropdown?.close();
      load?.abort();
      saving?.abort();
      load = saving = undefined;
      if (removeDialog.open) removeDialog.close();
      methods = [];
      renderSelection();
      status.textContent = error.textContent = "";
    },
  };
}
