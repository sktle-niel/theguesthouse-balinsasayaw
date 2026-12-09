import { peso, validPromotion } from "./catalog.js?v=20261209.32";

const promoDates = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function formatPromoDates({ start, end }) {
  return promoDates.formatRange(new Date(start), new Date(end));
}

function roomPromotions(room) {
  return [room.promotion, ...(room.generalPromotions ?? [])].filter(validPromotion);
}

function discountedMinor(nightly, percent) {
  return Math.round(nightly * (100 - percent) / 100);
}

export function advertisedRoomPromo(room, today) {
  const [promo] = roomPromotions(room).filter(({ end }) => end >= today)
    .sort((a, b) => b.percent - a.percent || a.start.localeCompare(b.start));
  if (!promo) return null;
  return { ...promo, nightlyRate: promoNightlyRate(room, promo) };
}

export function promoNightlyRate(room, promo) {
  return discountedMinor(Math.round(room.nightlyRate * 100), promo.percent) / 100;
}

export function stayPrice(room, checkin, checkout) {
  const day = 86_400_000;
  const start = Date.parse(checkin), end = Date.parse(checkout);
  const nights = (end - start) / day;
  const nightly = Math.round(room.nightlyRate * 100);
  const windows = roomPromotions(room)
    .map((promo) => ({ start: Date.parse(promo.start), end: Date.parse(promo.end), percent: promo.percent }));
  const rates = new Set();
  let total = 0;
  let discountNights = 0;
  for (let night = start; night < end; night += day) {
    const discount = Math.max(0, ...windows.filter((window) => window.start <= night && night <= window.end).map(({ percent }) => percent));
    const rate = discountedMinor(nightly, discount);
    rates.add(rate);
    total += rate;
    if (discount) discountNights++;
  }
  const discountedNightly = rates.size === 1 ? total / nights / 100 : null;
  return { originalTotal: nightly * nights / 100, total: total / 100, discountedNightly, nights, discountNights };
}

export function renderPrice(container, current, original = null, label = "") {
  container.replaceChildren();
  const hasDiscount = original > current;
  if (hasDiscount) {
    const previous = document.createElement("del");
    previous.className = "room-original-price";
    previous.append(priceLabel("Original price"), peso(original));
    container.append(previous, " ");
  }
  const payable = document.createElement("span");
  payable.className = "room-payable-price";
  if (hasDiscount) payable.append(priceLabel("Discounted price"));

  const price = document.createElement("span");
  price.className = "room-current-price";
  price.textContent = peso(current);
  payable.append(price);
  if (label) {
    const unit = document.createElement("span");
    unit.className = "room-price-unit";
    unit.textContent = label;
    payable.append(unit);
  }
  container.append(payable);
}

function priceLabel(text) {
  const label = document.createElement("span");
  label.className = "visually-hidden";
  label.textContent = text + " ";
  return label;
}
