// Check-in and check-out times arrive from the API as 24-hour "HH:MM" strings in Palawan time.
export const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The usual hotel times, which the owner can replace per property in the dashboard. */
export const STANDARD_STAY_TIMES = Object.freeze({ checkin: "14:00", checkout: "12:00" });

/** "14:00" becomes "2:00 PM". Returns "" for anything that is not a valid clock time. */
export function formatClock(clock) {
  if (typeof clock !== "string" || !CLOCK_PATTERN.test(clock)) return "";
  const [hours, minutes] = clock.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

/** The validated times for one property from the catalog response, or null when absent. */
export function stayTimesFrom(catalog, property) {
  const times = catalog?.stayTimes?.[property];
  return CLOCK_PATTERN.test(times?.checkin ?? "") && CLOCK_PATTERN.test(times?.checkout ?? "")
    ? { checkin: times.checkin, checkout: times.checkout } : null;
}
