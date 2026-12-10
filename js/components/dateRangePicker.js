import { addDays, fromISO, MAX_STAY_NIGHTS, toISO } from "../lib/dates.js?v=20261207.18";
import { focusInPanel, initFloatingPanel } from "./floatingPanel.js?v=20261210.5";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_OFFSETS = new Map([["ArrowLeft", -1], ["ArrowRight", 1], ["ArrowUp", -7], ["ArrowDown", 7]]);

function monthStart(date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

function dateLabel(date) {
  return date.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label) node.textContent = label;
  return node;
}

export function initDateRangePicker({ trigger, label = trigger, calendar, nativeFields, today,
  checkinInput, checkoutInput, earliestDate = today, floating = false, singleDateLabel = () => "Start date",
  getDateBounds, onSelect, onOpen }) {
  const singleDate = !checkoutInput;
  const floatingCalendar = floating ? initFloatingPanel(trigger, calendar, hide) : null;
  let draftStart = null;
  let cursor = monthStart(today);
  const toolbar = element("div", "qb-calendar-toolbar");
  const previous = monthButton("‹", "Previous month", -1);
  const next = monthButton("›", "Next month", 1);
  const month = element("section", "qb-month");
  const heading = element("h3");
  heading.setAttribute("aria-live", "polite");
  toolbar.append(previous, singleDate ? heading : element("strong", "", "Choose your stay"), next);
  const grid = element("div", "qb-month-grid");
  const status = element("p", "qb-calendar-status");
  status.setAttribute("role", "status");
  if (!singleDate) month.append(heading);
  month.append(grid);
  calendar.append(toolbar, month, status);

  function monthButton(label, accessibleLabel, offset) {
    const button = element("button", "", label);
    button.type = "button";
    button.setAttribute("aria-label", accessibleLabel);
    button.addEventListener("click", () => {
      cursor = monthStart(cursor, offset);
      render();
      if (button.disabled) (offset < 0 ? next : previous).focus();
    });
    return button;
  }

  function dateBounds() {
    if (draftStart) return { min: addDays(draftStart, 1), max: addDays(draftStart, MAX_STAY_NIGHTS) };
    return getDateBounds?.() ?? { min: earliestDate, max: null };
  }

  function canSelect(day, { min, max } = dateBounds()) {
    return (!min || day >= min) && (!max || day <= max);
  }

  function render() {
    const start = draftStart || fromISO(checkinInput.value);
    const end = draftStart || singleDate ? null : fromISO(checkoutInput.value);
    const startISO = start ? toISO(start) : "";
    const endISO = end ? toISO(end) : "";
    const bounds = dateBounds();
    const earliestMonth = draftStart || bounds.min;
    previous.disabled = Boolean(earliestMonth && cursor <= monthStart(earliestMonth));
    next.disabled = Boolean(bounds.max && cursor >= monthStart(bounds.max));
    heading.textContent = cursor.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
    const cells = WEEKDAYS.map((weekday) => element("span", "qb-weekday", weekday));
    for (let gap = 0; gap < cursor.getDay(); gap++) cells.push(element("span"));
    const monthEnd = monthStart(cursor, 1);
    for (let day = cursor; day < monthEnd; day = addDays(day, 1)) {
      const iso = toISO(day);
      const button = element("button", "qb-day", String(day.getDate()));
      button.type = "button";
      button.dataset.date = iso;
      button.disabled = !canSelect(day, bounds);
      let label = dateLabel(day);
      if (iso === startISO) {
        button.classList.add("is-start");
        label += singleDate ? ", selected date" : ", selected check-in";
      } else if (iso === endISO) {
        button.classList.add("is-end");
        label += ", selected check-out";
      } else if (start && end && day > start && day < end) {
        button.classList.add("is-between");
      }
      button.setAttribute("aria-label", label);
      cells.push(button);
    }
    grid.replaceChildren(...cells);
    status.textContent = singleDate ? "" : draftStart
      ? "Choose a check-out date (up to " + MAX_STAY_NIGHTS + " nights)."
      : "Select check-in, then check-out.";
    floatingCalendar?.place();
  }

  function updateLabel() {
    const start = draftStart || fromISO(checkinInput.value);
    if (singleDate) {
      label.textContent = start ? dateLabel(start) : "Select date";
      trigger.setAttribute("aria-label", `${singleDateLabel()}: ${label.textContent}`);
      return;
    }
    const end = draftStart ? null : fromISO(checkoutInput.value);
    label.textContent = start
      ? dateLabel(start) + (end ? " – " + dateLabel(end) : " · choose check-out")
      : "Select your dates";
    trigger.setAttribute("aria-label", "Stay dates: " + label.textContent);
  }

  function focusDay(day) {
    const button = grid.querySelector(`[data-date="${toISO(day)}"]:enabled`);
    const target = button || grid.querySelector("button:enabled") || next;
    if (floatingCalendar) focusInPanel(calendar, target);
    else target.focus({ preventScroll: true });
  }

  function show() {
    if (!calendar.hidden) return;
    const start = fromISO(checkinInput.value);
    const { min, max } = dateBounds();
    const defaultDay = min && today < min ? min : max && today > max ? max : today;
    const firstDay = start && canSelect(start, { min, max }) ? start : defaultDay;
    cursor = monthStart(firstDay);
    render();
    calendar.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    onOpen?.();
    if (floatingCalendar) {
      floatingCalendar.place();
      requestAnimationFrame(floatingCalendar.place);
    }
    focusDay(firstDay);
    if (!floatingCalendar && (singleDate || window.matchMedia("(max-width: 720px)").matches)) {
      calendar.scrollIntoView({ block: "nearest" });
    }
  }

  function hide(restoreFocus = false) {
    if (calendar.hidden) return;
    draftStart = null;
    calendar.hidden = true;
    floatingCalendar?.hide();
    trigger.setAttribute("aria-expanded", "false");
    updateLabel();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-date]:enabled");
    if (!button) return;
    const day = fromISO(button.dataset.date);
    if (singleDate) {
      checkinInput.value = button.dataset.date;
      hide(true);
      onSelect?.();
      return;
    }
    if (!draftStart) {
      draftStart = day;
      const firstCheckout = addDays(day, 1);
      cursor = monthStart(firstCheckout);
      render();
      updateLabel();
      focusDay(firstCheckout);
      return;
    }
    checkinInput.value = toISO(draftStart);
    checkoutInput.min = toISO(addDays(draftStart, 1));
    checkoutInput.value = toISO(day);
    hide(true);
    onSelect();
  });

  grid.addEventListener("keydown", (event) => {
    const offset = DAY_OFFSETS.get(event.key);
    if (!offset || !event.target.dataset.date) return;
    event.preventDefault();
    const target = addDays(fromISO(event.target.dataset.date), offset);
    if (!canSelect(target)) return;
    const targetMonth = monthStart(target);
    if (targetMonth.getTime() !== cursor.getTime()) {
      cursor = targetMonth;
      render();
    }
    focusDay(target);
  });

  trigger.addEventListener("click", () => {
    if (calendar.hidden) show();
    else hide(true);
  });
  document.addEventListener("click", (event) => {
    // The event path still includes the calendar if a day button was replaced while rendering.
    const path = event.composedPath();
    if (!path.includes(calendar) && !path.includes(trigger)) hide();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !calendar.hidden) {
      event.preventDefault();
      hide(true);
    }
  });
  checkinInput.addEventListener("change", updateLabel);
  checkoutInput?.addEventListener("change", updateLabel);
  updateLabel();
  nativeFields.hidden = true;
  trigger.hidden = false;
  return { show, hide, refresh: updateLabel };
}
