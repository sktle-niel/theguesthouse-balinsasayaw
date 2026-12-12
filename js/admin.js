import { API_BASE } from "./lib/siteConfig.js?v=20261211.1";
import { fromISO, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { PROPERTIES } from "./lib/catalog.js?v=20261212.10";
import { initRoomManagement } from "./components/roomManagement.js?v=20261212.10";
import { initFeaturedPromoAdmin } from "./components/featuredPromoAdmin.js?v=20261212.10";
import { initPaymentGatewayAdmin } from "./components/paymentGatewayAdmin.js?v=20261211.25";
import { initStayTimesAdmin } from "./components/stayTimesAdmin.js?v=20261212.10";
import { initAdminModalPickers } from "./components/adminModalPickers.js?v=20261211.10";
import { initAdminBookingTrend } from "./components/adminBookingTrend.js?v=20261211.10";
import { createElement as create } from "./lib/dom.js?v=20261210.1";
import { initAdminAccount } from "./components/adminAccount.js?v=20261212.6";
import { createBookingRowRenderer } from "./components/adminBookingRows.js?v=20261212.8";
import { initAdminBookingReceipt } from "./components/adminBookingReceipt.js?v=20261211.17";
import { setSkeletonLoading, trackSkeletonImages } from "./lib/skeleton.js?v=20261210.2";

trackSkeletonImages();

const byId = (id) => document.getElementById(id);
const isPendingView = (name) => name === "bookings" || name === "review";
const hasStatusFilter = (name) => !isPendingView(name) && name !== "schedule";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionTiming = { duration: 160, easing: "ease-out" };
const pageSize = 10;
const overviewLimit = 5;
const analyticsDays = 7;
const bookingRefreshMs = 15_000;
const viewTitles = {
  overview: "Booking overview",
  bookings: "Bookings",
  review: "Pending review",
  schedule: "Stay schedule",
  history: "Booking history",
  trash: "Trash",
  rooms: "Room management",
  featured: "Featured promos",
  payment: "Payment Gateway",
};
const bookingNotices = {
  cancelled: "Booking declined.",
  restore: "Booking restored from Trash.", reopen: "Booking returned to Pending.",
};
const bookingConfirmations = {
  confirmed: { title: "Accept booking?", description: "Verify the guest’s payment before accepting this booking.", button: "Accept booking" },
  cancelled: { title: "Decline booking?", description: "You’ll have 30 seconds to undo this change.", button: "Decline booking" },
};
const undoWindowMs = 30_000;
const shortDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" });
const monthAndDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const countFormat = new Intl.NumberFormat("en-PH");
const appShell = byId("admin-app");
const workspace = byId("admin-content");
const sidebar = byId("admin-sidebar");
const sidebarToggle = byId("sidebar-toggle");
const sessionToast = byId("session-toast");
const sessionToastMessage = byId("session-toast-message");
const sessionToastAction = byId("session-toast-action");
const list = byId("booking-list");
const listLoading = byId("booking-list-loading");
const empty = byId("empty-state");
const listError = byId("list-error");
const noticeList = byId("booking-notice-list");
const noticeTemplate = byId("booking-notice-template");
const trashToolbar = byId("booking-trash-toolbar");
const emptyTrashButton = byId("empty-booking-trash");
const emptyTrashDialog = byId("empty-booking-trash-dialog");
const analyticsPanel = byId("booking-analytics");
const overviewLoading = byId("overview-loading");
const stayForecast = byId("stay-forecast");
const overviewActivity = byId("overview-activity");
const upcomingCheckoutsList = byId("upcoming-checkouts");
const pendingCard = byId("overview-pending");
const recentPendingList = byId("recent-pending");
const syncStatus = byId("sync-status");
const refreshButton = byId("refresh-button");
const refreshIcon = refreshButton.querySelector("svg");
const searchForm = byId("booking-search-form");
const filterButton = byId("open-filters");
const filterDialog = byId("booking-filter-dialog");
const filterError = byId("booking-filter-error");
const confirmationDialog = byId("booking-confirmation");
const confirmBookingButton = byId("confirm-booking-change");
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
const viewLinks = [...document.querySelectorAll("[data-view][href]:not([hidden])")];
const updatingBookings = new Set();
const activeBookingNotices = new Map();
const seenRecentBookings = new Set();
const displayedRecentBookings = new Set();
const bookingExits = new Set();

// The dashboard has one administrator account, so every view is available after sign-in.
let signedIn = false;
let view = "overview";
let filters = {};
let query = "";
let page = 1;
let loadController;
let backgroundRefresh;
let bookingRefreshTimer;
let overviewConfirmedCount;
let session = 0;
let sessionToastTimer;
// The optional action (such as Undo) offered by the toast on screen.
let sessionToastHandler = null;
let noticeTimer;
let resolveBookingConfirmation;
let viewAnimation;
let refreshAnimation;
let toastMessageAnimation;
let emptyingTrash = false;
let trashCanBeEmptied = false;

const account = initAdminAccount({
  apiBase: API_BASE, onSignedIn: openDashboard, onSignedOut: closeDashboard, notify: showSuccessToast,
});
const request = account.request;
const bookingReceipt = initAdminBookingReceipt({ request, onExpired: account.expire });
const bookingRows = createBookingRowRenderer({
  formatDate,
  isUpdating: (reference) => updatingBookings.has(reference),
  onChange: updateBooking,
  onReceipt: bookingReceipt.open,
});
const catalogAdminOptions = {
  request, apiBase: API_BASE,
  notify: showSuccessToast,
  onExpired: account.expire,
};
initStayTimesAdmin(catalogAdminOptions);
const settingsViews = {
  rooms: initRoomManagement(catalogAdminOptions),
  featured: initFeaturedPromoAdmin(catalogAdminOptions),
  payment: initPaymentGatewayAdmin(catalogAdminOptions),
};
const trend = initAdminBookingTrend({
  onExpired: catalogAdminOptions.onExpired,
  loadData({ period, year, month }, signal) {
    const query = new URLSearchParams({ period, year, ...(period === "day" && { month }) });
    return request(`/api/admin/bookings/trend?${query}`, { signal });
  },
});
const dialogs = [filterDialog, trend.dialog, emptyTrashDialog];

for (const property of PROPERTIES) propertyFilter.add(new Option(property.shortName, property.id));
const filterPickers = initAdminModalPickers(filterDialog);
function formatDate(value) {
  const date = typeof value === "string" && fromISO(value);
  return date ? shortDate.format(date) : "—";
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
  overviewConfirmedCount = undefined;
  pendingCard.hidden = true;
  analyticsPanel.hidden = true;
  setSkeletonLoading(analyticsPanel, overviewLoading, false);
  trend.clear();
  stayForecast.replaceChildren();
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

function renderAnalytics({ stayDays } = {}) {
  if (!validAnalyticsDays(stayDays, ["checkins", "checkouts"])) {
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

  analyticsPanel.hidden = false;
}

function renderSummary({ analytics, confirmed, upcomingCheckouts, recentPending }, preserve, background) {
  if (![upcomingCheckouts, recentPending].every((bookings) => Array.isArray(bookings) && bookings.length <= overviewLimit)) {
    throw new Error("Invalid booking summary.");
  }
  renderAnalytics(analytics);
  renderOverviewBookings(upcomingCheckoutsList, byId("upcoming-checkouts-empty"), upcomingCheckouts, "checkout");
  const pending = recentPending.filter((booking) => booking?.status === "pending");
  bookingRows.reconcile(recentPendingList, pending.map((booking) => bookingRows.render(booking, { view: "overview", allowActions: true })));
  byId("recent-pending-empty").hidden = pending.length > 0;
  pendingCard.hidden = false;
  byId("upcoming-schedule").dataset.date = upcomingCheckouts[0]?.checkout ?? "";
  overviewActivity.hidden = false;
  if (!background || confirmed !== overviewConfirmedCount) trend.load(preserve);
  overviewConfirmedCount = confirmed;
}

function renderPage(data) {
  if (!Array.isArray(data.bookings) || data.pageSize !== pageSize ||
      !Number.isSafeInteger(data.total) || data.total < 0 || !Number.isSafeInteger(data.page) || data.page < 1 ||
      data.bookings.length > pageSize) throw new Error("Invalid booking page.");
  page = data.page;
  const pages = Math.max(1, Math.ceil(data.total / pageSize));
  if (page > pages) throw new Error("Invalid booking page.");
  const actions = isPendingView(view);
  bookingRows.reconcile(list, data.bookings.map((booking) => {
    const { recent, reference } = booking;
    const isNew = actions && recent === true && typeof reference === "string" && !seenRecentBookings.has(reference);
    if (isNew) displayedRecentBookings.add(reference);
    return bookingRows.render(booking, { view, allowActions: actions, isNew });
  }));
  empty.textContent = view === "trash" && !query && !Object.keys(filters).length ? "Trash is empty." : "No matching bookings.";
  empty.hidden = data.bookings.length > 0;
  pager.hidden = pages <= 1;
  previousPage.disabled = page <= 1;
  nextPage.disabled = page >= pages;
  byId("page-number").textContent = "Page " + page + " of " + pages;
  if (view === "trash") {
    trashCanBeEmptied = data.total > 0 || Boolean(query) || Object.keys(filters).length > 0;
    emptyTrashButton.disabled = emptyingTrash || !trashCanBeEmptied;
  }
}

function scheduleBookingRefresh(delay = bookingRefreshMs) {
  window.clearTimeout(bookingRefreshTimer);
  if (!signedIn || document.hidden || (view !== "overview" && !isPendingView(view))) return;
  bookingRefreshTimer = window.setTimeout(() => {
    if (document.hidden) return;
    if (loadController || updatingBookings.size || document.querySelector("dialog[open]")) {
      scheduleBookingRefresh();
      return;
    }
    void loadView({ preserve: true, background: true });
  }, delay);
}

function pauseBookingRefresh() {
  window.clearTimeout(bookingRefreshTimer);
  backgroundRefresh?.abort();
}

async function loadView({ background = false, preserve = false } = {}) {
  window.clearTimeout(bookingRefreshTimer);
  loadController?.abort();
  loadController = undefined;
  if (!background) listError.textContent = "";
  if (!preserve) {
    empty.hidden = true;
    pager.hidden = true;
    previousPage.disabled = true;
    nextPage.disabled = true;
    trashCanBeEmptied = false;
    emptyTrashButton.disabled = true;
    list.replaceChildren();
    setSkeletonLoading(list, listLoading, false);
    clearOverview();
  }
  if (Object.hasOwn(settingsViews, view)) {
    refreshButton.disabled = false;
    syncStatus.textContent = "";
    return settingsViews[view].open();
  }
  const controller = new AbortController();
  loadController = controller;
  if (background) backgroundRefresh = controller;
  const overview = view === "overview";
  const region = overview ? analyticsPanel : list;
  const skeleton = overview ? overviewLoading : listLoading;
  let nextRefresh = bookingRefreshMs;
  if (!background) {
    refreshButton.disabled = true;
    syncStatus.textContent = "Loading…";
    const hasContent = overview ? !analyticsPanel.hidden : list.childElementCount > 0 || !empty.hidden;
    setSkeletonLoading(region, skeleton, true, hasContent);
  }

  try {
    const params = { scope: isPendingView(view) ? "review" : view, ...filters, ...(query && { query }), page, pageSize };
    const data = overview
      ? await request("/api/admin/bookings/summary", { signal: controller.signal })
      : await request("/api/admin/bookings/search", {
        method: "POST", body: params, signal: controller.signal,
      });
    if (preserve && bookingExits.size) await Promise.all(bookingExits);
    if (controller.signal.aborted || (background && updatingBookings.size)) return;
    if (overview) renderSummary(data, preserve, background);
    else renderPage(data);
    return true;
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error.status === 401) {
      account.expire();
    } else if (!background) {
      listError.textContent = error.status === 429
        ? "Too many requests. Wait a minute and try again." : "Could not load bookings. Try again.";
    }
    if (error.status === 429) nextRefresh = 60_000;
    return false;
  } finally {
    if (backgroundRefresh === controller) backgroundRefresh = undefined;
    if (loadController === controller) {
      loadController = undefined;
      if (!background) {
        setSkeletonLoading(region, skeleton, false);
        refreshButton.disabled = false;
        syncStatus.textContent = "";
      }
      scheduleBookingRefresh(nextRefresh);
    }
  }
}

function readFilters() {
  return {
    ...(propertyFilter.value && { property: propertyFilter.value }),
    ...(hasStatusFilter(view) && statusFilter.value && { status: statusFilter.value }),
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
  filterError.textContent = "";
  filterPickers.refresh();
  filterButton.focus({ preventScroll: true });
  filterDialog.showModal();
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

// Each dashboard view has its own address; /admin is the overview. The server serves
// admin.html for exactly these paths and returns 404 for any other /admin/... address.
const viewPaths = {
  overview: "/admin", bookings: "/admin/bookings", schedule: "/admin/schedule", history: "/admin/history",
  trash: "/admin/trash", rooms: "/admin/rooms", featured: "/admin/promos", payment: "/admin/payments",
};
const pathViews = new Map(Object.entries(viewPaths).map(([name, path]) => [path, name]));

function viewForPath(pathname) {
  return pathViews.get(pathname.replace(/\/+$/, "").toLowerCase());
}

function locationView() {
  const fromPath = viewForPath(window.location.pathname);
  if (fromPath && fromPath !== "overview") return fromPath;
  // Earlier releases linked views as /admin#schedule or /admin?view=schedule; keep those bookmarks working.
  const legacy = (window.location.hash.slice(1) || new URLSearchParams(window.location.search).get("view") || "").toLowerCase();
  if (legacy === "review") return "bookings";
  return Object.hasOwn(viewPaths, legacy) ? legacy : "overview";
}

/** Shows the clean address for a view; legacy hashes and queries are dropped. */
function showViewLocation(name, push = false) {
  const path = viewPaths[name] ?? viewPaths.overview;
  if (window.location.pathname === path && !window.location.search && !window.location.hash) return;
  window.history[push ? "pushState" : "replaceState"](null, "", path);
}

function openView(nextView, focus = false, filterOverrides = {}) {
  if (nextView === "review") nextView = "bookings";
  account.closeMenu();
  bookingReceipt.close();
  if (filterDialog.open) filterDialog.close();
  if (trend.dialog.open) trend.dialog.close();
  if (confirmationDialog.open) finishBookingConfirmation();
  if (emptyTrashDialog.open) emptyTrashDialog.close();
  for (const [name, settings] of Object.entries(settingsViews)) {
    if (name !== nextView) settings.close();
    byId(name + "-panel").hidden = name !== nextView;
  }
  if (nextView !== view) {
    // Keep dots visible until staff leaves the view, then clear only the bookings shown there.
    for (const reference of displayedRecentBookings) seenRecentBookings.add(reference);
    displayedRecentBookings.clear();
    viewAnimation?.cancel();
    if (!reducedMotion.matches) {
      viewAnimation = workspace.animate([{ opacity: .72, translate: "0 4px" }, { opacity: 1, translate: "0 0" }], motionTiming);
    }
  }
  view = nextView;
  const title = byId("workspace-title");
  title.textContent = viewTitles[view];
  byId("overview-panel").hidden = view !== "overview";
  if (view !== "overview") trend.closeControls();
  byId("list-panel").hidden = view === "overview" || Object.hasOwn(settingsViews, view);
  byId("review-note").hidden = view !== "review";
  trashToolbar.hidden = view !== "trash";
  byId("status-filter").hidden = !hasStatusFilter(view);
  statusFilter.options[1].disabled = view === "history";
  statusFilter.options[1].hidden = view === "history";
  byId("movement-filter").hidden = view !== "schedule";
  byId("date-label").textContent = view === "schedule" ? "Stay date" : "Check-in date";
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

function hideSessionToast() {
  window.clearTimeout(sessionToastTimer);
  sessionToast.hidden = true;
  sessionToastAction.hidden = true;
  sessionToastHandler = null;
}

/** Shows a success message, optionally with one action such as `{ label: "Undo", run }`. */
function showSuccessToast(message, action) {
  window.clearTimeout(sessionToastTimer);
  const replacing = !sessionToast.hidden;
  sessionToast.hidden = false;
  sessionToastMessage.textContent = message;
  toastMessageAnimation?.cancel();
  if (replacing && !reducedMotion.matches) {
    toastMessageAnimation = sessionToastMessage.animate([{ opacity: .4 }, { opacity: 1 }], motionTiming);
  }
  sessionToastHandler = action ?? null;
  sessionToastAction.hidden = !action;
  if (action) sessionToastAction.textContent = action.label;
  // An action needs longer on screen so the owner can reach it.
  sessionToastTimer = window.setTimeout(hideSessionToast, action ? 10_000 : 4000);
}

sessionToastAction.addEventListener("click", () => {
  const handler = sessionToastHandler;
  hideSessionToast();
  handler?.run();
});

function openDashboard() {
  signedIn = true;
  session++;
  appShell.hidden = false;
  refreshButton.hidden = false;
  byId("today-label").textContent = formatDate(todayInPalawanISO());
  trend.reset();
  const initialView = locationView();
  showViewLocation(initialView);
  openView(initialView, true);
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

function removeBookingNotice(reference, animate = true) {
  const notice = activeBookingNotices.get(reference);
  if (!notice) return;
  if (notice.element.contains(document.activeElement)) byId("workspace-title").focus({ preventScroll: true });
  activeBookingNotices.delete(reference);
  if (!activeBookingNotices.size) {
    window.clearInterval(noticeTimer);
    noticeTimer = undefined;
  }
  if (!animate || reducedMotion.matches) {
    notice.element.remove();
    return;
  }
  notice.element.inert = true;
  notice.element.classList.add("is-closing");
  const transitions = notice.element.getAnimations().map((animation) => animation.finished);
  Promise.allSettled(transitions).then(() => notice.element.remove());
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
  removeBookingNotice(reference, false);
  const element = noticeTemplate.content.firstElementChild.cloneNode(true);
  const notice = {
    element, deadline: performance.now() + undoWindowMs,
    undo: change === "cancelled" && validCount(revision) ? { reference, revision, status } : undefined,
    message: element.querySelector("[data-notice-message]"),
    undoButton: element.querySelector("[data-undo-booking]"),
    countdown: element.querySelector("[data-undo-countdown]"),
  };
  notice.undoButton.hidden = !notice.undo;
  notice.undoButton.disabled = updatingBookings.has(reference);
  notice.undoButton.setAttribute("aria-label", `Undo change to booking ${reference}`);
  element.querySelector("[data-notice-reference]").textContent = reference;
  notice.undoButton.addEventListener("click", () => {
    if (!notice.undo || activeBookingNotices.get(reference) !== notice) return;
    if (performance.now() >= notice.deadline) removeBookingNotice(reference);
    else updateBooking(notice.undo, "reopen");
  });
  element.querySelector("[data-dismiss-notice]").addEventListener("click", () => removeBookingNotice(reference));
  activeBookingNotices.set(reference, notice);
  noticeList.append(element);
  notice.message.textContent = bookingNotices[change];
  refreshBookingNotices();
  noticeTimer ??= window.setInterval(refreshBookingNotices, 100);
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

function removeResolvedBookingRow(row) {
  if (reducedMotion.matches) {
    row.remove();
    return;
  }
  row.inert = true;
  const animation = row.animate([
    { opacity: 1, translate: "0 0" },
    { opacity: 0, translate: "-18px 0" },
  ], { ...motionTiming, fill: "forwards" });
  const finished = animation.finished.catch(() => {}).then(() => {
    row.remove();
    bookingExits.delete(finished);
  });
  bookingExits.add(finished);
  return finished;
}

function applySavedBookingChange(change, result) {
  const container = view === "overview" ? recentPendingList : list;
  const row = [...container.children].find((item) => item.dataset.bookingReference === result.reference);
  if (!row) return;
  const { status } = result;
  const matchesScope = {
    overview: status === "pending", review: status === "pending", history: status !== "pending",
    schedule: status === "confirmed", bookings: status === "pending", trash: false,
  };
  if (!matchesScope[view] || (filters.status && status !== filters.status)) {
    if ((isPendingView(view) || view === "overview") && (change === "confirmed" || change === "cancelled")) {
      return removeResolvedBookingRow(row);
    }
    row.remove();
  } else {
    const booking = { ...bookingRows.dataFor(row), status, revision: result.revision };
    const allowActions = view === "overview" || isPendingView(view);
    row.replaceWith(bookingRows.render(booking, { view, allowActions, isNew: row.classList.contains("is-new") }));
  }
}

async function updateBooking(booking, change) {
  const reference = booking.reference;
  if (updatingBookings.has(reference)) return;
  const activeSession = session;
  if (Object.hasOwn(bookingConfirmations, change) && !await confirmBookingChange(booking, change)) return;
  if (session !== activeSession || updatingBookings.has(reference)) return;
  setBookingBusy(reference, true);
  listError.textContent = "";
  let savedResult;
  try {
    const body = change === "confirmed" || change === "cancelled" ? { status: change } : { action: change };
    if (validCount(booking.revision)) body.revision = booking.revision;
    else if (body.action) throw new Error("Refresh the list before changing this booking.");
    const result = await request("/api/admin/bookings/" + encodeURIComponent(reference) + "/status", {
      method: "PATCH", body,
    });
    const expectedStatus = { confirmed: "confirmed", cancelled: "cancelled", reopen: "pending" }[change] ?? booking.status;
    if (result.reference !== reference || result.status !== expectedStatus || !validCount(result.revision)) {
      throw new Error("The booking update could not be verified. Refresh the list and try again.");
    }
    savedResult = result;
  } catch (error) {
    if (session !== activeSession) return;
    if (error.status === 401) {
      account.expire();
    } else {
      listError.textContent = error.status === 429 ? "Too many updates. Wait a minute and try again." : error.message;
      const notice = activeBookingNotices.get(reference);
      if (notice) notice.message.textContent = listError.textContent;
    }
  } finally {
    if (session === activeSession) setBookingBusy(reference, false);
  }

  if (!savedResult || session !== activeSession) return;
  const updatedView = view;
  if (!Object.hasOwn(settingsViews, view)) loadController?.abort();
  await applySavedBookingChange(change, savedResult);
  if (session !== activeSession) return;
  if (Object.hasOwn(bookingNotices, change)) showBookingNotice(change, savedResult);
  else removeBookingNotice(reference);
  if (change === "confirmed") showSuccessToast("Booking accepted.");
  if (view === updatedView && !Object.hasOwn(settingsViews, view)) await loadView({ preserve: true });
}

async function emptyBookingTrash() {
  if (emptyingTrash || view !== "trash") return;
  const activeSession = session;
  emptyingTrash = true;
  emptyTrashButton.disabled = true;
  listError.textContent = "";
  try {
    const { deleted } = await request("/api/admin/bookings/trash/empty", { method: "POST", body: { confirm: true } });
    if (!validCount(deleted)) throw new Error("Could not verify that Trash was emptied. Refresh to check.");
    if (session !== activeSession) return;
    showSuccessToast(deleted ? "Booking Trash emptied." : "Booking Trash is already empty.");
    if (view === "trash") {
      renderPage({ bookings: [], page: 1, pageSize, total: 0 });
      await loadView({ preserve: true });
    }
  } catch (error) {
    if (session !== activeSession) return;
    if (error.status === 401) {
      account.expire();
    } else if (view === "trash") {
      listError.textContent = error.status === 429 ? "Too many updates. Wait a minute and try again." : error.message;
    }
  } finally {
    if (session === activeSession) {
      emptyingTrash = false;
      if (view === "trash") emptyTrashButton.disabled = !trashCanBeEmptied;
    }
  }
}

function closeDashboard() {
  signedIn = false;
  pauseBookingRefresh();
  bookingReceipt.close();
  trend.closeControls();
  hideSessionToast();
  for (const settings of Object.values(settingsViews)) settings.close();
  session++;
  loadController?.abort();
  loadController = undefined;
  updatingBookings.clear();
  emptyingTrash = false;
  seenRecentBookings.clear();
  displayedRecentBookings.clear();
  for (const reference of activeBookingNotices.keys()) removeBookingNotice(reference, false);
  finishBookingConfirmation();
  for (const dialog of dialogs) {
    if (dialog.open) dialog.close();
  }
  appShell.hidden = true;
  searchForm.reset();
  filterForm.reset();
  query = "";
  filters = {};
  listError.textContent = "";
  syncStatus.textContent = "";
  list.replaceChildren();
  setSkeletonLoading(list, listLoading, false);
  clearOverview();
}

function followView(event) {
  // Only path links name a view; "#change-email" and similar open dialogs and resolve to the current path.
  const link = event.target.closest("a[href^='/']");
  const nextView = link && link.origin === window.location.origin ? viewForPath(link.pathname) : undefined;
  // Modified clicks keep the browser default, so a view can open in a new tab.
  if (!nextView || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  showViewLocation(nextView, true);
  if (nextView !== view) {
    const { movement, date } = link.dataset;
    const filterOverrides = nextView === "schedule" && movement === "checkout" ? { movement, ...(date && { date }) } : {};
    openView(nextView, true, filterOverrides);
  }
}

refreshButton.addEventListener("click", async () => {
  refreshAnimation?.cancel();
  if (!reducedMotion.matches) {
    refreshAnimation = refreshIcon.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 420, easing: "ease-out" });
  }
  // Views resolve true after a completed reload; failures already show their inline error.
  const refreshedView = view;
  if (await loadView({ preserve: true }) === true && view === refreshedView) {
    showSuccessToast(`${viewTitles[refreshedView]} refreshed.`);
  }
});
emptyTrashButton.addEventListener("click", () => {
  emptyTrashDialog.returnValue = "";
  emptyTrashDialog.showModal();
});
emptyTrashDialog.addEventListener("close", () => {
  if (emptyTrashDialog.returnValue === "empty") void emptyBookingTrash();
});
sidebarToggle.addEventListener("click", () => {
  sidebar.hidden = !sidebar.hidden;
  sidebar.inert = sidebar.hidden;
  const label = sidebar.hidden ? "Expand sidebar" : "Collapse sidebar";
  sidebarToggle.setAttribute("aria-expanded", String(!sidebar.hidden));
  sidebarToggle.setAttribute("aria-label", label);
  sidebarToggle.title = label;
  trend.redraw();
});
appShell.addEventListener("transitionend", (event) => {
  if (event.target === appShell && event.propertyName === "grid-template-columns") trend.redraw();
});
appShell.addEventListener("click", followView);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseBookingRefresh();
  else scheduleBookingRefresh(0);
});
window.addEventListener("pagehide", pauseBookingRefresh);
window.addEventListener("popstate", () => {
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
  if (view === "schedule" && !dateFilter.value) {
    filterError.textContent = "Select a stay date.";
    filterPickers.focusDate();
    return;
  }
  applyFilters(readFilters());
});
filterForm.addEventListener("change", () => { filterError.textContent = ""; });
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

account.start();
