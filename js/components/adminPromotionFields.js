import { validPromotion } from "../lib/catalog.js?v=20261210.38";
import { addDays, fromISO, nightsBetween, todayInPalawanISO, toISO } from "../lib/dates.js?v=20261207.18";

const maxPromoNights = 21;

export function initPromotionFields(fields, pickers, error, { minimumNights = 1, currentEnd = false } = {}) {
  const { promo_start: startInput, promo_end: endInput } = fields;

  function read() {
    const start = startInput.value;
    const end = endInput.value;
    const firstNight = fromISO(start);
    const lastNight = fromISO(end);
    if (!firstNight) {
      error.textContent = "Select a start date.";
      pickers.focusDate("promo_start");
      return null;
    }
    const nights = lastNight ? nightsBetween(firstNight, lastNight) + 1 : 0;
    if (nights < minimumNights || nights > maxPromoNights) {
      error.textContent = nights < minimumNights
        ? (minimumNights > 1 ? "Select an end date after the start date." : "Select an end date on or after the start date.")
        : `Select an end date within ${maxPromoNights} stay nights, including the start date.`;
      pickers.focusDate("promo_end");
      return null;
    }
    if (currentEnd && end < todayInPalawanISO()) {
      error.textContent = "Choose an end date on or after today.";
      pickers.focusDate("promo_end");
      return null;
    }
    const promotion = { percent: Number(fields.discount.value), start, end };
    if (validPromotion(promotion)) return promotion;
    error.textContent = "Enter a discount from 1% to 99%.";
    return null;
  }

  function updateEndBounds() {
    const start = fromISO(startInput.value);
    const earliest = start ? toISO(addDays(start, minimumNights - 1)) : "";
    const today = currentEnd ? todayInPalawanISO() : "";
    endInput.dataset.dateMin = earliest > today ? earliest : today;
    endInput.dataset.dateMax = start ? toISO(addDays(start, maxPromoNights - 1)) : "";
  }

  function fill(promotion) {
    fields.discount.value = promotion?.percent ?? "";
    startInput.value = promotion?.start ?? "";
    endInput.value = promotion?.end ?? "";
    updateEndBounds();
  }

  startInput.addEventListener("change", () => {
    updateEndBounds();
    const { dateMin, dateMax } = endInput.dataset;
    if (dateMin && (endInput.value < dateMin || endInput.value > dateMax)) endInput.value = "";
    error.textContent = "";
    pickers.refresh();
  });
  endInput.addEventListener("change", () => { error.textContent = ""; });

  return { read, fill };
}
