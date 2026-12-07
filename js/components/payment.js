import { peso } from "../lib/catalog.js?v=20261207.14";

const POLL_INTERVAL_MS = 4_000;
const RETRY_INTERVAL_MS = 8_000;
const POLL_LIMIT_MS = 15 * 60_000;

function testPaymentUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password &&
        (url.hostname === "paymongo.com" || url.hostname.endsWith(".paymongo.com"))) return url.href;
  } catch { /* Show the provider error if no usable test link was returned. */ }
  return null;
}

export function initBookingPayment(api, { onConfirmed }) {
  const get = (id) => document.getElementById(id);
  const generate = get("create-payment");
  const check = get("check-payment");
  const testLink = get("paymongo-test-link");
  const status = get("payment-status");
  const image = get("payment-image");
  const code = get("payment-code");
  let booking = null;
  let intentId = null;
  let timer;
  let checking = false;
  let paid = false;
  let deadline = 0;
  let testMode = false;

  function clearTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  function schedule(delay) {
    clearTimer();
    if (!intentId || document.hidden) return;
    if (Date.now() >= deadline) {
      check.hidden = false;
      status.textContent = "Automatic checks paused. Check again or contact the hotel with your reference.";
      return;
    }
    timer = setTimeout(checkStatus, delay);
  }

  async function checkStatus() {
    clearTimer();
    if (!intentId || checking || document.hidden) return;
    checking = true;
    check.disabled = true;
    let nextDelay = POLL_INTERVAL_MS;
    try {
      const result = await api.paymentStatus(intentId);
      if (result.status === "succeeded") {
        paid = true;
        code.hidden = true;
        image.removeAttribute("src");
        if (result.bookingConfirmed === true) {
          intentId = null;
          check.hidden = true;
          testLink.hidden = true;
          onConfirmed(booking.reference, { testMode, receiptStatus: result.receiptStatus });
          return;
        }
        status.textContent = "Deposit received. Waiting for the booking to be confirmed.";
      } else if (!paid && result.status === "awaiting_payment_method") {
        intentId = null;
        code.hidden = true;
        image.removeAttribute("src");
        status.textContent = "The QR code expired. Generate a new one to pay your deposit.";
        generate.hidden = false;
        testLink.hidden = true;
        check.hidden = true;
        return;
      } else if (!paid && !testMode) {
        status.textContent = "Waiting for your deposit?";
      }
    } catch (error) {
      status.textContent = paid ? "Deposit received. The booking confirmation check will retry."
        : "We couldn't check the payment yet. Please keep this page open.";
      nextDelay = error.status === 429 ? 60_000 : RETRY_INTERVAL_MS;
    } finally {
      checking = false;
      check.disabled = false;
    }
    schedule(nextDelay);
  }

  generate.addEventListener("click", async () => {
    if (!booking || intentId || generate.disabled) return;
    generate.disabled = true;
    status.textContent = "Generating your QR code?";
    try {
      const payment = await api.createQrPayment(booking.reference, booking.room);
      if (payment.reference !== booking.reference ||
          !/^pi_[A-Za-z0-9]{1,100}$/.test(payment.intentId) ||
          !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(payment.qr) ||
          !Number.isSafeInteger(payment.amount) || payment.amount <= 0 || payment.currency !== "PHP") {
        throw new Error("Incomplete payment response.");
      }
      intentId = payment.intentId;
      paid = false;
      deadline = Date.now() + POLL_LIMIT_MS;
      generate.hidden = true;
      testMode = payment.testMode === true || booking.paymongoTest;
      const amount = peso(payment.amount / 100);
      if (testMode) {
        const url = testPaymentUrl(payment.testUrl);
        if (url) {
          testLink.href = url;
          testLink.hidden = false;
          status.textContent = "PayMongo QR Ph test deposit: " + amount + ". Use the PayMongo test page.";
          schedule(POLL_INTERVAL_MS);
        } else {
          status.textContent = "PayMongo generated a test QR but did not provide a test payment link for this account.";
        }
        return;
      }
      image.src = payment.qr;
      get("deposit-amount").textContent = amount + " deposit";
      code.hidden = false;
      status.textContent = "Waiting for your deposit. Keep this page open for confirmation.";
      schedule(POLL_INTERVAL_MS);
    } catch (error) {
      status.textContent = error.status === 429
        ? "Too many attempts. Wait a minute before generating a QR code."
        : "We couldn't generate the QR code. Please try again or contact the hotel.";
    } finally {
      generate.disabled = false;
    }
  });

  check.addEventListener("click", checkStatus);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimer();
    else if (!checking) schedule(POLL_INTERVAL_MS);
  });
  window.addEventListener("pagehide", clearTimer);
  window.addEventListener("pageshow", () => { if (!checking) schedule(POLL_INTERVAL_MS); });

  return {
    setBooking(reference, room, paymongoTest) {
      booking = { reference, room, paymongoTest };
      get("payment-reference").textContent = reference;
    }
  };
}
