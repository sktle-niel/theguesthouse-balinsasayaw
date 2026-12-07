import { addDays, fromISO } from "./dates.js?v=20261207.18";
import { roomById, bookingBlocksRoom, LEGACY_GUESTHOUSE_ROOMS } from "./catalog.js?v=20261207.14";

export function parseAvailabilityResponse(data) {
  if (!data || !Array.isArray(data.booked)) throw new Error("Invalid availability response");
  return data.booked.map((booking) => {
    const from = fromISO(booking.checkin), to = fromISO(booking.checkout);
    if (!from || !to || to <= from || !(roomById(booking.room) || LEGACY_GUESTHOUSE_ROOMS.includes(booking.room))) {
      throw new Error("Invalid availability range");
    }
    return { room: booking.room, from, to };
  });
}

// Check-in is occupied and check-out is free: [checkin, checkout).
export function isFree(bookings, room, checkin, checkout) {
  const listing = roomById(room);
  return !bookings.some((booking) =>
    (listing ? bookingBlocksRoom(booking, listing) : booking.room === room) &&
    checkin < booking.to && booking.from < checkout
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
