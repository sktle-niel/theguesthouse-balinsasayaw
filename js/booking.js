import { isFree, parseAvailabilityResponse } from "./lib/availability.js?v=20261207.18";
import { createBookingApi } from "./lib/bookingApi.js?v=20261207.22";
import { applyServerCatalog, peso, propertyById, roomById } from "./lib/catalog.js?v=20261207.14";
import { fromISO, nightsBetween, pretty, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { readRoomSearch } from "./lib/roomSearch.js?v=20261207.20";
import { API_BASE, isLocalPreview } from "./lib/siteConfig.js?v=20261207.22";
import { initBookingPayment } from "./components/payment.js?v=20261207.22";

const byId = (id) => document.getElementById(id);
const api = createBookingApi(API_BASE);
const search = readRoomSearch();
const room = roomById(search?.room);

if (!room || search.checkin < todayInPalawanISO()) {
  byId("booking-empty").hidden = false;
} else {
  initCheckout(search, room, propertyById(search.property));
}

function buildReference(checkin) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => alphabet[byte % alphabet.length]).join("");
  return "TGB-" + checkin.replaceAll("-", "").slice(2) + "-" + suffix;
}

function renderStay(stay, selectedRoom, property, start, end, nights) {
  byId("stay-photo").src = selectedRoom.image;
  byId("stay-photo").alt = selectedRoom.imageAlt || selectedRoom.name;
  byId("stay-hotel").textContent = property.name;
  byId("stay-room").textContent = selectedRoom.name;
  const guests = stay.adults + stay.children;
  const rows = [
    ["Check-in", pretty(start)],
    ["Check-out", pretty(end)],
    ["Guests", guests + (guests === 1 ? " guest" : " guests")],
    ["Length of stay", nights + (nights === 1 ? " night" : " nights")]
  ];
  const facts = byId("stay-facts");
  for (const [key, value] of rows) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = key;
    detail.textContent = value;
    row.append(term, detail);
    facts.append(row);
  }
  byId("stay-price").textContent = peso(selectedRoom.nightlyRate * nights);
}

function validateQuote(result, reference, nights) {
  const quote = result?.quote;
  return result?.status === "pending" && result.reference === reference &&
    quote?.currency === "PHP" && quote.nights === nights &&
    Number.isSafeInteger(quote.nightlyRate) && quote.nightlyRate > 0 &&
    Number.isSafeInteger(quote.total) && quote.total === quote.nightlyRate * nights;
}

function initCheckout(stay, selectedRoom, property) {
  const start = fromISO(stay.checkin);
  const end = fromISO(stay.checkout);
  const nights = nightsBetween(start, end);
  const guests = stay.adults + stay.children;
  const form = byId("guest-form");
  const fields = byId("guest-fields");
  const submit = byId("save-guest");
  const { guest_name: nameInput, phone: phoneInput, email: emailInput } = form.elements;
  const retry = byId("retry-availability");
  const availability = byId("stay-availability");
  const error = byId("guest-error");
  let isAvailable = false;
  let saving = false;
  let lastAttempt = null;

  function updateGuestForm() {
    const name = nameInput.value.trim();
    const mobile = phoneInput.value.replace(/[^\d+]/g, "");
    const validMobile = /^(?:(?:\+?63|0)9\d{9}|\+\d{8,15})$/.test(mobile);
    nameInput.setCustomValidity(name.length < 2 ? "Enter your full name." : "");
    phoneInput.setCustomValidity(validMobile ? "" : "Enter a valid mobile number, such as 0917 123 4567.");
    const requiredFields = [nameInput, phoneInput, emailInput];
    submit.disabled = !isAvailable || saving || requiredFields.some((field) => !field.validity.valid);
  }

  renderStay(stay, selectedRoom, property, start, end, nights);
  byId("booking-layout").hidden = false;
  let paymongoTest = false;
  if (isLocalPreview) {
    form.autocomplete = "off";
    for (const field of form.querySelectorAll("[autocomplete]")) field.autocomplete = "off";
  }
  const checkoutReady = isLocalPreview ? api.previewMode()
    .then((mode) => mode.paymongoTest === true)
    .catch(() => false)
    .then((enabled) => {
      paymongoTest = enabled;
      byId("booking-preview-note").hidden = false;
      byId("booking-preview-note").textContent = enabled
        ? "PayMongo QR Ph test mode. Use sample guest details."
        : "Use sample details to preview the PayMongo QR Ph step.";
    }) : Promise.resolve(true);

  function showStage(stage, panelId, headingId) {
    for (const stageIndicator of document.querySelectorAll("[data-stage]")) {
      if (stageIndicator.dataset.stage === stage) stageIndicator.setAttribute("aria-current", "step");
      else stageIndicator.removeAttribute("aria-current");
    }
    for (const id of ["guest-details", "booking-payment", "booking-confirmation"]) byId(id).hidden = id !== panelId;
    byId(headingId).focus();
  }

  const payment = initBookingPayment(api, {
    onConfirmed(reference, { testMode, receiptStatus }) {
      byId("confirmation-reference").textContent = reference;
      if (testMode || paymongoTest) {
        byId("confirmation-title").textContent = "Test booking confirmed";
        byId("confirmation-message").textContent = "PayMongo confirmed the test payment and the test reservation.";
        byId("confirmation-reference-note").hidden = true;
        byId("confirmation-contact").hidden = true;
        byId("preview-return").hidden = false;
      } else {
        byId("confirmation-contact").href = "mailto:" + property.email;
        if (receiptStatus === "sent") byId("confirmation-reference-note").textContent = "Your booking receipt was sent by email. Keep the reference for check-in.";
        if (receiptStatus === "pending") byId("confirmation-reference-note").textContent = "Your booking receipt is queued for email. Keep the reference for check-in.";
      }
      showStage("confirmation", "booking-confirmation", "confirmation-title");
    }
  });

  function showPaymentPreview() {
    byId("payment-title").textContent = "PayMongo QR Ph";
    byId("payment-instructions").textContent = "Connect the PayMongo test backend to generate a QR Ph code for the deposit.";
    byId("payment-reference-row").hidden = true;
    byId("create-payment").hidden = true;
    byId("back-to-guest-details").hidden = false;
    showStage("payment", "booking-payment", "payment-title");
  }

  byId("back-to-guest-details").addEventListener("click", () => {
    showStage("details", "guest-details", "details-title");
  });

  async function checkAvailability() {
    isAvailable = false;
    submit.disabled = true;
    retry.hidden = true;
    availability.textContent = "Checking room availability…";
    try {
      const [snapshot] = await Promise.all([api.availability(), checkoutReady, catalogReady]);
      const booked = parseAvailabilityResponse(snapshot);
      isAvailable = guests <= selectedRoom.capacity && isFree(booked, selectedRoom.id, start, end);
      availability.textContent = isAvailable
        ? "Available for your selected dates."
        : "This room is no longer available for this stay. Choose another room or dates.";
    } catch (issue) {
      availability.textContent = issue.status === 429
        ? "Too many checks. Please wait a minute before trying again."
        : "We couldn't check availability. Please try again.";
      retry.hidden = false;
    } finally {
      updateGuestForm();
    }
  }

  retry.addEventListener("click", checkAvailability);
  // The API also checks availability and recalculates the price on booking creation.
  const catalogReady = api.catalog().then((catalog) => {
    if (applyServerCatalog(catalog)) {
      byId("stay-price").textContent = peso(selectedRoom.nightlyRate * nights);
    }
  }).catch(() => { /* The displayed catalog price remains an estimate. */ });
  checkAvailability();

  function handleGuestEdit() {
    error.textContent = "";
    updateGuestForm();
  }
  form.addEventListener("input", handleGuestEdit);
  form.addEventListener("change", handleGuestEdit);
  window.addEventListener("pageshow", updateGuestForm);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAvailable || saving) return;
    updateGuestForm();
    if (submit.disabled || !form.reportValidity()) return;
    const values = new FormData(form);
    const name = values.get("guest_name").trim();
    const phone = values.get("phone").trim();
    if (isLocalPreview && !paymongoTest) {
      showPaymentPreview();
      return;
    }

    const payload = {
      room: selectedRoom.id, checkin: stay.checkin, checkout: stay.checkout,
      adults: stay.adults, children: stay.children, guest_name: name, phone,
      email: values.get("email").trim(),
      notes: values.get("notes").trim() || null
    };
    const fingerprint = JSON.stringify(payload);
    if (lastAttempt?.fingerprint !== fingerprint) lastAttempt = { fingerprint, reference: buildReference(stay.checkin) };
    const { reference } = lastAttempt;
    saving = true;
    fields.disabled = true;
    error.textContent = "";
    submit.textContent = "Saving your booking…";
    try {
      const result = await api.createBooking({ ...payload, reference });
      if (!validateQuote(result, reference, nights)) {
        error.textContent = "We couldn't verify the saved booking price. Contact the hotel with reference " + reference + " before paying.";
        return;
      }
      byId("stay-price-label").textContent = "Stay total";
      byId("stay-price").textContent = peso(result.quote.total);
      byId("change-room").hidden = true;
      payment.setBooking(reference, selectedRoom.id, paymongoTest);
      showStage("payment", "booking-payment", "payment-title");
      form.reset();
    } catch (issue) {
      if (issue.status === 409) {
        error.textContent = "We couldn't reserve this room for the selected dates. Go back and check the rooms again.";
        isAvailable = false;
      } else {
        error.textContent = issue.status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : "We couldn't save your booking. Please try again.";
      }
    } finally {
      saving = false;
      fields.disabled = false;
      updateGuestForm();
      submit.textContent = "Continue to payment";
    }
  });
}
