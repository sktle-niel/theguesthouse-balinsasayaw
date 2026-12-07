import { fromISO, isStayLengthValid } from "./dates.js?v=20261207.18";
import { propertyById, roomById } from "./catalog.js?v=20261207.14";

const KEY = "tgb-room-search";

function validSearch(value) {
  if (!value || !propertyById(value.property)) return null;
  const start = fromISO(value.checkin), end = fromISO(value.checkout);
  if (!isStayLengthValid(start, end)) return null;
  const adults = Number(value.adults), children = Number(value.children);
  if (!Number.isInteger(adults) || !Number.isInteger(children) || adults < 1 || children < 0 || adults + children > 4) return null;
  const room = value.room ? roomById(value.room) : null;
  if (value.room && (!room || room.property !== value.property)) return null;
  return { property: value.property, checkin: value.checkin, checkout: value.checkout,
    adults, children, ...(room ? { room: room.id } : {}) };
}

export function readRoomSearch() {
  try { return validSearch(JSON.parse(sessionStorage.getItem(KEY) || "null")); }
  catch (_error) { return null; }
}

export function saveRoomSearch(value) {
  const search = validSearch(value);
  if (!search) return false;
  try { sessionStorage.setItem(KEY, JSON.stringify(search)); return true; }
  catch (_error) { return false; }
}
