import { isLocalPreview } from "./siteConfig.js?v=20261207.22";
import { previewCustomerCatalog } from "./previewRoomCatalog.js?v=20261209.44";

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
    async catalog() {
      const preview = isLocalPreview ? await previewCustomerCatalog().catch(() => null) : null;
      return preview ?? requestJson(base + "/api/catalog");
    },
    availability() { return requestJson(base + "/api/availability"); },
    createBooking(payload) {
      return requestJson(base + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }
  };
}
