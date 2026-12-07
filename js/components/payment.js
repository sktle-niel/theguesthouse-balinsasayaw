export function initPayment({ bookingApi, bookSheet, roomInput, getCurrent, paypalLink, toast }) {
  var $ = function (selector) { return document.querySelector(selector); };
  var $$ = function (selector) { return Array.from(document.querySelectorAll(selector)); };
  /* ---------- Payment step (GCash QR Ph / PayPal), driven by Continue ---------- */
  (function paymentChoice() {
    var opts = $$(".pay-opt");
    if (!opts.length) return;
    var panels = { gcash: $("#pay-gcash"), paypal: $("#pay-paypal") };
    // In-site QR Ph: fetch a QR from our backend, show it here, poll until paid.
    var qrPoll = null;
    var pollGeneration = 0;
    var qrInProgress = false;
    function stopPoll() { pollGeneration++; if (qrPoll) { clearTimeout(qrPoll); qrPoll = null; } }
    function setQrStatus(text, cls) {
      var s = $("#qr-status"); if (!s) return;
      s.textContent = text;
      s.classList.toggle("is-paid", cls === "paid");
      s.classList.toggle("is-expired", cls === "expired");
    }
    function resetQr() {
      stopPoll();
      qrInProgress = false;
      var box = $("#qr-box"); if (box) { box.hidden = true; box.classList.remove("is-loading"); }
      var img = $("#qr-img"); if (img) img.removeAttribute("src");
      var hint = $("#gcash-hint"); if (hint) hint.hidden = false;
      setQrStatus("Waiting for your payment\u2026", "");
    }
    function pollStatus(intentId) {
      stopPoll();
      var generation = pollGeneration;
      function check() {
        if (generation !== pollGeneration) return;
        if (document.hidden) { qrPoll = setTimeout(check, 8000); return; }
        bookingApi.paymentStatus(intentId)
          .then(function (j) {
            if (generation !== pollGeneration) return;
            if (j.status === "succeeded") {
              stopPoll();
              setQrStatus("Payment received. Booking confirmation is processing.", "paid");
              toast("Payment received. Contact us with your reference if you need confirmation.");
            } else if (j.status === "awaiting_payment_method") {
              stopPoll();
              qrInProgress = false;
              setQrStatus("QR expired. Tap Continue for a new code.", "expired");
            } else {
              qrPoll = setTimeout(check, 4000);
            }
          })
          .catch(function () { if (generation === pollGeneration) qrPoll = setTimeout(check, 8000); });
      }
      qrPoll = setTimeout(check, 4000);
    }
    function startQrph() {
      if (!bookingApi.enabled) { toast("Online payment is being set up. Please contact us to pay."); return; }
      if (roomInput.value === "Not sure yet, please advise") {
        toast("Please contact us to choose a room before paying a deposit.");
        return;
      }
      if (qrInProgress) return;
      qrInProgress = true;
      var current = getCurrent();
      var ref = current ? current.ref : "";
      var room = (roomInput && roomInput.value) ? roomInput.value : "";
      stopPoll();
      var box = $("#qr-box"); if (box) { box.hidden = false; box.classList.add("is-loading"); }
      var img = $("#qr-img"); if (img) img.removeAttribute("src");
      var hint = $("#gcash-hint"); if (hint) hint.hidden = true;
      setQrStatus("Generating QR\u2026", "");
      bookingApi.createQrPayment(ref, room).then(function (payment) {
        if (!payment.qr) throw new Error("Could not generate the QR code.");
        if (img) {
          img.onload = function () { if (box) box.classList.remove("is-loading"); };
          img.src = payment.qr;
        } else if (box) { box.classList.remove("is-loading"); }
        var amt = $("#qr-amount");
        if (amt && typeof payment.amount === "number") amt.textContent = "Pay " + (payment.currency || "PHP") + " " + (payment.amount / 100).toFixed(2) + " deposit";
        setQrStatus("Waiting for your payment\u2026", "");
        if (payment.intentId) pollStatus(payment.intentId);
      }).catch(function (err) {
        qrInProgress = false;
        if (box) { box.classList.remove("is-loading"); box.hidden = true; }
        toast(err.message || "Online payment is unavailable right now. Please contact us to pay.");
      });
    }
    if (bookSheet) bookSheet.addEventListener("close", resetQr);
    var payContinue = $("#pay-continue");
    if (payContinue) payContinue.addEventListener("click", function () {
      var sel = $(".pay-opt[aria-pressed='true']");
      var method = sel ? sel.getAttribute("data-pay") : "";
      if (!method) { toast("Choose GCash or PayPal first."); return; }
      if (method === "gcash") startQrph();
      else if (method === "paypal") {
        if (paypalLink) window.open(paypalLink, "_blank", "noopener");
        else toast("PayPal is being set up. Please choose GCash.");
      }
    });
    opts.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-pay");
        resetQr();
        opts.forEach(function (o) { o.setAttribute("aria-pressed", String(o === btn)); });
        Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== key); });
      });
    });
  })();

}
