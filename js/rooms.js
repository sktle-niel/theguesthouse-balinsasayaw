import { createBookingApi } from "./lib/bookingApi.js?v=20261211.22";
import { API_BASE } from "./lib/siteConfig.js?v=20261211.1";
import { PROPERTIES, ROOMS, propertyById, applyServerCatalog } from "./lib/catalog.js?v=20261210.38";
import { addDays, fromISO, isStayLengthValid, MAX_STAY_NIGHTS, nightsBetween, pretty, toISO, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { parseAvailabilityResponse } from "./lib/availability.js?v=20261210.38";
import { readRoomSearch, saveRoomSearch } from "./lib/roomSearch.js?v=20261210.38";
import { initCustomSelects } from "./components/customSelects.js?v=20261211.10";
import { initDateRangePicker } from "./components/dateRangePicker.js?v=20261210.33";
import { renderRoomResults } from "./components/roomResults.js?v=20261211.20";
import { setSkeletonLoading, trackSkeletonImages } from "./lib/skeleton.js?v=20261210.2";
import { createLivePoll } from "./lib/livePoll.js?v=20261211.22";

trackSkeletonImages();
const api = createBookingApi(API_BASE);
const form = document.querySelector("#results-search");
const propertyInput = document.querySelector("#results-property");
const checkinInput = document.querySelector("#results-in");
const checkoutInput = document.querySelector("#results-out");
const adultsInput = document.querySelector("#results-adults");
const childrenInput = document.querySelector("#results-children");
const list = document.querySelector("#results-list");
const skeleton = document.querySelector("#results-loading");
const summary = document.querySelector("#results-summary");
const error = document.querySelector("#results-error");
const submit = form.querySelector(".results-submit");
if (API_BASE) submit.textContent = "Check availability";
const today = fromISO(todayInPalawanISO());
let booked = [];
let state = "loading";
let checkedAt = 0;
let checkedStay = "";
let requestId = 0;

const saved = readRoomSearch();
const initial = saved && fromISO(saved.checkin) >= today ? saved : {
  property: PROPERTIES[0].id, checkin: toISO(today), checkout: toISO(addDays(today, 1)), adults: 2, children: 0
};
propertyInput.value = initial.property;
checkinInput.value = initial.checkin;
checkoutInput.value = initial.checkout;
adultsInput.value = String(initial.adults);
childrenInput.value = String(initial.children);
checkinInput.min = toISO(today);
checkoutInput.min = toISO(addDays(fromISO(checkinInput.value), 1));

function currentSearch() {
  const start = fromISO(checkinInput.value), end = fromISO(checkoutInput.value);
  const adults = adultsInput.valueAsNumber, children = childrenInput.valueAsNumber;
  if (!propertyById(propertyInput.value)) throw new Error("Choose a hotel.");
  if (!start || start < today) throw new Error("Choose a check-in date from today onward.");
  if (!isStayLengthValid(start, end)) {
    throw new Error("Choose a check-out date 1 to " + MAX_STAY_NIGHTS + " nights after check-in.");
  }
  if (!Number.isInteger(adults) || !Number.isInteger(children)) throw new Error("Enter whole numbers for both guest counts. Use 0 for no children.");
  if (adults < 1 || children < 0 || adults + children > 4) throw new Error("Choose 1 to 4 guests, including at least one adult.");
  return { property: propertyInput.value, checkin: checkinInput.value, checkout: checkoutInput.value, adults, children };
}

// Guests compare by price, so list rooms from the lowest nightly rate (the API orders by id).
const byNightlyRate = (first, second) =>
  first.nightlyRate - second.nightlyRate || first.capacity - second.capacity || first.name.localeCompare(second.name);

function render(search) {
  const property = propertyById(search.property);
  document.querySelector("#results-property-name").textContent = property.shortName;
  const nights = nightsBetween(fromISO(search.checkin), fromISO(search.checkout));
  const guests = search.adults + search.children;
  const stay = pretty(fromISO(search.checkin)) + " to " + pretty(fromISO(search.checkout)) +
    " · " + nights + " night" + (nights === 1 ? "" : "s") +
    " · " + guests + " guest" + (guests === 1 ? "" : "s");
  summary.textContent = (state === "loading" ? "Checking · " : state === "error" ? "Unverified · " : "") + stay;
  if (state === "loading") {
    list.replaceChildren();
    setSkeletonLoading(list, skeleton, true);
    return;
  }
  renderRoomResults(list, property, [...ROOMS].sort(byNightlyRate), search, booked, state,
    (roomId) => bookRoom(roomId, search));
  setSkeletonLoading(list, skeleton, false);
}

function bookRoom(roomId, checkedSearch) {
  let search;
  try { search = currentSearch(); } catch (issue) { error.textContent = issue.message; return; }
  if (state !== "ready" || Object.keys(search).some((key) => search[key] !== checkedSearch[key])) {
    error.textContent = "Your search changed. Check rooms again before booking.";
    return;
  }
  if (!saveRoomSearch({ ...search, room: roomId })) {
    error.textContent = "Your room selection could not be carried to booking. Please enable session storage and try again.";
    return;
  }
  window.location.assign("/booking");
}

async function checkRooms(forceRefresh = false) {
  let search;
  try { search = currentSearch(); } catch (issue) {
    requestId++;
    submit.disabled = false;
    error.textContent = issue.message;
    summary.textContent = "Choose valid dates and guests to check rooms.";
    list.replaceChildren();
    setSkeletonLoading(list, skeleton, false);
    return;
  }
  error.textContent = "";
  saveRoomSearch(search);
  if (!API_BASE) {
    state = "error";
    error.textContent = "Online booking is currently unavailable. Contact the property to book.";
    render(search);
    return;
  }
  const stayKey = search.checkin + "/" + search.checkout;
  if (!forceRefresh && state === "ready" && checkedStay === stayKey && Date.now() - checkedAt < 30_000) { render(search); return; }
  const thisRequest = ++requestId;
  state = "loading";
  submit.disabled = true;
  render(search);
  try {
    const [catalog, response] = await Promise.allSettled([api.catalog(), api.availability(search)]);
    if (thisRequest !== requestId) return;
    const catalogReady = catalog.status === "fulfilled" && applyServerCatalog(catalog.value, API_BASE);
    if (catalog.status === "rejected") throw catalog.reason;
    if (!catalogReady) throw new Error("Invalid room catalog.");
    if (response.status === "rejected") throw response.reason;
    const ranges = parseAvailabilityResponse(response.value);
    if (thisRequest !== requestId) return;
    booked = ranges;
    checkedAt = Date.now();
    checkedStay = stayKey;
    state = "ready";
  } catch (issue) {
    if (thisRequest !== requestId) return;
    state = "error";
    error.textContent = issue.status === 429
      ? "Too many checks right now. Please wait a minute and try again."
      : "We cannot verify availability right now. Please try again shortly.";
  } finally {
    if (thisRequest === requestId) { submit.disabled = false; render(search); }
  }
}

const sameRanges = (first, second) => JSON.stringify(first) === JSON.stringify(second);

// Accepted bookings elsewhere appear here without a reload or a loading flash.
async function refreshAvailability() {
  if (state !== "ready") return;
  let search;
  try { search = currentSearch(); } catch { return; }
  if (checkedStay !== search.checkin + "/" + search.checkout) return;
  const thisRequest = requestId;
  const ranges = parseAvailabilityResponse(await api.availability(search));
  if (thisRequest !== requestId || state !== "ready") return;
  checkedAt = Date.now();
  if (sameRanges(ranges, booked)) return;
  booked = ranges;
  render(search);
}

checkinInput.addEventListener("change", () => {
  const start = fromISO(checkinInput.value);
  if (start) {
    checkoutInput.min = toISO(addDays(start, 1));
    if (!fromISO(checkoutInput.value) || fromISO(checkoutInput.value) <= start) checkoutInput.value = checkoutInput.min;
  }
  checkRooms();
});
checkoutInput.addEventListener("change", () => checkRooms());
propertyInput.addEventListener("change", () => checkRooms());
adultsInput.addEventListener("change", () => checkRooms());
childrenInput.addEventListener("change", () => checkRooms());
form.addEventListener("submit", (event) => { event.preventDefault(); checkRooms(true); });
initCustomSelects(["#results-property"]);
initDateRangePicker({
  trigger: form.querySelector(".results-date-trigger"),
  label: document.querySelector("#results-date-label"),
  calendar: document.querySelector("#results-calendar"),
  nativeFields: form.querySelector(".results-date-fields"),
  today,
  checkinInput,
  checkoutInput,
  onSelect: checkRooms
});
checkRooms();
if (API_BASE) createLivePoll(refreshAvailability).start();
