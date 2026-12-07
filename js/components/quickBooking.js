import { addDays, fromISO, nightsBetween, toISO } from "../lib/dates.js?v=20261207.10";

const MAX_GUESTS = 4;
const MAX_NIGHTS = 60;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function monthStart(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function dateLabel(date) {
  return date.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

export function initQuickBooking({ today, checkinInput, checkoutInput, adultsInput, childrenInput }) {
  const calendar = document.querySelector("#qb-calendar");
  const dateTrigger = document.querySelector("#qb-dates-trigger");
  const guestPanel = document.querySelector("#qb-guest-panel");
  const guestTrigger = document.querySelector("#qb-guests");
  const adultsOutput = document.querySelector("#qb-adults");
  const childrenOutput = document.querySelector("#qb-children");
  let cursor = monthStart(fromISO(checkinInput.value) || today);
  let adults = 2;
  let children = 0;

  function toggle(panel, trigger, open) {
    panel.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open) {
      const other = panel === calendar ? [guestPanel, guestTrigger] : [calendar, dateTrigger];
      other[0].hidden = true;
      other[1].setAttribute("aria-expanded", "false");
      if (window.matchMedia("(max-width: 720px)").matches) {
        requestAnimationFrame(() => panel.scrollIntoView({ block: "nearest" }));
      }
    }
  }

  function updateDateLabel() {
    const start = fromISO(checkinInput.value), end = fromISO(checkoutInput.value);
    dateTrigger.textContent = start
      ? dateLabel(start) + (end ? " – " + dateLabel(end) : " · choose check-out")
      : "Select your dates";
  }

  function dayButton(day, start, end) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "qb-day";
    button.dataset.date = toISO(day);
    button.textContent = String(day.getDate());
    button.setAttribute("aria-label", dateLabel(day));
    button.disabled = day < today;
    if (start && toISO(day) === toISO(start)) button.classList.add("is-start");
    if (end && toISO(day) === toISO(end)) button.classList.add("is-end");
    if (start && end && day > start && day < end) button.classList.add("is-between");
    return button;
  }

  function monthView(firstDay, start, end) {
    const panel = document.createElement("section");
    panel.className = "qb-month";
    const heading = document.createElement("h3");
    heading.textContent = firstDay.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
    const grid = document.createElement("div");
    grid.className = "qb-month-grid";
    for (const name of WEEKDAYS) {
      const label = document.createElement("span");
      label.className = "qb-weekday";
      label.textContent = name;
      grid.appendChild(label);
    }
    for (let gap = 0; gap < firstDay.getDay(); gap++) grid.appendChild(document.createElement("span"));
    const days = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      grid.appendChild(dayButton(new Date(firstDay.getFullYear(), firstDay.getMonth(), day), start, end));
    }
    panel.append(heading, grid);
    return panel;
  }

  function renderCalendar(message) {
    const start = fromISO(checkinInput.value), end = fromISO(checkoutInput.value);
    const toolbar = document.createElement("div");
    toolbar.className = "qb-calendar-toolbar";
    const previous = document.createElement("button");
    previous.type = "button";
    previous.dataset.month = "-1";
    previous.textContent = "‹";
    previous.setAttribute("aria-label", "Previous month");
    previous.disabled = cursor <= monthStart(today);
    const title = document.createElement("strong");
    title.textContent = "Choose your stay";
    const next = document.createElement("button");
    next.type = "button";
    next.dataset.month = "1";
    next.textContent = "›";
    next.setAttribute("aria-label", "Next month");
    toolbar.append(previous, title, next);
    const months = document.createElement("div");
    months.className = "qb-months";
    months.append(monthView(cursor, start, end), monthView(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1), start, end));
    const status = document.createElement("p");
    status.className = "qb-calendar-status";
    status.setAttribute("role", "status");
    status.textContent = message || (start && !end ? "Choose a check-out date (up to 60 nights)." : "Select check-in, then check-out.");
    calendar.replaceChildren(toolbar, months, status);
  }

  function chooseDate(day) {
    const start = fromISO(checkinInput.value), end = fromISO(checkoutInput.value);
    if (!start || end || day <= start) {
      checkinInput.value = toISO(day);
      checkoutInput.value = "";
      checkoutInput.min = toISO(addDays(day, 1));
      renderCalendar();
    } else if (nightsBetween(start, day) > MAX_NIGHTS) {
      renderCalendar("Choose a check-out within 60 nights of check-in.");
    } else {
      checkoutInput.value = toISO(day);
      checkinInput.dispatchEvent(new Event("change", { bubbles: true }));
      checkoutInput.dispatchEvent(new Event("change", { bubbles: true }));
      renderCalendar();
      toggle(calendar, dateTrigger, false);
      dateTrigger.focus();
    }
    updateDateLabel();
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

  calendar.addEventListener("click", (event) => {
    const monthButton = event.target.closest("[data-month]");
    if (monthButton) {
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + Number(monthButton.dataset.month), 1);
      renderCalendar();
      return;
    }
    const dateButton = event.target.closest("[data-date]");
    if (dateButton && !dateButton.disabled) chooseDate(fromISO(dateButton.dataset.date));
  });
  calendar.addEventListener("keydown", (event) => {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!Object.prototype.hasOwnProperty.call(offsets, event.key) || !event.target.matches("[data-date]")) return;
    event.preventDefault();
    const target = addDays(fromISO(event.target.dataset.date), offsets[event.key]);
    if (target < today) return;
    const visibleMonths = window.matchMedia("(max-width: 720px)").matches ? 1 : 2;
    if (target < cursor || target >= new Date(cursor.getFullYear(), cursor.getMonth() + visibleMonths, 1)) {
      cursor = monthStart(target);
      renderCalendar();
    }
    calendar.querySelector('[data-date="' + toISO(target) + '"]')?.focus();
  });
  dateTrigger.addEventListener("click", () => {
    renderCalendar();
    toggle(calendar, dateTrigger, calendar.hidden);
  });
  guestTrigger.addEventListener("click", () => toggle(guestPanel, guestTrigger, guestPanel.hidden));
  guestPanel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-guest]");
    if (!button || button.disabled) return;
    const delta = Number(button.dataset.delta);
    if (button.dataset.guest === "adults") adults += delta;
    else children += delta;
    updateGuests();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".qb-dates")) toggle(calendar, dateTrigger, false);
    if (!event.target.closest(".qb-guests")) toggle(guestPanel, guestTrigger, false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!calendar.hidden) { toggle(calendar, dateTrigger, false); dateTrigger.focus(); }
    if (!guestPanel.hidden) { toggle(guestPanel, guestTrigger, false); guestTrigger.focus(); }
  });
  checkinInput.addEventListener("change", updateDateLabel);
  checkoutInput.addEventListener("change", updateDateLabel);

  renderCalendar();
  updateDateLabel();
  setGuests(Number(adultsInput.value) || 2, Number(childrenInput.value) || 0);

  function setGuests(nextAdults, nextChildren) {
    adults = Math.min(MAX_GUESTS, Math.max(1, nextAdults));
    children = Math.min(MAX_GUESTS - adults, Math.max(0, nextChildren));
    updateGuests();
  }
  return {
    getGuests: () => ({ adults, children }),
    setGuests,
    showDates: () => { renderCalendar(); toggle(calendar, dateTrigger, true); dateTrigger.focus(); }
  };
}
