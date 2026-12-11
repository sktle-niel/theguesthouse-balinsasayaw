import { requestApi } from "../lib/apiRequest.js?v=20261211.2";

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxBytes = 3 * 1024 * 1024;
const scanPattern = /^[a-f0-9]{32}$/;
const transactionPattern = /^(?=[A-Z0-9 -]*\d)[A-Z0-9][A-Z0-9 -]{4,62}[A-Z0-9]$/;
const validReference = (value) => typeof value === "string" && transactionPattern.test(value);
const validAccountName = (name) => name.length > 0 && name.length <= 120 && !/[\u0000-\u001f\u007f-\u009f]/u.test(name);

export function initPaymentReceipt(form, apiBase) {
  const photo = form.querySelector("[data-receipt-image]");
  const pickerTitle = form.querySelector("[data-receipt-picker-title]");
  const fileHint = form.querySelector("[data-receipt-file-hint]");
  const pickerAction = form.querySelector("[data-receipt-file-action]");
  const details = form.querySelector("[data-receipt-details]");
  const reference = form.querySelector("[data-receipt-reference]");
  const accountName = form.querySelector("[data-receipt-account-name]");
  const submit = form.querySelector("button");
  const status = form.querySelector("[role=status]");
  const error = form.querySelector("[role=alert]");
  const defaultFileHint = fileHint.textContent;
  let bookingKey = "";
  let scanId = "";
  let request;
  let onConfirmed;

  function showSelectedFile(file) {
    pickerTitle.textContent = file ? "Receipt image selected" : "Choose receipt image";
    fileHint.textContent = file ? file.name : defaultFileHint;
    pickerAction.textContent = file ? "Change" : "Browse";
  }

  function resetScan() {
    scanId = "";
    reference.value = "";
    details.hidden = true;
  }

  const enteredReference = () => reference.value.trim().toUpperCase().replaceAll(" ", "");

  function updateControls() {
    photo.disabled = Boolean(request);
    accountName.disabled = reference.disabled = Boolean(request) || details.hidden;
    submit.disabled = reference.disabled || !scanId || !validReference(enteredReference()) || !validAccountName(accountName.value.trim());
    form.setAttribute("aria-busy", String(Boolean(request)));
  }

  function submitted(receipt) {
    form.hidden = true;
    bookingKey = "";
    accountName.value = "";
    showSelectedFile();
    resetScan();
    status.textContent = "";
    error.textContent = "";
    const confirm = onConfirmed;
    onConfirmed = undefined;
    confirm(receipt);
  }

  function send(method, body, contentType, signal) {
    return requestApi(apiBase + "/api/bookings/payment-receipt", {
      method, signal, body, cache: "no-store",
      headers: { "Content-Type": contentType, "X-Booking-Key": bookingKey },
    }, { timeoutMs: 55_000, fallback: "The receipt request failed. Try again." });
  }

  function showError(issue) {
    error.textContent = issue.status
      ? issue.message
      : "The receipt request did not complete. Try again.";
  }

  photo.addEventListener("change", async () => {
    const file = photo.files[0];
    if (!file || !bookingKey || request) return;
    photo.value = "";
    error.textContent = status.textContent = "";
    resetScan();
    showSelectedFile();
    updateControls();
    if (!imageTypes.has(file.type) || file.size === 0 || file.size > maxBytes) {
      error.textContent = "Choose a JPEG, PNG, or WebP receipt image up to 3 MB.";
      return;
    }
    const current = new AbortController();
    request = current;
    showSelectedFile(file);
    updateControls();
    status.textContent = "Scanning receipt…";
    try {
      const data = await send("POST", file, file.type, current.signal);
      if (data?.submitted === true && validReference(data.reference)) {
        submitted(data);
        return;
      }
      if (typeof data?.scanId !== "string" || !scanPattern.test(data.scanId)) throw new Error("Invalid scan response.");
      scanId = data.scanId;
      const detected = validReference(data.reference);
      reference.value = detected ? data.reference : "";
      details.hidden = false;
      status.textContent = detected
        ? "Check that the detected number matches your receipt."
        : "Enter the reference or transaction number shown on your receipt.";
    } catch (issue) {
      if (current.signal.aborted) return;
      showSelectedFile();
      status.textContent = "";
      showError(issue);
    } finally {
      if (request === current) {
        request = undefined;
        updateControls();
      }
    }
  });

  details.addEventListener("input", () => {
    error.textContent = "";
    updateControls();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!bookingKey || !scanId || request) return;
    const value = enteredReference();
    if (!validReference(value)) {
      error.textContent = "Enter the reference or transaction number exactly as shown on your receipt.";
      reference.focus();
      return;
    }
    const payer = accountName.value.trim();
    if (!validAccountName(payer)) {
      error.textContent = "Enter the name on the account used to pay.";
      accountName.focus();
      return;
    }
    const current = new AbortController();
    request = current;
    updateControls();
    error.textContent = "";
    status.textContent = "Confirming receipt…";
    try {
      const data = await send("PATCH", JSON.stringify({ scanId, reference: value, accountName: payer }), "application/json", current.signal);
      if (data?.submitted !== true || !validReference(data.reference)) throw new Error("Invalid receipt response.");
      submitted(data);
    } catch (issue) {
      if (current.signal.aborted) return;
      if (issue.status === 409) {
        resetScan();
        showSelectedFile();
      }
      status.textContent = "";
      showError(issue);
    } finally {
      if (request === current) {
        request = undefined;
        updateControls();
      }
    }
  });

  window.addEventListener("pagehide", ({ persisted }) => {
    if (!persisted) return;
    request?.abort();
    request = undefined;
    photo.value = "";
    accountName.value = "";
    showSelectedFile();
    resetScan();
    updateControls();
    error.textContent = status.textContent = "";
  });

  return (key, confirm) => {
    bookingKey = key;
    onConfirmed = confirm;
    form.hidden = false;
  };
}
