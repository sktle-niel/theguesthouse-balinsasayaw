import { fromISO, todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { drawBookingTrend, trendPointLabel } from "../lib/bookingTrend.js?v=20261210.38";
import { createElement as create } from "../lib/dom.js?v=20261210.1";
import { setSkeletonLoading } from "../lib/skeleton.js?v=20261210.2";
import { initAdminModalPickers } from "./adminModalPickers.js?v=20261211.10";
import { initCustomSelects } from "./customSelects.js?v=20261211.10";

const byId = (id) => document.getElementById(id);
const rowsPerPage = 5;
const countFormat = new Intl.NumberFormat("en-PH");
const currencyFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const validCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function initAdminBookingTrend({ loadData, onExpired }) {
  const trendFilters = byId("trend-filters");
  const trendFilterButton = byId("open-trend-filters");
  const trendFilterDialog = byId("trend-filter-dialog");
  const trendDialogFilters = byId("trend-dialog-filters");
  const compactTrendFilters = window.matchMedia("(max-width: 1040px)");
  const trendMetric = byId("trend-metric");
  const trendChart = byId("trend-chart");
  const trendPlot = byId("trend-plot");
  const trendTooltip = byId("trend-tooltip");
  const trendCrosshair = byId("trend-crosshair");
  const trendMarker = byId("trend-marker");
  const trendAnnouncement = byId("trend-point-announcement");
  const trendResult = byId("trend-result");
  const trendLoading = byId("trend-loading");
  const trendStatus = byId("trend-status");
  const trendBreakdown = byId("trend-breakdown");
  const trendPagination = byId("trend-pagination");
  const trendPageBack = byId("trend-page-back");
  const trendPageNext = byId("trend-page-next");
  const trendPageLabel = byId("trend-page-label");

  let trendController;
  let appliedTrendFilters;
  let trendData;
  let trendBreakdownPage = 0;
  let trendLayout;
  let selectedTrendPoint = -1;

  for (const option of trendFilters.elements.period.options) {
    trendDialogFilters.elements.period.add(option.cloneNode(true));
  }
  for (const form of [trendFilters, trendDialogFilters]) {
    for (let month = 1; month <= 12; month++) {
      const date = `2026-${String(month).padStart(2, "0")}-01`;
      form.elements.month.add(new Option(trendPointLabel(date, "month", true), String(month)));
    }
  }
  const trendDropdowns = initCustomSelects(["#trend-period", "#trend-month", "#trend-metric"], { floating: true });
  const trendDialogPickers = initAdminModalPickers(trendFilterDialog);

  function clearTrend() {
    trendController?.abort();
    trendController = undefined;
    trendData = undefined;
    trendBreakdownPage = 0;
    trendLayout = undefined;
    hideTrendPoint();
    trendResult.hidden = true;
    setSkeletonLoading(trendResult, trendLoading, false);
    trendStatus.textContent = "";
    trendBreakdown.replaceChildren();
    trendPagination.hidden = true;
    trendPageLabel.textContent = "";
    byId("trend-bookings-total").textContent = "";
    byId("trend-amount-total").textContent = "";
  }

  function defaultTrendFilters() {
    const [year, month] = todayInPalawanISO().split("-").map(Number);
    return { period: "day", year, month };
  }

  function updateTrendInputs(form) {
    const { year: currentYear, month: currentMonth } = defaultTrendFilters();
    const { period, year, month } = form.elements;
    const daily = period.value === "day";
    month.parentElement.hidden = month.disabled = !daily;
    form.querySelector("[data-trend-year-label]").textContent = period.value === "year" ? "Through year" : "Year";
    const lastMonth = Number(year.value) === currentYear ? currentMonth : 12;
    for (const option of month.options) option.disabled = Number(option.value) > lastMonth;
    if (Number(month.value) > lastMonth) month.value = String(lastMonth);
    if (form === trendDialogFilters) trendDialogPickers.refresh();
    else for (const dropdown of trendDropdowns) dropdown.refresh();
  }

  function fillTrendFilters(form, filters) {
    const { period, year, month } = form.elements;
    year.max = String(defaultTrendFilters().year);
    period.value = filters.period;
    year.value = String(filters.year);
    month.value = String(filters.month);
    updateTrendInputs(form);
  }

  function updateTrendFilterButton() {
    const defaults = defaultTrendFilters();
    const active = Object.keys(defaults).some((field) => defaults[field] !== appliedTrendFilters[field]);
    trendFilterButton.classList.toggle("has-filters", active);
    trendFilterButton.setAttribute("aria-label", active ? "Trend filters (active)" : "Trend filters");
  }

  function formatTrendAmount(amount) {
    return amount === null ? "—" : currencyFormat.format(amount / 100);
  }

  function hideTrendPoint() {
    selectedTrendPoint = -1;
    trendTooltip.hidden = true;
    trendCrosshair.hidden = true;
    trendAnnouncement.textContent = "";
  }

  function showTrendPoint(index, announce = false) {
    const position = trendLayout?.positions[index];
    if (!position || !trendData) return;
    const { x, y } = position;
    const { top, bottom, width, height } = trendLayout;
    const { date, bookings, amountMinor, missingAmounts } = trendData.points[index];
    const title = trendPointLabel(date, trendData.period);
    const count = countFormat.format(bookings);
    const amount = formatTrendAmount(amountMinor);
    const missing = byId("trend-tooltip-missing");
    missing.textContent = missingAmounts ? `${countFormat.format(missingAmounts)} without a saved quote` : "";
    missing.hidden = !missingAmounts;
    byId("trend-tooltip-date").textContent = title;
    byId("trend-tooltip-bookings").textContent = count;
    byId("trend-tooltip-amount").textContent = amount;
    trendTooltip.hidden = false;
    trendCrosshair.hidden = false;
    trendCrosshair.style.left = `${x}px`;
    trendCrosshair.style.top = `${top}px`;
    trendCrosshair.style.height = `${bottom - top}px`;
    trendMarker.hidden = y === null;
    if (y !== null) trendMarker.style.top = `${y - top}px`;

    const gap = 12;
    const tooltipWidth = trendTooltip.offsetWidth;
    const tooltipHeight = trendTooltip.offsetHeight;
    const right = x + gap + tooltipWidth <= width;
    const leftOffset = right ? x + gap : x - tooltipWidth - gap;
    trendTooltip.style.left = `${Math.max(0, Math.min(leftOffset, width - tooltipWidth))}px`;
    trendTooltip.style.top = `${Math.max(0, Math.min((y ?? top) - tooltipHeight / 2, height - tooltipHeight))}px`;
    selectedTrendPoint = index;
    if (announce) trendAnnouncement.textContent = `${title}. Bookings ${count}. Saved amount ${amountMinor === null ? "unavailable" : amount}. ${missing.textContent}`;
  }

  function selectTrendPoint(event, announce = false) {
    if (!trendLayout) return;
    const rect = trendPlot.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { left, right, top, bottom, positions } = trendLayout;
    if (x < left - 8 || x > right + 8 || y < top - 8 || y > bottom + 12) {
      hideTrendPoint();
      return;
    }
    const position = right > left ? (x - left) / (right - left) * (positions.length - 1) : 0;
    const index = Math.max(0, Math.min(Math.round(position), positions.length - 1));
    if (index !== selectedTrendPoint || announce) showTrendPoint(index, announce);
  }

  function navigateTrendPoints(event) {
    if (!trendLayout) return;
    const latest = trendLayout.positions.length - 1;
    const current = selectedTrendPoint < 0 ? latest : selectedTrendPoint;
    const indices = { Home: 0, End: latest, ArrowLeft: Math.max(0, current - 1), ArrowRight: Math.min(latest, current + 1) };
    if (event.key === "Escape") hideTrendPoint();
    else if (Object.hasOwn(indices, event.key)) showTrendPoint(indices[event.key], true);
    else return;
    event.preventDefault();
  }

  function redrawTrend() {
    if (!trendData) return;
    trendLayout = drawBookingTrend(trendChart, trendData, trendMetric.value);
    if (selectedTrendPoint >= 0) showTrendPoint(selectedTrendPoint);
  }

  function renderTrendBreakdown(requestedPage = trendBreakdownPage) {
    if (!trendData) return;
    const { points, period } = trendData;
    const pageCount = Math.ceil(points.length / rowsPerPage);
    trendBreakdownPage = Math.max(0, Math.min(requestedPage, pageCount - 1));
    const start = trendBreakdownPage * rowsPerPage;
    trendBreakdown.replaceChildren(...points.slice(start, start + rowsPerPage).map(({ date, bookings, amountMinor, missingAmounts }) => {
      const row = create("tr");
      const heading = create("th", "", trendPointLabel(date, period));
      heading.scope = "row";
      const amount = create("td", "", formatTrendAmount(amountMinor));
      if (missingAmounts) amount.append(create("small", "trend-status", `${missingAmounts} without quote`));
      row.append(heading, create("td", "", countFormat.format(bookings)), amount);
      return row;
    }));
    trendPagination.hidden = pageCount <= 1;
    trendPageBack.disabled = trendBreakdownPage === 0;
    trendPageNext.disabled = trendBreakdownPage === pageCount - 1;
    trendPageLabel.textContent = `Page ${trendBreakdownPage + 1} of ${pageCount}`;
  }

  function renderTrend(data, period) {
    const { points } = data ?? {};
    const maxPoints = { day: 31, month: 12, year: 5 }[period];
    if (data?.period !== period || data.currency !== "PHP" || !Array.isArray(points) || !points.length ||
        points.length > maxPoints || points.some((point) => !point || !fromISO(point.date) ||
          !validCount(point.bookings) || !validCount(point.missingAmounts) || point.missingAmounts > point.bookings ||
          (point.amountMinor !== null && !validCount(point.amountMinor)))) {
      throw new Error("Invalid booking trend.");
    }

    const bookings = points.reduce((total, point) => total + point.bookings, 0);
    const amountMinor = points.reduce((total, point) => total + (point.amountMinor ?? 0), 0);
    const missing = points.reduce((total, point) => total + point.missingAmounts, 0);
    byId("trend-bookings-total").textContent = countFormat.format(bookings);
    byId("trend-amount-total").textContent = formatTrendAmount(bookings > 0 && missing === bookings ? null : amountMinor);
    const note = byId("trend-missing");
    note.hidden = missing === 0;
    note.textContent = `${countFormat.format(missing)} ${missing === 1 ? "booking has" : "bookings have"} no saved quote.`;
    const first = trendPointLabel(points[0].date, period);
    const last = trendPointLabel(points.at(-1).date, period);
    const range = first === last ? first : `${first} – ${last}`;
    trendStatus.textContent = bookings ? range : `${range} · No confirmed bookings in this period.`;

    trendData = data;
    renderTrendBreakdown();
    trendResult.hidden = false;
    redrawTrend();
  }

  async function loadTrend(preserve = false) {
    if (preserve) trendController?.abort();
    else clearTrend();
    const { period } = appliedTrendFilters;
    const controller = new AbortController();
    trendController = controller;
    trendStatus.textContent = "Loading trend…";
    setSkeletonLoading(trendResult, trendLoading, true, !trendResult.hidden);

    try {
      const data = await loadData(appliedTrendFilters, controller.signal);
      if (!controller.signal.aborted) renderTrend(data, period);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        onExpired();
      } else {
        trendStatus.textContent = error.status === 429
          ? "Too many requests. Wait a minute and apply the filters again."
          : "Could not load the trend. Apply the filters to try again.";
      }
    } finally {
      if (trendController === controller) setSkeletonLoading(trendResult, trendLoading, false);
    }
  }

  for (const form of [trendFilters, trendDialogFilters]) {
    for (const input of [form.elements.period, form.elements.year]) {
      input.addEventListener("change", () => updateTrendInputs(form));
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      updateTrendInputs(form);
      const { period, year, month } = form.elements;
      appliedTrendFilters = { period: period.value, year: Number(year.value), month: Number(month.value) };
      if (form === trendDialogFilters) {
        fillTrendFilters(trendFilters, appliedTrendFilters);
        trendFilterDialog.close();
      }
      updateTrendFilterButton();
      loadTrend();
    });
  }
  trendFilterButton.addEventListener("click", () => {
    fillTrendFilters(trendDialogFilters, appliedTrendFilters);
    trendFilterButton.focus({ preventScroll: true });
    trendFilterDialog.showModal();
  });
  byId("close-trend-filters").addEventListener("click", () => trendFilterDialog.close());
  byId("reset-trend-filters").addEventListener("click", () => fillTrendFilters(trendDialogFilters, defaultTrendFilters()));
  compactTrendFilters.addEventListener("change", ({ matches }) => {
    for (const dropdown of trendDropdowns) dropdown.close();
    if (matches && trendFilters.contains(document.activeElement)) trendFilterButton.focus({ preventScroll: true });
    if (!matches && trendFilterDialog.open) {
      trendFilterDialog.close();
      byId("trend-period-trigger").focus({ preventScroll: true });
    }
  });
  trendMetric.addEventListener("change", redrawTrend);
  for (const [button, step, otherButton] of [[trendPageBack, -1, trendPageNext], [trendPageNext, 1, trendPageBack]]) {
    button.addEventListener("click", () => {
      const wasFocused = document.activeElement === button;
      renderTrendBreakdown(trendBreakdownPage + step);
      if (wasFocused && button.disabled) otherButton.focus({ preventScroll: true });
    });
  }
  window.addEventListener("resize", redrawTrend);
  trendPlot.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") selectTrendPoint(event);
  });
  trendPlot.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "mouse") selectTrendPoint(event, true);
  });
  trendPlot.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") hideTrendPoint();
  });
  trendPlot.addEventListener("keydown", navigateTrendPoints);
  trendPlot.addEventListener("blur", hideTrendPoint);
  document.addEventListener("pointerdown", (event) => {
    if (selectedTrendPoint >= 0 && !trendPlot.contains(event.target)) hideTrendPoint();
  });

  function reset() {
    appliedTrendFilters = defaultTrendFilters();
    trendMetric.value = "amountMinor";
    fillTrendFilters(trendFilters, appliedTrendFilters);
    updateTrendFilterButton();
  }

  function closeControls() {
    for (const dropdown of trendDropdowns) dropdown.close();
    if (trendFilterDialog.open) trendFilterDialog.close();
  }

  return {
    clear: clearTrend, closeControls, dialog: trendFilterDialog,
    load: loadTrend, redraw: redrawTrend, reset,
  };
}
