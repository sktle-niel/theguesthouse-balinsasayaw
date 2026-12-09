import { API_BASE, isLocalPreview } from "./lib/siteConfig.js?v=20261207.21";
import { addDays, fromISO, toISO, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { PROPERTIES, ROOMS } from "./lib/catalog.js?v=20261209.32";
import { drawBookingTrend, sampleBookingTrend, trendPointLabel } from "./lib/bookingTrend.js?v=20261209.20";
import { initRoomManagement } from "./components/roomManagement.js?v=20261209.44";
import { initFeaturedPromoAdmin } from "./components/featuredPromoAdmin.js?v=20261209.44";

const byId = (id) => document.getElementById(id);
const apiBase = isLocalPreview ? "http://127.0.0.1:3000" : API_BASE;
const pageSize = 10;
const overviewLimit = 5;
const analyticsDays = 7;
const viewTitles = {
  overview: "Booking overview",
  bookings: "Bookings",
  review: "Pending review",
  schedule: "Stay schedule",
  history: "Booking history",
  trash: "Trash",
  rooms: "Room management",
  featured: "Featured promos",
};
const statuses = { confirmed: "Accepted", cancelled: "Cancelled" };
const bookingNotices = {
  cancelled: "Booking cancelled.", delete: "Booking moved to Trash.",
  restore: "Booking restored from Trash.", reopen: "Booking returned to Pending.",
};
const bookingConfirmations = {
  confirmed: { title: "Accept booking?", description: "Verify the guest’s payment before accepting this booking.", button: "Accept booking" },
  cancelled: { title: "Cancel booking?", description: "You’ll have 30 seconds to undo the cancellation.", button: "Cancel booking" },
  delete: { title: "Move booking to Trash?", description: "You’ll have 30 seconds to undo the deletion.", button: "Move to Trash" },
};
const undoWindowMs = 30_000;
const shortDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" });
const monthAndDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const countFormat = new Intl.NumberFormat("en-PH");
const currencyFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const login = byId("admin-login");
const appShell = byId("admin-app");
const loginForm = byId("login-form");
const emailInput = byId("admin-email");
const passwordInput = byId("admin-password");
const mfaInput = byId("admin-mfa");
const credentialsStep = byId("credentials-step");
const mfaStep = byId("mfa-step");
const loginSubmit = byId("login-submit");
const loginBack = byId("login-back");
const loginNote = byId("login-note");
const previewNote = byId("preview-note");
const loginError = byId("login-error");
const sessionToast = byId("session-toast");
const sessionToastMessage = byId("session-toast-message");
const list = byId("booking-list");
const empty = byId("empty-state");
const listError = byId("list-error");
const noticeList = byId("booking-notice-list");
const noticeTemplate = byId("booking-notice-template");
const analyticsPanel = byId("booking-analytics");
const trendFilters = byId("trend-filters");
const trendPeriod = byId("trend-period");
const trendMonth = byId("trend-month");
const trendYear = byId("trend-year");
const trendMetric = byId("trend-metric");
const trendChart = byId("trend-chart");
const trendPlot = byId("trend-plot");
const trendTooltip = byId("trend-tooltip");
const trendCrosshair = byId("trend-crosshair");
const trendMarker = byId("trend-marker");
const trendAnnouncement = byId("trend-point-announcement");
const trendResult = byId("trend-result");
const trendStatus = byId("trend-status");
const trendBreakdown = byId("trend-breakdown");
const stayForecast = byId("stay-forecast");
const propertyNights = byId("property-nights");
const overviewActivity = byId("overview-activity");
const upcomingCheckoutsList = byId("upcoming-checkouts");
const pendingCard = byId("overview-pending");
const pendingFeedback = byId("pending-feedback");
const recentPendingList = byId("recent-pending");
const syncStatus = byId("sync-status");
const refreshButton = byId("refresh-button");
const accountMenu = byId("account-menu");
const accountToggle = byId("account-toggle");
const accountDialog = byId("account-info-dialog");
const logoutButton = byId("logout-button");
const openPreview = byId("open-preview");
const searchForm = byId("booking-search-form");
const filterButton = byId("open-filters");
const filterDialog = byId("booking-filter-dialog");
const confirmationDialog = byId("booking-confirmation");
const confirmBookingButton = byId("confirm-booking-change");
const dialogs = [accountDialog, filterDialog];
const filterForm = byId("booking-filters");
const search = byId("booking-search");
const statusFilter = byId("booking-status");
const propertyFilter = byId("booking-property");
const dateFilter = byId("booking-date");
const movement = byId("booking-movement");
const scheduleSelection = byId("schedule-selection");
const pager = byId("booking-pagination");
const previousPage = byId("previous-page");
const nextPage = byId("next-page");
const viewLinks = [...document.querySelectorAll("[data-view][href]")];
const updatingBookings = new Set();
const activeBookingNotices = new Map();

let adminToken = "";
let previewSession = false;
let previewRecords = [];
let authStep = "credentials";
let view = "overview";
let filters = {};
let query = "";
let page = 1;
let loadController;
let trendController;
let trendData;
let trendLayout;
let selectedTrendPoint = -1;
let session = 0;
let sessionToastTimer;
let noticeTimer;
let resolveBookingConfirmation;

const PREVIEW_ACCOUNT = Object.freeze({
  email: "preview@balinsasayaw.local",
  password: "PreviewAccess!2026",
  mfa: "123456",
});

const catalogAdminOptions = {
  request, apiBase, isPreview: () => previewSession,
  notify: showSuccessToast,
  onExpired() {
    signOut();
    loginError.textContent = "Session expired. Sign in again.";
  },
};
const roomManagement = initRoomManagement(catalogAdminOptions);
const featuredPromoAdmin = initFeaturedPromoAdmin(catalogAdminOptions);

for (const property of PROPERTIES) propertyFilter.add(new Option(property.shortName, property.id));
for (let month = 1; month <= 12; month++) {
  const date = `2026-${String(month).padStart(2, "0")}-01`;
  trendMonth.add(new Option(trendPointLabel(date, "month", true), String(month)));
}

function previewBookings() {
  const today = fromISO(todayInPalawanISO());
  const dateAt = (offset) => toISO(addDays(today, offset));
  const [guesthouse, kerusso] = PROPERTIES;
  const first = [
    ["Maria Santos", guesthouse, "Deluxe Double", 3, 5, "pending"],
    ["Daniel Reyes", kerusso, "Attic Room", 0, 3, "confirmed"],
    ["Ana Cruz", guesthouse, "Standard Room", -6, -4, "cancelled"],
    ["Paolo Tan", kerusso, "Family Room", -2, 1, "confirmed"],
  ];
  // Sample-only rows make the second page and combined filters testable locally.
  const examples = Array.from({ length: 28 }, (_, i) => [
    "Sample Guest " + (i + 1),
    i % 2 === 0 ? guesthouse : kerusso,
    "Deluxe Double",
    i + 6,
    i + 8,
    ["pending", "confirmed", "cancelled"][i % 3],
  ]);
  const createdDates = [
    ...[-400, -365, -180, -92, -45, -14].map(dateAt),
    ...[3, 1, 4, 2, 5, 3, 8].flatMap((count, day) => Array(count).fill(dateAt(day - 6))),
  ];
  return [...first, ...examples].map(([guestName, property, room, checkin, checkout, status], index) => {
    const rate = ROOMS.find(({ property: propertyId, name }) => propertyId === property.id && name === room)?.nightlyRate;
    return {
      reference: "PREVIEW-" + String(index + 1).padStart(3, "0"),
      guestName, property, room: { name: room }, revision: 0, deletedAt: null,
      checkin: dateAt(checkin), checkout: dateAt(checkout), adults: 2, children: 0, status,
      createdDate: createdDates[index], amountMinor: rate ? rate * (checkout - checkin) * 100 : null,
    };
  });
}

async function request(path, { method = "GET", body, signal, binary = false } = {}) {
  const response = await fetch(apiBase + path, {
    method, signal, cache: "no-store",
    headers: { Accept: binary ? "image/*" : "application/json", ...(body ? { "Content-Type": "application/json" } : {}), "X-Admin-Token": adminToken },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (binary && response.ok) return response.blob();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function create(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function formatDate(value) {
  const date = typeof value === "string" && fromISO(value);
  return date ? shortDate.format(date) : "—";
}

function bookingButton(booking, change, label, variant) {
  const button = create("button", "admin-button admin-button-" + variant, label);
  button.type = "button";
  button.disabled = updatingBookings.has(booking.reference);
  button.addEventListener("click", () => updateBooking(booking, change));
  return button;
}

function bookingRow(booking, allowActions) {
  const row = create("article", "booking-row");
  row.dataset.bookingReference = booking.reference;
  const guest = create("div", "booking-primary");
  guest.append(create("strong", "", booking.guestName), create("span", "", booking.reference));
  const room = create("div", "booking-meta");
  room.append(create("strong", "", booking.room?.name || "Room unavailable"),
    create("span", "", booking.property?.name || "Property unavailable"));
  const dates = create("div", "booking-dates");
  const guests = Number(booking.adults) + Number(booking.children);
  dates.append(create("strong", "", formatDate(booking.checkin) + " – " + formatDate(booking.checkout)));
  if (Number.isInteger(guests) && guests > 0) dates.append(create("span", "", guests + (guests === 1 ? " guest" : " guests")));
  row.append(guest, room, dates);
  const showStatus = Object.hasOwn(statuses, booking.status) && view !== "review" && view !== "schedule";
  const canChange = allowActions && (booking.status === "pending" || booking.status === "confirmed");
  const canOrganize = view === "bookings" || view === "history";
  if (canChange || showStatus || canOrganize || view === "trash") {
    const actions = create("div", "booking-actions");
    if (canChange) {
      if (booking.status === "pending") actions.append(bookingButton(booking, "confirmed", "Accept", "primary"));
      actions.append(bookingButton(booking, "cancelled", "Cancel", "danger"));
    }
    if (canOrganize) {
      if (booking.status === "cancelled") actions.append(bookingButton(booking, "reopen", "Reopen", "secondary"));
      actions.append(bookingButton(booking, "delete", "Delete", "danger"));
    }
    if (view === "trash") actions.append(bookingButton(booking, "restore", "Restore", "primary"));
    if (showStatus) actions.append(create("span", "booking-status " + booking.status, statuses[booking.status]));
    row.append(actions);
  }
  return row;
}

function renderOverviewBookings(list, emptyMessage, bookings, dateField) {
  list.replaceChildren(...bookings.map((booking) => {
    const row = create("li", "overview-booking");
    const guest = create("div");
    guest.append(create("strong", "", booking.guestName), create("span", "", booking.reference));
    const stay = create("div");
    const date = formatDate(booking[dateField]);
    const property = PROPERTIES.find(({ id }) => id === booking.property?.id);
    const room = [booking.room?.name, property?.shortName ?? booking.property?.name].filter(Boolean).join(" · ");
    stay.append(create("strong", "", dateField === "checkin" ? `Check-in ${date}` : date), create("span", "", room));
    row.append(guest, stay);
    return row;
  }));
  emptyMessage.hidden = bookings.length > 0;
}

function clearOverview() {
  pendingCard.hidden = true;
  pendingFeedback.textContent = "";
  analyticsPanel.hidden = true;
  clearTrend();
  stayForecast.replaceChildren();
  propertyNights.replaceChildren();
  overviewActivity.hidden = true;
  upcomingCheckoutsList.replaceChildren();
  recentPendingList.replaceChildren();
}

function validCount(count) {
  return Number.isSafeInteger(count) && count >= 0;
}

function validAnalyticsDays(days, fields) {
  return Array.isArray(days) && days.length === analyticsDays &&
    days.every((day) => day && fromISO(day.date) && fields.every((field) => validCount(day[field])));
}

function renderDateRange(id, days) {
  const first = monthAndDay.format(fromISO(days[0].date));
  const last = monthAndDay.format(fromISO(days.at(-1).date));
  byId(id).textContent = `${first} – ${last}`;
}

function clearTrend() {
  trendController?.abort();
  trendController = undefined;
  trendData = undefined;
  trendLayout = undefined;
  hideTrendPoint();
  trendResult.hidden = true;
  trendStatus.textContent = "";
  trendBreakdown.replaceChildren();
  byId("trend-bookings-total").textContent = "";
  byId("trend-amount-total").textContent = "";
}

function updateTrendInputs() {
  const [year, month] = todayInPalawanISO().split("-").map(Number);
  const daily = trendPeriod.value === "day";
  byId("trend-month-field").hidden = !daily;
  trendMonth.disabled = !daily;
  byId("trend-year-label").textContent = trendPeriod.value === "year" ? "Through year" : "Year";
  const lastMonth = Number(trendYear.value) === year ? month : 12;
  for (const option of trendMonth.options) option.disabled = Number(option.value) > lastMonth;
  if (Number(trendMonth.value) > lastMonth) trendMonth.value = String(lastMonth);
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
  const position = (x - left) / (right - left) * (positions.length - 1);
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

function renderTrend(data, period) {
  const { points } = data;
  const maxPoints = { day: 31, month: 12, year: 5 }[period];
  if (data.period !== period || data.currency !== "PHP" || !Array.isArray(points) || !points.length ||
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

  trendBreakdown.replaceChildren(...points.map(({ date, bookings, amountMinor, missingAmounts }) => {
    const row = create("tr");
    const heading = create("th", "", trendPointLabel(date, period));
    heading.scope = "row";
    const amount = create("td", "", formatTrendAmount(amountMinor));
    if (missingAmounts) amount.append(create("small", "trend-status", `${missingAmounts} without quote`));
    row.append(heading, create("td", "", countFormat.format(bookings)), amount);
    return row;
  }));
  trendData = data;
  trendResult.hidden = false;
  redrawTrend();
}

async function loadTrend() {
  clearTrend();
  if (!trendFilters.reportValidity()) return;
  const period = trendPeriod.value;
  const year = Number(trendYear.value);
  const month = Number(trendMonth.value);
  const controller = new AbortController();
  trendController = controller;
  trendStatus.textContent = "Loading trend…";

  try {
    const query = new URLSearchParams({ period, year, ...(period === "day" && { month }) });
    const data = previewSession ? sampleBookingTrend({ period, year, month }, todayInPalawanISO(), previewRecords.filter(({ deletedAt }) => !deletedAt))
      : await request(`/api/admin/bookings/trend?${query}`, { signal: controller.signal });
    if (!controller.signal.aborted) renderTrend(data, period);
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error.status === 401) {
      signOut();
      loginError.textContent = "Session expired. Sign in again.";
    } else {
      trendStatus.textContent = error.status === 429
        ? "Too many requests. Wait a minute and apply the filters again."
        : "Could not load the trend. Apply the filters to try again.";
    }
  }
}

function renderAnalytics({ stayDays, properties } = {}) {
  if (!validAnalyticsDays(stayDays, ["checkins", "checkouts"]) ||
      !Array.isArray(properties) || properties.length !== PROPERTIES.length ||
      PROPERTIES.some(({ id }) => !validCount(properties.find((property) => property?.propertyId === id)?.roomNights))) {
    throw new Error("Invalid booking analytics.");
  }

  renderDateRange("forecast-period", stayDays);
  stayForecast.replaceChildren(...stayDays.map(({ date, checkins, checkouts }) => {
    const row = create("tr");
    const heading = create("th", "", monthAndDay.format(fromISO(date)));
    heading.scope = "row";
    row.append(heading, create("td", "", countFormat.format(checkins)), create("td", "", countFormat.format(checkouts)));
    return row;
  }));

  propertyNights.replaceChildren(...PROPERTIES.map(({ id, shortName }) => {
    const row = create("div");
    const { roomNights } = properties.find(({ propertyId }) => propertyId === id);
    row.append(create("dt", "", shortName), create("dd", "", countFormat.format(roomNights)));
    return row;
  }));
  analyticsPanel.hidden = false;
}

function renderSummary({ analytics, upcomingCheckouts, recentPending }) {
  if (![upcomingCheckouts, recentPending].every((bookings) => Array.isArray(bookings) && bookings.length <= overviewLimit)) {
    throw new Error("Invalid booking summary.");
  }
  renderAnalytics(analytics);
  renderOverviewBookings(upcomingCheckoutsList, byId("upcoming-checkouts-empty"), upcomingCheckouts, "checkout");
  const pending = recentPending.filter((booking) => booking?.status === "pending");
  recentPendingList.replaceChildren(...pending.map((booking) => bookingRow(booking, true)));
  byId("recent-pending-empty").hidden = pending.length > 0;
  pendingCard.hidden = false;
  byId("upcoming-schedule").dataset.date = upcomingCheckouts[0]?.checkout ?? "";
  overviewActivity.hidden = false;
  loadTrend();
}

function renderPage(data) {
  if (!Array.isArray(data.bookings) || data.pageSize !== pageSize ||
      !Number.isSafeInteger(data.total) || data.total < 0 || !Number.isSafeInteger(data.page) || data.page < 1 ||
      data.bookings.length > pageSize) throw new Error("Invalid booking page.");
  page = data.page;
  const pages = Math.max(1, Math.ceil(data.total / pageSize));
  if (page > pages) throw new Error("Invalid booking page.");
  const actions = view === "bookings" || view === "review";
  list.replaceChildren(...data.bookings.map((booking) => bookingRow(booking, actions)));
  empty.textContent = view === "trash" && !query && !Object.keys(filters).length ? "Trash is empty." : "No matching bookings.";
  empty.hidden = data.bookings.length > 0;
  pager.hidden = pages <= 1;
  previousPage.disabled = page <= 1;
  nextPage.disabled = page >= pages;
  byId("page-number").textContent = "Page " + page + " of " + pages;
}

function sampleAnalytics(today, accepted) {
  const offsets = Array.from({ length: analyticsDays }, (_, index) => index);
  const dateAt = (offset) => toISO(addDays(fromISO(today), offset));
  const stayDays = offsets.map((offset) => {
    const date = dateAt(offset);
    return {
      date,
      checkins: accepted.filter(({ checkin }) => checkin === date).length,
      checkouts: accepted.filter(({ checkout }) => checkout === date).length,
    };
  });
  const properties = PROPERTIES.map(({ id }) => ({
    propertyId: id,
    roomNights: stayDays.reduce((total, { date }) => total + accepted.filter((booking) =>
      booking.property.id === id && booking.checkin <= date && date < booking.checkout).length, 0),
  }));
  return { stayDays, properties };
}

function sampleSummary() {
  const today = todayInPalawanISO();
  const upcomingEnd = toISO(addDays(fromISO(today), 3));
  const accepted = previewRecords.filter((booking) => !booking.deletedAt && booking.status === "confirmed");
  const pending = previewRecords.filter((booking) => !booking.deletedAt && booking.status === "pending");
  return {
    analytics: sampleAnalytics(today, accepted),
    upcomingCheckouts: accepted.filter(({ checkout }) => checkout >= today && checkout < upcomingEnd)
      .sort((left, right) => left.checkout.localeCompare(right.checkout) || left.reference.localeCompare(right.reference))
      .slice(0, overviewLimit),
    recentPending: pending.slice(-overviewLimit).reverse(),
  };
}

function samplePage(params) {
  const query = params.query?.toLowerCase() || "";
  const dateField = params.movement === "checkout" ? "checkout" : "checkin";
  const matching = previewRecords.filter((booking) =>
    (Boolean(booking.deletedAt) === (params.scope === "trash")) &&
    (params.scope !== "review" || booking.status === "pending") &&
    (params.scope !== "history" || booking.status !== "pending") &&
    (params.scope !== "schedule" || booking.status === "confirmed") &&
    (!params.status || booking.status === params.status) &&
    (!params.property || booking.property.id === params.property) &&
    (!params.date || booking[dateField] === params.date) &&
    [booking.reference, booking.guestName].some((value) => value.toLowerCase().includes(query)));
  const selectedPage = Math.min(params.page, Math.max(1, Math.ceil(matching.length / pageSize)));
  const start = (selectedPage - 1) * pageSize;
  matching.reverse();
  if (params.scope === "trash") matching.sort((a, b) => b.deletedAt - a.deletedAt);
  return { bookings: matching.slice(start, start + pageSize), page: selectedPage, pageSize, total: matching.length };
}

async function loadView() {
  loadController?.abort();
  const controller = new AbortController();
  loadController = controller;
  listError.textContent = "";
  empty.hidden = true;
  pager.hidden = true;
  previousPage.disabled = true;
  nextPage.disabled = true;
  list.replaceChildren();
  clearOverview();
  if (view === "rooms" || view === "featured") {
    refreshButton.disabled = false;
    syncStatus.textContent = "";
    return (view === "rooms" ? roomManagement : featuredPromoAdmin).open();
  }
  refreshButton.disabled = true;
  syncStatus.textContent = "Loading…";

  try {
    const params = { scope: view === "bookings" ? "all" : view, ...filters, ...(query && { query }), page, pageSize };
    const data = view === "overview"
      ? previewSession ? sampleSummary() : await request("/api/admin/bookings/summary", { signal: controller.signal })
      : previewSession ? samplePage(params) : await request("/api/admin/bookings/search", {
        method: "POST", body: params, signal: controller.signal,
      });
    if (controller.signal.aborted) return;
    if (view === "overview") renderSummary(data);
    else renderPage(data);
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error.status === 401) {
      signOut();
      loginError.textContent = "Session expired. Sign in again.";
    } else {
      listError.textContent = error.status === 429
        ? "Too many requests. Wait a minute and try again." : "Could not load bookings. Try again.";
    }
  } finally {
    if (loadController === controller) {
      refreshButton.disabled = false;
      syncStatus.textContent = "";
    }
  }
}

function readFilters() {
  return {
    ...(propertyFilter.value && { property: propertyFilter.value }),
    ...(view !== "review" && view !== "schedule" && statusFilter.value && { status: statusFilter.value }),
    ...(dateFilter.value && { date: dateFilter.value }),
    ...(view === "schedule" && { movement: movement.value }),
  };
}

function defaultFilters() {
  return view === "schedule" ? { date: todayInPalawanISO(), movement: "checkin" } : {};
}

function updateFilterSelection() {
  const defaults = defaultFilters();
  const active = Object.entries(filters).some(([field, value]) => value !== defaults[field]);
  filterButton.classList.toggle("has-filters", active);
  filterButton.setAttribute("aria-label", active ? "Filters (active)" : "Filters");
  scheduleSelection.hidden = view !== "schedule";
  if (!scheduleSelection.hidden) {
    const label = filters.movement === "checkout" ? "Check-outs" : "Check-ins";
    scheduleSelection.textContent = `${label} · ${formatDate(filters.date)}`;
  }
}

function showFilters() {
  propertyFilter.value = filters.property ?? "";
  statusFilter.value = filters.status ?? "";
  dateFilter.value = filters.date ?? "";
  movement.value = filters.movement ?? "checkin";
  filterButton.focus({ preventScroll: true });
  filterDialog.showModal();
}

function showAccountInformation() {
  accountMenu.open = false;
  byId("account-access").textContent = previewSession ? "Local preview" : "Staff";
  byId("preview-account-details").hidden = !previewSession;
  byId("preview-account-email").textContent = previewSession ? PREVIEW_ACCOUNT.email : "";
  accountToggle.focus({ preventScroll: true });
  accountDialog.showModal();
}

function dismissAccountMenu(event) {
  if (accountMenu.open && !accountMenu.contains(event.target)) accountMenu.open = false;
}

function loadFirstPage() {
  page = 1;
  loadView();
}

function applyFilters(selection) {
  filters = selection;
  filterDialog.close();
  updateFilterSelection();
  loadFirstPage();
}

function applySearch() {
  query = search.value.trim();
  loadFirstPage();
}

function locationView() {
  const hash = window.location.hash.slice(1).toLowerCase();
  if (Object.hasOwn(viewTitles, hash)) return hash;
  const name = new URLSearchParams(window.location.search).get("view");
  return Object.hasOwn(viewTitles, name) ? name : "overview";
}

function openView(nextView, focus = false, filterOverrides = {}) {
  accountMenu.open = false;
  if (filterDialog.open) filterDialog.close();
  if (confirmationDialog.open) finishBookingConfirmation();
  if (nextView !== "rooms") roomManagement.close();
  if (nextView !== "featured") featuredPromoAdmin.close();
  view = nextView;
  for (const notice of activeBookingNotices.values()) {
    notice.viewTrash.hidden = view === "trash" || notice.change !== "delete";
  }
  const title = byId("workspace-title");
  title.textContent = viewTitles[view];
  byId("overview-panel").hidden = view !== "overview";
  byId("list-panel").hidden = view === "overview" || view === "rooms" || view === "featured";
  byId("rooms-panel").hidden = view !== "rooms";
  byId("featured-panel").hidden = view !== "featured";
  byId("review-note").hidden = view !== "review";
  byId("status-filter").hidden = view === "review" || view === "schedule";
  statusFilter.options[1].disabled = view === "history";
  statusFilter.options[1].hidden = view === "history";
  byId("movement-filter").hidden = view !== "schedule";
  byId("date-label").textContent = view === "schedule" ? "Stay date" : "Check-in date";
  dateFilter.required = view === "schedule";
  for (const link of viewLinks) {
    const active = link.dataset.view === view;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  searchForm.reset();
  query = "";
  filters = { ...defaultFilters(), ...filterOverrides };
  updateFilterSelection();
  if (focus) title.focus();
  loadFirstPage();
}

function setAuthStep(step) {
  authStep = step;
  const credentials = step === "credentials";
  credentialsStep.hidden = !credentials;
  mfaStep.hidden = credentials;
  loginBack.hidden = credentials;
  loginSubmit.textContent = credentials ? "Continue" : "Verify access";
  loginNote.textContent = credentials ? "Sign in with your staff account." : "Enter your verification code.";
  loginError.textContent = "";
  (credentials ? emailInput : mfaInput).focus();
}

function hideSessionToast() {
  window.clearTimeout(sessionToastTimer);
  sessionToast.hidden = true;
  sessionToastMessage.textContent = "";
}

function showSuccessToast(message) {
  window.clearTimeout(sessionToastTimer);
  sessionToast.hidden = false;
  sessionToastMessage.textContent = message;
  sessionToastTimer = window.setTimeout(hideSessionToast, 4000);
}

function enterDashboard({ preview = false } = {}) {
  session++;
  previewSession = preview;
  if (preview) previewRecords = previewBookings();
  login.hidden = true;
  appShell.hidden = false;
  refreshButton.hidden = preview;
  byId("today-label").textContent = formatDate(todayInPalawanISO());
  const [year, month] = todayInPalawanISO().split("-").map(Number);
  trendPeriod.value = "day";
  trendMetric.value = "amountMinor";
  trendYear.max = trendYear.value = String(year);
  trendMonth.value = String(month);
  updateTrendInputs();
  openView(locationView(), true);
  showSuccessToast("You’re logged in.");
}

function setBookingBusy(reference, busy) {
  if (busy) updatingBookings.add(reference);
  else updatingBookings.delete(reference);
  for (const row of appShell.querySelectorAll("[data-booking-reference]")) {
    if (row.dataset.bookingReference !== reference) continue;
    for (const button of row.querySelectorAll(".booking-actions button")) button.disabled = busy;
  }
  const notice = activeBookingNotices.get(reference);
  if (notice) notice.undoButton.disabled = busy;
}

function removeBookingNotice(reference) {
  const notice = activeBookingNotices.get(reference);
  if (!notice) return;
  if (notice.element.contains(document.activeElement)) byId("workspace-title").focus({ preventScroll: true });
  notice.element.remove();
  activeBookingNotices.delete(reference);
  if (!activeBookingNotices.size) {
    window.clearInterval(noticeTimer);
    noticeTimer = undefined;
  }
}

function refreshBookingNotices() {
  const now = performance.now();
  for (const [reference, notice] of activeBookingNotices) {
    const remaining = notice.deadline - now;
    if (remaining <= 0) removeBookingNotice(reference);
    else if (notice.undo) {
      const text = `${Math.ceil(remaining / 1000)}s`;
      if (notice.countdown.textContent !== text) notice.countdown.textContent = text;
    }
  }
}

function showBookingNotice(change, result) {
  const { reference, revision, status } = result;
  removeBookingNotice(reference);
  const element = noticeTemplate.content.firstElementChild.cloneNode(true);
  const action = change === "delete" ? "restore" : change === "cancelled" ? "reopen" : null;
  const notice = {
    change, element, deadline: performance.now() + undoWindowMs,
    undo: action && validCount(revision) ? { reference, revision, status, action } : undefined,
    message: element.querySelector("[data-notice-message]"),
    undoButton: element.querySelector("[data-undo-booking]"),
    countdown: element.querySelector("[data-undo-countdown]"),
    viewTrash: element.querySelector("[data-view-trash]"),
  };
  notice.viewTrash.hidden = change !== "delete" || view === "trash";
  notice.undoButton.hidden = !notice.undo;
  notice.undoButton.disabled = updatingBookings.has(reference);
  notice.undoButton.setAttribute("aria-label", `Undo change to booking ${reference}`);
  element.querySelector("[data-notice-reference]").textContent = reference;
  notice.undoButton.addEventListener("click", () => {
    if (!notice.undo || activeBookingNotices.get(reference) !== notice) return;
    if (performance.now() >= notice.deadline) removeBookingNotice(reference);
    else updateBooking(notice.undo, notice.undo.action);
  });
  element.querySelector("[data-dismiss-notice]").addEventListener("click", () => removeBookingNotice(reference));
  activeBookingNotices.set(reference, notice);
  noticeList.append(element);
  notice.message.textContent = bookingNotices[change];
  refreshBookingNotices();
  noticeTimer ??= window.setInterval(refreshBookingNotices, 100);
}

function changePreviewBooking({ reference, revision }, change) {
  const booking = previewRecords.find((record) => record.reference === reference);
  const invalid = !booking || revision !== booking.revision || (change === "restore" ? !booking.deletedAt : booking.deletedAt) ||
    (change === "reopen" && booking.status !== "cancelled") || (change === "confirmed" && booking.status !== "pending") ||
    (change === "cancelled" && booking.status === "cancelled");
  if (invalid) throw new Error("This booking changed. Refresh the list and try again.");

  const reservesRoom = change === "confirmed" || (change === "restore" && booking.status === "confirmed");
  if (reservesRoom && previewRecords.some((other) => other.reference !== reference && !other.deletedAt &&
      other.status === "confirmed" && other.property.id === booking.property.id && other.room.name === booking.room.name &&
      other.checkin < booking.checkout && other.checkout > booking.checkin)) {
    throw new Error("This room is no longer available for those dates.");
  }

  if (change === "delete") booking.deletedAt = Date.now();
  else if (change === "restore") booking.deletedAt = null;
  else booking.status = change === "reopen" ? "pending" : change;
  booking.revision++;
  return { reference, status: booking.status, revision: booking.revision };
}

function confirmBookingChange(booking, change) {
  if (resolveBookingConfirmation) return Promise.resolve(false);
  const { title, description, button } = bookingConfirmations[change];
  const releasesRoom = booking.status === "confirmed" && change !== "confirmed";
  byId("booking-confirmation-title").textContent = title;
  byId("booking-confirmation-target").textContent = [booking.guestName, booking.reference].filter(Boolean).join(" · ");
  byId("booking-confirmation-description").textContent = releasesRoom
    ? `This releases the room held by this booking. ${description}` : description;
  confirmBookingButton.textContent = button;
  byId("booking-confirmation-back").textContent = change === "confirmed" ? "Close" : "Go back";
  confirmBookingButton.classList.toggle("admin-button-primary", change === "confirmed");
  confirmBookingButton.classList.toggle("admin-button-danger", change !== "confirmed");
  confirmationDialog.showModal();
  return new Promise((resolve) => { resolveBookingConfirmation = resolve; });
}

function finishBookingConfirmation(confirmed = false) {
  const resolve = resolveBookingConfirmation;
  resolveBookingConfirmation = undefined;
  if (confirmationDialog.open) confirmationDialog.close();
  resolve?.(confirmed);
}

async function updateBooking(booking, change) {
  const reference = booking.reference;
  if (updatingBookings.has(reference)) return;
  const activeSession = session;
  const startedOnOverview = view === "overview";
  if (Object.hasOwn(bookingConfirmations, change) && !await confirmBookingChange(booking, change)) return;
  if (session !== activeSession || updatingBookings.has(reference)) return;
  setBookingBusy(reference, true);
  listError.textContent = "";
  if (startedOnOverview) pendingFeedback.textContent = "";
  let savedResult;
  try {
    const body = Object.hasOwn(statuses, change) ? { status: change } : { action: change };
    if (validCount(booking.revision)) body.revision = booking.revision;
    else if (body.action) throw new Error("Refresh the list before changing this booking.");
    const result = previewSession ? changePreviewBooking(booking, change)
      : await request("/api/admin/bookings/" + encodeURIComponent(reference) + "/status", {
        method: "PATCH", body,
      });
    const expectedStatus = { confirmed: "confirmed", cancelled: "cancelled", reopen: "pending" }[change] ?? booking.status;
    if (result.reference !== reference || result.status !== expectedStatus) {
      throw new Error("The booking update could not be verified. Refresh the list and try again.");
    }
    savedResult = result;
  } catch (error) {
    if (session !== activeSession) return;
    if (error.status === 401) {
      signOut();
      loginError.textContent = "Session expired. Sign in again.";
    } else {
      listError.textContent = error.status === 429 ? "Too many updates. Wait a minute and try again." : error.message;
      const notice = activeBookingNotices.get(reference);
      if (notice) notice.message.textContent = listError.textContent;
    }
  } finally {
    if (session === activeSession) setBookingBusy(reference, false);
  }

  if (!savedResult || session !== activeSession) return;
  if (Object.hasOwn(bookingNotices, change)) showBookingNotice(change, savedResult);
  else removeBookingNotice(reference);
  await loadView();
  if (session === activeSession && change === "confirmed" && startedOnOverview && !pendingCard.hidden) {
    pendingFeedback.textContent = "Booking accepted.";
  }
}

function signOut() {
  hideSessionToast();
  roomManagement.close();
  featuredPromoAdmin.close();
  session++;
  loadController?.abort();
  loadController = undefined;
  updatingBookings.clear();
  for (const reference of activeBookingNotices.keys()) removeBookingNotice(reference);
  adminToken = "";
  previewRecords = [];
  previewSession = false;
  accountMenu.open = false;
  finishBookingConfirmation();
  for (const dialog of dialogs) {
    if (dialog.open) dialog.close();
  }
  appShell.hidden = true;
  login.hidden = false;
  loginForm.reset();
  searchForm.reset();
  filterForm.reset();
  query = "";
  filters = {};
  listError.textContent = "";
  syncStatus.textContent = "";
  list.replaceChildren();
  clearOverview();
  setAuthStep("credentials");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginSubmit.disabled = true;
  try {
    if (authStep === "credentials") {
      const email = emailInput.value.trim().toLowerCase();
      const password = passwordInput.value;
      if (!email || !password) { loginError.textContent = "Enter your email and password."; return; }
      if (isLocalPreview) {
        if (email !== PREVIEW_ACCOUNT.email || password !== PREVIEW_ACCOUNT.password) {
          loginError.textContent = "Use the local preview account provided for this UI review.";
          return;
        }
        previewNote.hidden = false;
        setAuthStep("mfa");
        return;
      }
      loginError.textContent = "Staff authentication is not connected yet.";
      return;
    }

    if (!/^\d{6}$/.test(mfaInput.value)) {
      loginError.textContent = "Enter the six-digit verification code.";
      return;
    }
    if (isLocalPreview && mfaInput.value === PREVIEW_ACCOUNT.mfa) {
      enterDashboard({ preview: true });
    } else {
      loginError.textContent = "The verification code is not valid.";
    }
  } finally {
    loginSubmit.disabled = false;
  }
});

function followView(event) {
  const link = event.target.closest("a[href^='#']");
  const nextView = link?.hash.slice(1);
  if (!nextView || !Object.hasOwn(viewTitles, nextView) ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (window.location.hash !== link.hash) window.history.pushState(null, "", link.hash);
  if (nextView !== view) {
    const { movement, date } = link.dataset;
    const filterOverrides = nextView === "schedule" && movement === "checkout" ? { movement, ...(date && { date }) } : {};
    openView(nextView, true, filterOverrides);
  }
}

loginBack.addEventListener("click", () => setAuthStep("credentials"));
trendPeriod.addEventListener("change", updateTrendInputs);
trendYear.addEventListener("change", updateTrendInputs);
trendFilters.addEventListener("submit", (event) => {
  event.preventDefault();
  updateTrendInputs();
  loadTrend();
});
trendMetric.addEventListener("change", redrawTrend);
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
refreshButton.addEventListener("click", loadView);
byId("open-account-info").addEventListener("click", showAccountInformation);
document.addEventListener("click", dismissAccountMenu);
document.addEventListener("focusin", dismissAccountMenu);
accountMenu.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !accountMenu.open) return;
  event.preventDefault();
  accountMenu.open = false;
  accountToggle.focus();
});
logoutButton.addEventListener("click", () => {
  signOut();
  showSuccessToast("You’re logged out.");
});
appShell.addEventListener("click", followView);
window.addEventListener("hashchange", () => {
  if (!appShell.hidden && locationView() !== view) openView(locationView(), true);
});
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  applySearch();
});
search.addEventListener("input", () => {
  if (query && !search.value) applySearch();
});
filterButton.addEventListener("click", showFilters);
byId("close-filters").addEventListener("click", () => filterDialog.close());
confirmationDialog.addEventListener("submit", (event) => {
  event.preventDefault();
  finishBookingConfirmation(event.submitter?.value === "confirm");
});
confirmationDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  finishBookingConfirmation();
});
confirmationDialog.addEventListener("click", (event) => {
  if (event.target === confirmationDialog) finishBookingConfirmation();
});
for (const dialog of dialogs) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}
filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!filterForm.reportValidity()) return;
  applyFilters(readFilters());
});
byId("clear-filters").addEventListener("click", () => applyFilters(defaultFilters()));
previousPage.addEventListener("click", () => {
  if (pager.hidden || previousPage.disabled) return;
  page--;
  loadView();
});
nextPage.addEventListener("click", () => {
  if (pager.hidden || nextPage.disabled) return;
  page++;
  loadView();
});

if (isLocalPreview) {
  previewNote.hidden = false;
  openPreview.hidden = false;
  openPreview.addEventListener("click", () => enterDashboard({ preview: true }));
}
