async function requestJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "The server could not complete this request.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export function createBookingApi(origin) {
  const base = origin.replace(/\/$/, "");
  return {
    enabled: Boolean(base),
    previewMode() { return requestJson(base + "/api/preview-mode"); },
    catalog() { return requestJson(base + "/api/catalog"); },
    availability() { return requestJson(base + "/api/availability"); },
    createBooking(payload) {
      return requestJson(base + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    },
    createQrPayment(reference, room) {
      return requestJson(base + "/api/paymongo/qrph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: reference, room: room })
      });
    },
    paymentStatus(intentId) {
      return requestJson(base + "/api/paymongo/status/" + encodeURIComponent(intentId));
    }
  };
}
