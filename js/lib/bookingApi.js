import { requestApi } from "./apiRequest.js?v=20261210.1";

export function createBookingApi(origin) {
  const base = origin?.replace(/\/$/, "");
  async function request(path, options) {
    if (!base) throw new Error("Online booking is currently unavailable.");
    return requestApi(base + path, options);
  }
  return {
    catalog() { return request("/api/catalog"); },
    availability() { return request("/api/availability"); },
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
