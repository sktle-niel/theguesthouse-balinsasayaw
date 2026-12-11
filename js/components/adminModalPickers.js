import { fromISO, todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { initCustomSelects } from "./customSelects.js?v=20261211.10";
import { initDateRangePicker } from "./dateRangePicker.js?v=20261210.33";

function initModalDate(input) {
  if (!input) return null;
  const label = input.labels[0];
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "modal-date-trigger";
  trigger.id = `${input.id}-trigger`;
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", `${input.id}-calendar`);
  const calendar = document.createElement("div");
  calendar.className = "modal-date-calendar";
  calendar.id = `${input.id}-calendar`;
  calendar.hidden = true;
  input.after(trigger, calendar);
  label.htmlFor = trigger.id;
  input.required = false;

  const notifyChange = () => input.dispatchEvent(new Event("change", { bubbles: true }));
  const picker = initDateRangePicker({
    trigger, calendar, nativeFields: input, checkinInput: input,
    today: fromISO(todayInPalawanISO()), earliestDate: null, floating: true,
    getDateBounds: () => ({ min: fromISO(input.dataset.dateMin), max: fromISO(input.dataset.dateMax) }),
    singleDateLabel: () => label.textContent.trim(), onSelect: notifyChange,
  });
  input.closest("dialog").addEventListener("focusin", (event) => {
    if (!input.parentElement.contains(event.target)) picker.hide();
  });

  if (input.hasAttribute("data-clear-date")) {
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "admin-button admin-button-secondary modal-date-clear";
    clear.textContent = "Clear date";
    clear.addEventListener("click", () => {
      input.value = "";
      picker.hide(true);
      notifyChange();
    });
    calendar.append(clear);
  }
  return { ...picker, focus: () => trigger.focus({ preventScroll: true }) };
}

export function initAdminModalPickers(dialog) {
  const selects = [...dialog.querySelectorAll("select[data-modal-select]")];
  const dropdowns = initCustomSelects(selects.map((select) => `#${select.id}`), { floating: true });
  for (const select of selects) {
    if (select.hidden) select.required = false;
  }
  const dates = [...dialog.querySelectorAll("input[data-modal-date]")]
    .map((input) => ({ input, picker: initModalDate(input) }));

  function close() {
    for (const dropdown of dropdowns) dropdown.close();
    for (const { picker } of dates) picker.hide();
  }

  dialog.addEventListener("close", () => { if (!dialog.open) close(); });
  return {
    close,
    focusDate(name) {
      const date = name ? dates.find(({ input }) => input.name === name) : dates[0];
      date?.picker.focus();
    },
    refresh() {
      close();
      for (const dropdown of dropdowns) dropdown.refresh();
      for (const { picker } of dates) picker.refresh();
    },
  };
}
