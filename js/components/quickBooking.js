import { initDateRangePicker } from "./dateRangePicker.js?v=20261207.18";

const MAX_GUESTS = 4;

export function initQuickBooking({ today, checkinInput, checkoutInput, adultsInput, childrenInput }) {
  const guestPanel = document.querySelector("#qb-guest-panel");
  const guestTrigger = document.querySelector("#qb-guests");
  const adultsOutput = document.querySelector("#qb-adults");
  const childrenOutput = document.querySelector("#qb-children");
  let adults = 2;
  let children = 0;

  const dates = initDateRangePicker({
    trigger: document.querySelector("#qb-dates-trigger"),
    calendar: document.querySelector("#qb-calendar"),
    nativeFields: document.querySelector(".qb-native-dates"),
    today,
    checkinInput,
    checkoutInput,
    onSelect() {
      checkoutInput.dispatchEvent(new Event("change", { bubbles: true }));
    },
    onOpen() { toggleGuests(false); }
  });

  function toggleGuests(open) {
    guestPanel.hidden = !open;
    guestTrigger.setAttribute("aria-expanded", String(open));
    if (open) {
      dates.hide();
      if (window.matchMedia("(max-width: 720px)").matches) {
        requestAnimationFrame(() => guestPanel.scrollIntoView({ block: "nearest" }));
      }
    }
  }

  function updateGuests() {
    adultsOutput.value = String(adults);
    childrenOutput.value = String(children);
    guestTrigger.textContent = "1 room · " + adults + " adult" + (adults === 1 ? "" : "s") +
      (children ? " · " + children + " child" + (children === 1 ? "" : "ren") : "");
    guestPanel.querySelectorAll("[data-guest]").forEach((button) => {
      const isAdult = button.dataset.guest === "adults";
      button.disabled = button.dataset.delta === "-1"
        ? (isAdult ? adults <= 1 : children <= 0)
        : adults + children >= MAX_GUESTS;
    });
  }

  guestTrigger.addEventListener("click", () => toggleGuests(guestPanel.hidden));
  guestPanel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-guest]");
    if (!button || button.disabled) return;
    const delta = Number(button.dataset.delta);
    if (button.dataset.guest === "adults") adults += delta;
    else children += delta;
    updateGuests();
    const output = button.dataset.guest === "adults" ? adultsOutput : childrenOutput;
    output.dispatchEvent(new Event("change", { bubbles: true }));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".qb-guests")) toggleGuests(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || guestPanel.hidden) return;
    toggleGuests(false);
    guestTrigger.focus();
  });

  setGuests(Number(adultsInput.value) || 2, Number(childrenInput.value) || 0);

  function setGuests(nextAdults, nextChildren) {
    adults = Math.min(MAX_GUESTS, Math.max(1, nextAdults));
    children = Math.min(MAX_GUESTS - adults, Math.max(0, nextChildren));
    updateGuests();
  }
  return { getGuests: () => ({ adults, children }), setGuests, showDates: dates.show };
}
