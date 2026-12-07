export const MAX_STAY_NIGHTS = 60;

export function isStayLengthValid(checkin, checkout) {
  if (!checkin || !checkout) return false;
  const nights = nightsBetween(checkin, checkout);
  return nights >= 1 && nights <= MAX_STAY_NIGHTS;
}

export function toISO(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function todayInPalawanISO() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function fromISO(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return null;
  return date;
}

export function addDays(date, count) {
  const next = new Date(date);
  next.setDate(next.getDate() + count);
  return next;
}

export function nightsBetween(checkin, checkout) {
  return Math.round((checkout - checkin) / 86400000);
}

export function pretty(date) {
  return date.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
