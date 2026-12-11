import { requestApi } from "./apiRequest.js?v=20261211.2";

export function createBookingApi(origin) {
  const base = origin?.replace(/\/$/, "");
  async function request(path, options) {
    if (!base) throw new Error("Online booking is currently unavailable.");
    return requestApi(base + path, options);
  }
  return {
    catalog() { return request("/api/catalog"); },
    availability({ checkin, checkout }) {
      const dates = new URLSearchParams({ checkin, checkout });
      return request("/api/availability?" + dates);
    },
    createBooking(payload) {
      return request("/api/bookings", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    }
  };
}
