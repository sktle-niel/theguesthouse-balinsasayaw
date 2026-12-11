import { requestApi } from "../lib/apiRequest.js?v=20261211.2";

const endpoint = "/api/bookings/payment-options";

export function initReceivingQrs(panel, apiBase, property) {
  const template = panel.querySelector("#receiving-qr-template");
  const picker = panel.querySelector("[data-bank-qr-picker]");
  const select = picker.querySelector("select");
  const options = Array.from(panel.querySelectorAll("[data-payment-method]"), (element) => ({
    element,
    fallback: element.querySelector("[data-qr-fallback]"),
    status: element.querySelector("[data-qr-status]"),
  }));
  let methods = [];
  let key;
  let load;

  function clear(option) {
    option.request?.abort();
    option.request = undefined;
    option.figure?.remove();
    option.figure = undefined;
    if (option.url) URL.revokeObjectURL(option.url);
    option.url = undefined;
    option.fallback.hidden = false;
    option.status.textContent = "";
  }

  function close() {
    load?.abort();
    load = key = undefined;
    methods = [];
    for (const option of options) clear(option);
    picker.hidden = true;
    select.options.length = 1;
  }

  function request(path, controller, binary = false) {
    return requestApi(apiBase + endpoint + path, {
      cache: "no-store", headers: { "X-Booking-Key": key }, signal: controller.signal,
    }, { binary });
  }

  async function render(option) {
    clear(option);
    if (!key || !option.element.open) return;
    const group = option.element.dataset.paymentMethod;
    const method = methods.find(({ provider }) => provider === (group === "bank" ? select.value : group));
    if (!method) return;
    const controller = new AbortController();
    option.request = controller;
    option.status.textContent = "Loading receiving QR…";
    const placeholder = document.createElement("span");
    placeholder.className = "skeleton-block checkout-qr-skeleton";
    placeholder.setAttribute("aria-hidden", "true");
    option.status.after(placeholder);
    try {
      const blob = await request("/" + method.provider + "/" + method.revision, controller, true);
      if (controller.signal.aborted) return;
      if (blob.type !== "image/png" || !blob.size || blob.size > 1024 * 1024) throw new Error("Unexpected QR response.");
      const figure = document.importNode(template.content.firstElementChild, true);
      const image = figure.querySelector("img");
      image.alt = method.name + " receiving QR for " + property.name;
      figure.querySelector("[data-qr-recipient]").textContent = method.recipient ?? "";
      figure.querySelector("[data-qr-recipient-line]").hidden = !method.recipient;
      option.url = URL.createObjectURL(blob);
      image.src = option.url;
      await image.decode();
      if (controller.signal.aborted) return;
      option.figure = figure;
      option.status.after(figure);
      option.fallback.hidden = true;
    } catch (error) {
      if (controller.signal.aborted) return;
      clear(option);
      option.status.textContent = error.status === 429
        ? "Too many requests. Wait a minute, then reopen this payment option."
        : "This QR is unavailable. Contact the hotel for current payment details.";
    } finally {
      placeholder.remove();
      if (option.request === controller) {
        option.request = undefined;
        option.status.textContent = "";
      }
    }
  }

  for (const option of options) option.element.addEventListener("toggle", () => void render(option));
  const bank = options.find(({ element }) => element.dataset.paymentMethod === "bank");
  select.addEventListener("change", () => void render(bank));

  return {
    async show(requestKey) {
      close();
      key = requestKey;
      const controller = new AbortController();
      load = controller;
      try {
        const data = await request("", controller);
        if (controller.signal.aborted || !Array.isArray(data?.methods)) return;
        methods = data.methods.filter((method) => method &&
          typeof method.provider === "string" && /^[a-z][a-z0-9-]{0,31}$/.test(method.provider) &&
          typeof method.name === "string" && (method.recipient === null || typeof method.recipient === "string") &&
          Number.isSafeInteger(method.revision) && method.revision > 0);
        for (const method of methods) {
          if (method.provider !== "gcash" && method.provider !== "paypal") select.add(new Option(method.name, method.provider));
        }
        picker.hidden = select.options.length === 1;
        for (const option of options) if (option.element.open) void render(option);
      } catch (error) {
        if (!controller.signal.aborted && error.status === 429) {
          for (const option of options) option.status.textContent = "Payment options are busy. Contact the hotel for current payment details.";
        }
      } finally {
        if (load === controller) load = undefined;
      }
    },
    close,
  };
}
