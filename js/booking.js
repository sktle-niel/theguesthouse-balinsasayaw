import { isFree, parseAvailabilityResponse } from "./lib/availability.js?v=20261210.38";
import { createBookingApi } from "./lib/bookingApi.js?v=20261211.22";
import { applyServerCatalog, propertyById, roomById } from "./lib/catalog.js?v=20261210.38";
import { fromISO, nightsBetween, pretty, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { readRoomSearch } from "./lib/roomSearch.js?v=20261210.38";
import { renderPrice, stayPrice } from "./lib/roomPricing.js?v=20261210.38";
import { API_BASE } from "./lib/siteConfig.js?v=20261211.1";
import { CLOCK_PATTERN, formatClock, stayTimesFrom } from "./lib/stayTimes.js?v=20261212.8";
import { initReceivingQrs } from "./components/manualPayment.js?v=20261211.22";
import { initPaymentReceipt } from "./components/paymentReceipt.js?v=20261211.17";
import { setSkeletonLoading, trackSkeletonImage, trackSkeletonImages } from "./lib/skeleton.js?v=20261210.2";
import { createLivePoll } from "./lib/livePoll.js?v=20261211.22";

const byId = (id) => document.getElementById(id);
trackSkeletonImages();
const api = createBookingApi(API_BASE);
const search = readRoomSearch();
const bookingMessages = {
  pending: ["Booking request received", "The hotel received your receipt and will verify your payment before confirming your stay."],
  confirmed: ["Booking confirmed", "The hotel has confirmed your stay. Contact the hotel if you have questions."],
  cancelled: ["Booking cancelled", "Contact the hotel if you have questions or want to book another stay."]
};
async function loadCheckout() {
  const unavailable = byId("booking-empty");
  try {
    if (!API_BASE) {
      unavailable.querySelector("h2").textContent = "Online booking is currently unavailable";
      unavailable.querySelector("p").textContent = "Browse rooms or contact the property to book.";
      unavailable.hidden = false;
      return;
    }
    if (!search?.room || search.checkin < todayInPalawanISO()) {
      unavailable.hidden = false;
      return;
    }
    const catalog = await api.catalog();
    if (!applyServerCatalog(catalog, API_BASE)) throw new Error("Invalid room catalog.");
    const room = roomById(search.room);
    if (room?.property === search.property) {
      initCheckout(search, room, propertyById(search.property), catalog.properties?.[search.property]?.phone,
        stayTimesFrom(catalog, search.property));
      return;
    }
    unavailable.querySelector("p").textContent = "This room is no longer listed. Choose another room to continue.";
  } catch {
    unavailable.querySelector("p").textContent = "We couldn’t verify the current room and price. Browse rooms to check again.";
  } finally {
    setSkeletonLoading(byId("booking-layout"), byId("booking-loading"), false);
  }
  unavailable.hidden = false;
}
loadCheckout();

function newRequestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function renderStay(stay, selectedRoom, property, start, end, nights, stayTimes) {
  const photo = byId("stay-photo");
  photo.alt = selectedRoom.imageAlt || selectedRoom.name;
  photo.src = selectedRoom.image;
  trackSkeletonImage(photo);
  byId("stay-hotel").textContent = property.name;
  byId("stay-room").textContent = selectedRoom.name;
  const guests = stay.adults + stay.children;
  const rows = [
    ["Check-in", pretty(start) + (stayTimes ? `, from ${formatClock(stayTimes.checkin)}` : "")],
    ["Check-out", pretty(end) + (stayTimes ? `, until ${formatClock(stayTimes.checkout)}` : "")],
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

function validateQuote(result, nights) {
  const quote = result?.quote;
  return typeof result?.status === "string" && Object.hasOwn(bookingMessages, result.status) && typeof result.reference === "string" && /^[A-Z]{10}$/.test(result.reference) &&
    quote?.currency === "PHP" && quote.nights === nights &&
    Number.isFinite(quote.nightlyRate) && quote.nightlyRate > 0 && Number.isFinite(quote.total) && quote.total > 0 &&
    (quote.originalTotal === undefined || (Number.isFinite(quote.originalTotal) && quote.originalTotal >= quote.total &&
      Number.isInteger(quote.discountNights) && quote.discountNights > 0 && quote.discountNights <= nights));
}

function initCheckout(stay, selectedRoom, property, phone, stayTimes) {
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
  const availabilitySkeleton = byId("stay-availability-loading");
  const error = byId("guest-error");
  let isAvailable = false;
  let saving = false;
  let lastAttempt = null;

  function updateGuestForm() {
    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const mobile = phone.replace(/[^\d+]/g, "");
    const validMobile = /^[+\d ().-]+$/.test(phone) && /^(?:(?:\+?63|0)9\d{9}|\+\d{8,15})$/.test(mobile);
    nameInput.setCustomValidity(name.length < 2 ? "Enter your full name." : "");
    phoneInput.setCustomValidity(validMobile ? "" : "Enter a valid mobile number.");
    const requiredFields = [nameInput, phoneInput, emailInput];
    submit.disabled = !isAvailable || saving || requiredFields.some((field) => !field.validity.valid);
  }

  renderStay(stay, selectedRoom, property, start, end, nights, stayTimes);
  if (stayTimes) {
    byId("guest-arrival-hint").textContent = `Check-in is from ${formatClock(stayTimes.checkin)}. Your arrival time helps the hotel prepare your room.`;
  }
  const paymentTitle = byId("payment-title");
  const paymentStep = document.querySelector('[data-stage="payment"]');
  const contact = byId("payment-contact");
  const confirmation = byId("receipt-confirmation");
  const guestSummary = {
    name: byId("receipt-guest-name"), email: byId("receipt-guest-email"), phone: byId("receipt-guest-phone"),
  };
  const paidBy = byId("receipt-confirmation-account");
  const showReceipt = initPaymentReceipt(byId("payment-receipt-form"), API_BASE);
  const receivingQrs = initReceivingQrs(byId("booking-payment"), API_BASE, property);
  const mobile = typeof phone === "string" && /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(phone);
  contact.href = mobile ? "tel:" + phone : "mailto:" + property.email;
  const contactLabel = byId("payment-contact-label");
  if (mobile) {
    contactLabel.textContent = "0" + mobile.slice(1).join(" ");
    contact.setAttribute("aria-label", "Call " + contactLabel.textContent);
    contact.querySelector("svg").removeAttribute("hidden");
  } else contactLabel.textContent = "Email " + property.shortName;
  byId("booking-layout").hidden = false;
  const submitLabel = submit.textContent;

  function showBookingResult(result, transactionNumber = "") {
    receivingQrs.close();
    const [status, message] = bookingMessages[result.status];
    paymentTitle.textContent = status;
    paymentStep.textContent = transactionNumber ? "Receipt sent" : "Booking status";
    byId("booking-result-message").textContent = message;
    byId("payment-reference").textContent = result.reference;
    byId("payment-transaction").textContent = transactionNumber;
    byId("payment-transaction-row").hidden = !transactionNumber;
    byId("booking-result").hidden = false;
    byId("checkout-methods").hidden = byId("payment-card-inquiry").hidden = true;
    paymentTitle.focus();
  }

  function showReceiptConfirmation(result, receipt, guest) {
    showBookingResult(result, receipt.reference);
    for (const [field, element] of Object.entries(guestSummary)) element.textContent = guest[field];
    byId("receipt-confirmation-booking").textContent = result.reference;
    byId("receipt-confirmation-transaction").textContent = receipt.reference;
    paidBy.textContent = typeof receipt.accountName === "string" ? receipt.accountName : "";
    byId("receipt-confirmation-account-row").hidden = !paidBy.textContent;
    // The hotel emails one message, the booking confirmation, and only after it accepts the booking.
    byId("receipt-confirmation-email").textContent = receipt.emailStatus === "on_confirmation"
      ? "Your booking is not confirmed yet. Once the hotel verifies your payment, we’ll email your booking confirmation with a printable PDF. Save your booking reference until then."
      : "Your booking is not confirmed yet. Save your booking reference and contact the hotel to confirm your stay.";
    confirmation.showModal();
  }

  function clearGuestSummary() {
    for (const element of Object.values(guestSummary)) element.textContent = "";
    paidBy.textContent = "";
  }

  function showRoomTaken() {
    receivingQrs.close();
    byId("checkout-methods").hidden = byId("payment-card-inquiry").hidden = byId("payment-receipt-form").hidden = true;
    byId("payment-room-taken").hidden = false;
    paymentTitle.textContent = "Room no longer available";
    paymentTitle.focus();
  }

  // While the guest is paying, staff may accept another guest's overlapping stay
  // or act on this request. Stop as soon as the receipt is in or a final state shows.
  function watchCheckout(result, requestKey) {
    const poll = createLivePoll(async () => {
      let state;
      try {
        state = await api.checkoutStatus(requestKey);
      } catch (issue) {
        if (issue.status === 404) poll.stop();
        throw issue;
      }
      if (state?.receiptSubmitted) return poll.stop();
      if (state?.status !== "pending" && Object.hasOwn(bookingMessages, state?.status)) {
        poll.stop();
        byId("payment-receipt-form").hidden = true;
        showBookingResult({ ...result, status: state.status });
      } else if (state?.roomAvailable === false) {
        poll.stop();
        showRoomTaken();
      }
    });
    poll.start();
    return poll;
  }

  confirmation.addEventListener("close", () => {
    clearGuestSummary();
    paymentTitle.focus();
  });

  function openPayment(result, requestKey, guest) {
    contact.hidden = false;
    for (const stageIndicator of document.querySelectorAll("[data-stage]")) {
      if (stageIndicator.dataset.stage === "payment") stageIndicator.setAttribute("aria-current", "step");
      else stageIndicator.removeAttribute("aria-current");
    }
    byId("guest-details").hidden = true;
    byId("booking-payment").hidden = false;
    if (result.status !== "pending") {
      showBookingResult(result);
      return;
    }
    availabilityPoll.stop();
    const checkoutPoll = watchCheckout(result, requestKey);
    void receivingQrs.show(requestKey);
    showReceipt(requestKey, (receipt) => {
      checkoutPoll.stop();
      showReceiptConfirmation(result, receipt, guest);
    });
    paymentTitle.focus();
  }

  // A silent check keeps the last known state on failure; the live poll retries it.
  async function checkAvailability({ silent = false } = {}) {
    if (!silent) {
      isAvailable = false;
      submit.disabled = true;
      retry.hidden = true;
      availability.textContent = "Checking room availability…";
      availability.classList.add("visually-hidden");
      availabilitySkeleton.hidden = false;
    }
    try {
      const booked = parseAvailabilityResponse(await api.availability(stay));
      isAvailable = guests <= selectedRoom.capacity && isFree(booked, selectedRoom.id, start, end);
      availability.textContent = isAvailable
        ? "Available for your selected dates."
        : "This room is no longer available for this stay. Choose another room or dates.";
      retry.hidden = true;
    } catch (issue) {
      if (silent) throw issue;
      availability.textContent = issue.status === 429
        ? "Too many checks. Please wait a minute before trying again."
        : "We couldn't check availability. Please try again.";
      retry.hidden = false;
    } finally {
      if (!silent) {
        availability.classList.remove("visually-hidden");
        availabilitySkeleton.hidden = true;
      }
      updateGuestForm();
    }
  }

  const availabilityPoll = createLivePoll(() => checkAvailability({ silent: true }));
  retry.addEventListener("click", () => checkAvailability());
  checkAvailability().then(() => availabilityPoll.start());

  function handleGuestEdit() {
    error.textContent = "";
    updateGuestForm();
  }
  form.addEventListener("input", handleGuestEdit);
  form.addEventListener("change", handleGuestEdit);
  window.addEventListener("pagehide", ({ persisted }) => {
    if (!persisted) return;
    if (confirmation.open) confirmation.close();
    clearGuestSummary();
    form.reset();
    if (!saving) lastAttempt = null;
  });
  window.addEventListener("pageshow", updateGuestForm);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAvailable || saving || byId("guest-details").hidden) return;
    updateGuestForm();
    if (submit.disabled || !form.reportValidity()) return;
    const values = new FormData(form);
    const payload = {
      room: selectedRoom.id, roomRevision: selectedRoom.revision, checkin: stay.checkin, checkout: stay.checkout,
      pricingRevision: selectedRoom.pricingRevision,
      adults: stay.adults, children: stay.children,
      guest_name: values.get("guest_name").trim(), phone: values.get("phone").trim(),
      email: values.get("email").trim(),
      notes: values.get("notes").trim() || null,
      // Time inputs give "HH:MM"; anything else (an unsupported browser's free text) is left out.
      arrivalTime: CLOCK_PATTERN.test(values.get("arrivalTime") ?? "") ? values.get("arrivalTime") : null
    };
    const fingerprint = JSON.stringify(payload);
    if (lastAttempt?.fingerprint !== fingerprint) lastAttempt = { fingerprint, idempotencyKey: newRequestKey() };
    const { idempotencyKey } = lastAttempt;
    saving = true;
    fields.disabled = true;
    error.textContent = "";
    submit.textContent = "Saving your booking…";
    try {
      const result = await api.createBooking({ ...payload, idempotencyKey });
      if (!validateQuote(result, nights)) {
        error.textContent = "We couldn't verify your booking request. Please try again or contact the hotel.";
        return;
      }
      byId("stay-price-label").textContent = "Stay total";
      renderPrice(byId("stay-price"), result.quote.total, result.quote.originalTotal);
      byId("change-room").hidden = true;
      lastAttempt = null;
      openPayment(result, idempotencyKey, { name: payload.guest_name, email: payload.email, phone: payload.phone });
      form.reset();
    } catch (issue) {
      if (issue.status === 409) {
        error.textContent = "We couldn't save this request. Go back and check the rooms again.";
        isAvailable = false;
      } else {
        error.textContent = issue.status === 429
          ? issue.message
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
