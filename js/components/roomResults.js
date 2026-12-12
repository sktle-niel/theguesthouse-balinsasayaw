import { fromISO, todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { isFree } from "../lib/availability.js?v=20261210.38";
import { formatPromoDates, renderPrice, stayPrice } from "../lib/roomPricing.js?v=20261210.38";
import { trackSkeletonImage } from "../lib/skeleton.js?v=20261210.2";
import { createElement as element } from "../lib/dom.js?v=20261210.1";

function renderRoomPricing(room, search, promo) {
  const pricing = element("div", "results-room-pricing");
  const rate = element("p", "stay-room-rate");
  const price = stayPrice(room, search.checkin, search.checkout);
  if (price.discountNights && price.discountNights === price.nights && price.discountedNightly !== null) {
    renderPrice(rate, price.discountedNightly, room.nightlyRate, " / night");
  } else if (price.discountNights) {
    renderPrice(rate, price.total, price.originalTotal, " stay total");
  } else {
    renderPrice(rate, room.nightlyRate, null, " / night");
  }
  pricing.append(rate);
  if (promo) {
    pricing.append(element("p", "results-room-promo", `${promo.percent}% off eligible nights · ${formatPromoDates(promo)}`));
  }
  return pricing;
}

/** The highest current or upcoming promo for a room, from its own promo or a general discount. */
function shownPromotion(room, today) {
  return [room.promotion, ...(room.generalPromotions ?? [])]
    .filter((promo) => promo && promo.end >= today)
    .sort((a, b) => b.percent - a.percent || a.start.localeCompare(b.start))[0] ?? null;
}

export function renderRoomResults(container, property, rooms, search, booked, state, onBook) {
  container.dataset.state = state;
  const start = fromISO(search.checkin), end = fromISO(search.checkout);
  const guests = search.adults + search.children;
  const today = todayInPalawanISO();
  const cards = rooms.filter((room) => room.property === property.id).map((room) => {
    const card = element("article", "stay-room results-room");
    const photo = element("img");
    photo.alt = room.imageAlt || room.name + " at " + property.shortName;
    photo.loading = "lazy";
    photo.src = room.image;
    trackSkeletonImage(photo);

    const info = element("div", "stay-room-info");
    const title = element("h3", null, room.name);
    const description = element("p", "results-room-description", room.description);
    const facts = element("p", "stay-room-facts", "Up to " + room.capacity + " guests" +
      (property.breakfastIncluded === true ? " · Breakfast included" : ""));
    const promo = state === "ready" ? shownPromotion(room, today) : null;
    const pricing = renderRoomPricing(room, search, promo);
    const status = element("p", "results-room-status");
    const button = element("button", "btn btn-ink", "Book this room");
    button.type = "button";

    if (state === "error") {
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
  const emptyMessage = {
    ready: "No rooms are currently listed for this property.",
    error: "The room catalog is unavailable. Try checking again."
  };
  container.replaceChildren(...(cards.length ? cards : [element("p", null, emptyMessage[state])]));
}
