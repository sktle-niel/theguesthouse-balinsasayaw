import { fromISO } from "../lib/dates.js?v=20261207.18";
import { isFree } from "../lib/availability.js?v=20261207.18";
import { peso } from "../lib/catalog.js?v=20261207.14";

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

export function renderRoomResults(container, property, rooms, search, booked, state, onBook) {
  const start = fromISO(search.checkin), end = fromISO(search.checkout);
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
    const rate = element("p", "stay-room-rate", peso(room.nightlyRate) + " / night");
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

    info.append(title, description, facts, rate, status, button);
    card.append(photo, info);
    return card;
  });
  container.replaceChildren(...cards);
}
