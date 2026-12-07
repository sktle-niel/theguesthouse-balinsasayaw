import { fromISO, nightsBetween } from "./dates.js?v=20261207.14";
import { propertyById, roomById } from "./catalog.js?v=20261207.14";

const KEY = "tgb-room-search";

function validSearch(value) {
  if (!value || !propertyById(value.property)) return null;
  const start = fromISO(value.checkin), end = fromISO(value.checkout);
  if (!start || !end || nightsBetween(start, end) < 1 || nightsBetween(start, end) > 60) return null;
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

export function takeSelectedRoom() {
  const search = readRoomSearch();
  if (!search?.room) return null;
  saveRoomSearch({ ...search, room: undefined });
  return search;
}
