import { addDays } from "./dates.js?v=20261207.6";

// Check-in is occupied and check-out is free: [checkin, checkout).
export function isFree(bookings, room, checkin, checkout) {
  return !bookings.some((booking) =>
    booking.room === room && checkin < booking.to && booking.from < checkout
  );
}

export function isNightBooked(bookings, room, day) {
  return !isFree(bookings, room, day, addDays(day, 1));
}

export function nextFree(bookings, room, checkin, nights) {
  for (let offset = 1; offset <= 120; offset++) {
    const start = addDays(checkin, offset);
    if (isFree(bookings, room, start, addDays(start, nights))) return start;
  }
  return null;
}
