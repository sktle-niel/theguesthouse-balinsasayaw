import { fromISO, todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { isFree } from "../lib/availability.js?v=20261209.32";
import { advertisedRoomPromo, formatPromoDates, renderPrice, stayPrice } from "../lib/roomPricing.js?v=20261209.39";

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function renderRoomPricing(room, search, today) {
  const pricing = element("div", "results-room-pricing");
  const rate = element("p", "stay-room-rate");
  const price = stayPrice(room, search.checkin, search.checkout);
  const promo = price.discountNights ? null : advertisedRoomPromo(room, today);
  if (price.discountNights === price.nights && price.discountedNightly !== null) {
    renderPrice(rate, price.discountedNightly, room.nightlyRate, " / night");
  } else if (price.discountNights) {
    renderPrice(rate, price.total, price.originalTotal, " stay total");
  } else if (promo) {
    pricing.append(element("p", "results-room-rate-label", "Promo nights · " + formatPromoDates(promo)));
    renderPrice(rate, promo.nightlyRate, room.nightlyRate, " / night");
  } else {
    renderPrice(rate, room.nightlyRate, null, " / night");
  }
  pricing.append(rate);
  return pricing;
}

export function renderRoomResults(container, property, rooms, search, booked, state, onBook) {
  const start = fromISO(search.checkin), end = fromISO(search.checkout);
  const today = todayInPalawanISO();
  const guests = search.adults + search.children;
  const cards = rooms.filter((room) => room.property === property.id).map((room) => {
    const card = element("article", "stay-room results-room");
    const photo = element("img");
    photo.src = room.image;
    photo.alt = room.imageAlt || room.name + " at " + property.shortName;
    photo.loading = "lazy";

    const info = element("div", "stay-room-info");
    const title = element("h2", "results-room-title", room.name);
    const description = element("p", "results-room-description", room.description);
    const facts = element("p", "stay-room-facts", "Up to " + room.capacity + " guests" +
      (property.breakfastIncluded === true ? " · Breakfast included" : ""));
    const pricing = renderRoomPricing(room, search, today);
    const status = element("p", "results-room-status");
    const button = element("button", "btn btn-ink", "Book this room");
    button.type = "button";

    if (state === "loading") {
      status.textContent = "Checking availability…";
      button.disabled = true;
    } else if (state === "error") {
      status.textContent = "Availability cannot be verified right now";
      status.classList.add("is-unknown");
      button.disabled = true;
    } else if (guests > room.capacity) {
      status.textContent = "Too small for " + guests + " guests";
      status.classList.add("is-unavailable");
      button.disabled = true;
    } else if (!isFree(booked, room.id, start, end)) {
      status.textContent = "Booked for your dates";
      status.classList.add("is-unavailable");
      button.disabled = true;
    } else {
      status.textContent = "Available for your dates";
      status.classList.add("is-available");
      button.addEventListener("click", () => onBook(room.id));
    }

    info.append(title, description, facts, pricing, status, button);
    card.append(photo, info);
    return card;
  });
  container.replaceChildren(...(cards.length ? cards : [element("p", "results-room-description",
    state === "ready" ? "No rooms are currently listed for this property." : "Checking the room catalog…")]));
}
