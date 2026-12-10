import { isFree, parseAvailabilityResponse } from "./lib/availability.js?v=20261210.3";
import { createBookingApi } from "./lib/bookingApi.js?v=20261210.1";
import { applyServerCatalog, propertyById, roomById } from "./lib/catalog.js?v=20261209.32";
import { fromISO, nightsBetween, pretty, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { readRoomSearch } from "./lib/roomSearch.js?v=20261209.32";
import { renderPrice, stayPrice } from "./lib/roomPricing.js?v=20261210.3";
import { API_BASE, isLocalPreview } from "./lib/siteConfig.js?v=20261207.22";
import { addReceivingQrs } from "./components/manualPayment.js?v=20261209.3";

const byId = (id) => document.getElementById(id);
const api = createBookingApi(API_BASE);
const search = readRoomSearch();
const bookingMessages = {
  pending: ["Booking request received", "Your stay is pending. Contact the hotel with your reference to arrange payment. Staff will verify it before confirming your stay."],
  confirmed: ["Booking confirmed", "The hotel has confirmed your stay. Contact the hotel if you have questions."],
  cancelled: ["Booking cancelled", "Contact the hotel if you have questions or want to book another stay."]
};
async function loadCheckout() {
  if (!search?.room || search.checkin < todayInPalawanISO()) {
    byId("booking-empty").hidden = false;
    return;
  }
  try {
    if (!applyServerCatalog(await api.catalog(), API_BASE)) throw new Error("Invalid room catalog.");
    const room = roomById(search.room);
    if (room?.property === search.property) {
      initCheckout(search, room, propertyById(search.property));
      return;
    }
    byId("booking-empty").querySelector("p").textContent = "This room is no longer listed. Choose another room to continue.";
  } catch {
    byId("booking-empty").querySelector("p").textContent = "We couldn’t verify the current room and price. Browse rooms to check again.";
  }
  byId("booking-empty").hidden = false;
}
loadCheckout();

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
  const price = stayPrice(selectedRoom, stay.checkin, stay.checkout);
  renderPrice(byId("stay-price"), price.total, price.originalTotal);
}

function validateQuote(result, reference, nights) {
  const quote = result?.quote;
  return typeof result?.status === "string" && Object.hasOwn(bookingMessages, result.status) && result.reference === reference &&
    quote?.currency === "PHP" && quote.nights === nights &&
    Number.isFinite(quote.nightlyRate) && quote.nightlyRate > 0 && Number.isFinite(quote.total) && quote.total > 0 &&
    (quote.originalTotal === undefined || (Number.isFinite(quote.originalTotal) && quote.originalTotal >= quote.total &&
      Number.isInteger(quote.discountNights) && quote.discountNights > 0 && quote.discountNights <= nights));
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
  const submitLabel = isLocalPreview ? "Preview payment options" : "Submit booking request";
  submit.textContent = submitLabel;
  if (isLocalPreview) {
    form.autocomplete = "off";
    for (const field of form.querySelectorAll("[autocomplete]")) field.autocomplete = "off";
    const note = byId("booking-preview-note");
    note.textContent = "Use sample guest details to preview the payment options.";
    note.hidden = false;
  }

  function showStage(stage) {
    const showDetails = stage === "details";
    for (const stageIndicator of document.querySelectorAll("[data-stage]")) {
      if (stageIndicator.dataset.stage === stage) stageIndicator.setAttribute("aria-current", "step");
      else stageIndicator.removeAttribute("aria-current");
    }
    byId("guest-details").hidden = !showDetails;
    byId("booking-payment").hidden = showDetails;
    byId(showDetails ? "details-title" : "payment-title").focus();
  }

  function showBookingResult(result) {
    const saved = Boolean(result);
    const showMethods = !saved || result.status === "pending";
    const title = showMethods ? "Payment options" : "Booking status";
    byId("payment-title").textContent = title;
    document.querySelector('[data-stage="payment"]').textContent = title;
    byId("checkout-methods").hidden = !showMethods;
    byId("booking-request-saved").hidden = !saved;
    byId("payment-preview-note").hidden = saved;
    byId("back-to-guest-details").hidden = saved;
    const contact = byId("payment-contact");
    if (saved) {
      const [status, message] = bookingMessages[result.status];
      byId("booking-result-title").textContent = status;
      byId("booking-result-message").textContent = message;
      byId("payment-reference").textContent = result.reference;
      contact.href = "mailto:" + property.email;
      if (showMethods) addReceivingQrs(byId("booking-payment"), property);
    }
    contact.hidden = !saved;
    showStage("payment");
  }

  byId("back-to-guest-details").addEventListener("click", () => {
    showStage("details");
  });

  async function checkAvailability() {
    isAvailable = false;
    submit.disabled = true;
    retry.hidden = true;
    availability.textContent = "Checking room availability…";
    try {
      const snapshot = await api.availability();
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
    if (!isAvailable || saving || byId("guest-details").hidden) return;
    updateGuestForm();
    if (submit.disabled || !form.reportValidity()) return;
    if (isLocalPreview) {
      showBookingResult();
      return;
    }

    const values = new FormData(form);
    const payload = {
      room: selectedRoom.id, roomRevision: selectedRoom.revision, checkin: stay.checkin, checkout: stay.checkout,
      pricingRevision: selectedRoom.pricingRevision,
      adults: stay.adults, children: stay.children,
      guest_name: values.get("guest_name").trim(), phone: values.get("phone").trim(),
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
        error.textContent = "We couldn't verify your booking request. Please try again or contact the hotel.";
        return;
      }
      byId("stay-price-label").textContent = "Stay total";
      renderPrice(byId("stay-price"), result.quote.total, result.quote.originalTotal);
      byId("change-room").hidden = true;
      lastAttempt = null;
      showBookingResult(result);
      form.reset();
    } catch (issue) {
      if (issue.status === 409) {
        error.textContent = "We couldn't save this request. Go back and check the rooms again.";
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
      submit.textContent = submitLabel;
    }
  });
}
