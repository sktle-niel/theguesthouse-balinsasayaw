import { API_BASE, isLocalPreview } from "./lib/siteConfig.js?v=20261207.21";

// The static preview serves the page on 8787; staff API calls use the local
// backend on 3000 during development and the deployed API in production.
const apiBase = (isLocalPreview ? "http://127.0.0.1:3000" : API_BASE).replace(/\/$/, "");
const login = document.querySelector("#admin-login");
const appShell = document.querySelector("#admin-app");
const content = document.querySelector("#admin-content");
const loginForm = document.querySelector("#login-form");
const emailInput = document.querySelector("#admin-email");
const passwordInput = document.querySelector("#admin-password");
const mfaInput = document.querySelector("#admin-mfa");
const credentialsStep = document.querySelector("#credentials-step");
const mfaStep = document.querySelector("#mfa-step");
const loginSubmit = document.querySelector("#login-submit");
const loginBack = document.querySelector("#login-back");
const loginNote = document.querySelector("#login-note");
const previewNote = document.querySelector("#preview-note");
const loginError = document.querySelector("#login-error");
const list = document.querySelector("#booking-list");
const historyList = document.querySelector("#history-list");
const empty = document.querySelector("#empty-state");
const historyEmpty = document.querySelector("#history-empty");
const listError = document.querySelector("#list-error");
const summary = document.querySelector("#summary-grid");
const syncStatus = document.querySelector("#sync-status");
const refreshButton = document.querySelector("#refresh-button");
const logoutButton = document.querySelector("#logout-button");
const todayLabel = document.querySelector("#today-label");
const previewBadge = document.querySelector("#preview-badge");
let adminToken = "";
let allBookings = [];
let historyBookings = [];
let filter = "all";
let currentView = "overview";
let authStep = "credentials";
let previewSession = false;

const PREVIEW_ACCOUNT = Object.freeze({
  email: "preview@balinsasayaw.local",
  password: "PreviewAccess!2026",
  mfa: "123456",
});

const PREVIEW_BOOKINGS = Object.freeze([
  { reference: "PREVIEW-001", guestName: "Maria Santos", property: { name: "The Guesthouse by Balinsasayaw" }, room: { name: "Deluxe Double" }, checkin: "2026-12-12", checkout: "2026-12-14", adults: 2, children: 0, status: "pending" },
  { reference: "PREVIEW-002", guestName: "Daniel Reyes", property: { name: "Kerusso Haven by Balinsasayaw" }, room: { name: "Attic Room" }, checkin: "2026-12-15", checkout: "2026-12-18", adults: 2, children: 0, status: "confirmed" },
  { reference: "PREVIEW-003", guestName: "Ana Cruz", property: { name: "The Guesthouse by Balinsasayaw" }, room: { name: "Standard Room" }, checkin: "2026-11-28", checkout: "2026-11-30", adults: 1, children: 0, status: "cancelled" },
]);

todayLabel.textContent = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium" }).format(new Date());

function todayInPalawan() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function text(value) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function request(path, options = {}) {
  return fetch(apiBase + path, {
    ...options,
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), "X-Admin-Token": adminToken },
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || "Request failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  });
}

function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text(value))) return "—";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, day)));
}

function create(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = text(value);
  return element;
}

function renderSummary() {
  const pending = allBookings.filter((booking) => booking.status === "pending").length;
  const confirmed = allBookings.filter((booking) => booking.status === "confirmed").length;
  const today = todayInPalawan();
  const arrivals = allBookings.filter((booking) => booking.status === "confirmed" && booking.checkin === today).length;
  const cards = [
    ["Pending", pending, true],
    ["Accepted", confirmed, false],
    ["Arrivals today", arrivals, false],
    ["Total records", allBookings.length, false],
  ];
  summary.replaceChildren(...cards.map(([label, value, highlight]) => {
    const card = create("article", "summary-card" + (highlight ? " is-highlight" : ""));
    card.append(create("p", "", label), create("strong", "", value));
    return card;
  }));
}

function bookingRow(booking, allowActions = true) {
  const row = create("article", "booking-row");
  const primary = create("div", "booking-primary");
  primary.append(create("strong", "", booking.guestName), create("span", "", booking.reference));
  const room = create("div", "booking-meta");
  room.append(create("strong", "", booking.room?.name), create("span", "", booking.property?.name || "Property unavailable"));
  const dates = create("div", "booking-dates");
  dates.append(create("strong", "", `${formatDate(booking.checkin)} – ${formatDate(booking.checkout)}`), create("span", "", `${booking.adults} adults · ${booking.children} children`));
  const status = create("div", "booking-status " + text(booking.status), booking.status === "confirmed" ? "Accepted" : booking.status);
  const actions = create("div", "booking-actions");
  if (allowActions && booking.status === "pending") {
    const accept = create("button", "admin-button admin-button-primary", "Accept");
    accept.type = "button";
    accept.addEventListener("click", () => updateBooking(booking, "confirmed", accept));
    actions.append(accept);
  }
  if (allowActions && (booking.status === "pending" || booking.status === "confirmed")) {
    const cancel = create("button", "admin-button admin-button-danger", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => updateBooking(booking, "cancelled", cancel));
    actions.append(cancel);
  }
  row.append(primary, room, dates, status, actions);
  return row;
}

function renderList() {
  const bookings = filter === "all" ? allBookings : allBookings.filter((booking) => booking.status === filter);
  list.replaceChildren(...bookings.map(bookingRow));
  empty.hidden = bookings.length > 0;
}

function renderHistory() {
  historyList.replaceChildren(...historyBookings.map((booking) => bookingRow(booking, false)));
  historyEmpty.hidden = historyBookings.length > 0;
}

function setAuthStep(step) {
  authStep = step;
  const credentials = step === "credentials";
  credentialsStep.hidden = !credentials;
  mfaStep.hidden = credentials;
  loginBack.hidden = credentials;
  loginSubmit.textContent = credentials ? "Continue" : "Verify access";
  loginNote.textContent = credentials ? "Sign in with your staff account." : "Complete the second verification step.";
  loginError.textContent = "";
  (credentials ? emailInput : mfaInput).focus();
}

function enterDashboard({ preview = false } = {}) {
  previewSession = preview;
  login.hidden = true;
  appShell.hidden = false;
  content.hidden = false;
  refreshButton.hidden = false;
  logoutButton.hidden = false;
  previewBadge.hidden = !preview;
  if (preview) {
    adminToken = "preview";
    allBookings = PREVIEW_BOOKINGS.filter((booking) => booking.status !== "cancelled");
    historyBookings = PREVIEW_BOOKINGS.filter((booking) => booking.status !== "pending");
    renderSummary();
    renderList();
    renderHistory();
    syncStatus.textContent = "Preview data";
    return;
  }
  loadBookings();
}

function showView(view) {
  currentView = view;
  document.querySelector("#overview").hidden = view !== "overview";
  document.querySelector("#bookings").hidden = view === "history";
  document.querySelector("#history").hidden = view !== "history";
  document.querySelectorAll("[data-view]").forEach((link) => {
    const active = link.dataset.view === view;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

async function updateBooking(booking, status, button) {
  const message = status === "confirmed" ? "Accept this booking?" : "Cancel this booking?";
  if (!window.confirm(message)) return;
  button.disabled = true;
  listError.textContent = "";
  if (previewSession) {
    booking.status = status;
    allBookings = allBookings.filter((item) => item.reference !== booking.reference);
    if (status === "confirmed") allBookings.push(booking);
    historyBookings = [...historyBookings.filter((item) => item.reference !== booking.reference), booking];
    renderSummary();
    renderList();
    renderHistory();
    syncStatus.textContent = "Preview data";
    return;
  }
  try {
    await request(`/api/admin/bookings/${encodeURIComponent(booking.reference)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadBookings();
  } catch (error) {
    listError.textContent = error.status === 409 ? "Room is no longer available for these dates." : error.message;
    button.disabled = false;
  }
}

async function loadBookings() {
  if (previewSession) return;
  refreshButton.disabled = true;
  syncStatus.textContent = "Updating…";
  listError.textContent = "";
  try {
    const [data, historyData] = await Promise.all([
      request("/api/admin/bookings?limit=100"),
      request("/api/admin/bookings?scope=history&limit=100"),
    ]);
    allBookings = Array.isArray(data.bookings) ? data.bookings : [];
    historyBookings = Array.isArray(historyData.bookings) ? historyData.bookings : [];
    renderSummary();
    renderList();
    renderHistory();
    syncStatus.textContent = `Updated ${new Intl.DateTimeFormat("en-PH", { timeStyle: "short" }).format(new Date())}`;
  } catch (error) {
    listError.textContent = error.status === 401 ? "Session expired. Sign in again." : error.message;
    if (error.status === 401) signOut();
  } finally {
    refreshButton.disabled = false;
  }
}

function signOut() {
  adminToken = "";
  allBookings = [];
  historyBookings = [];
  previewSession = false;
  previewBadge.hidden = true;
  appShell.hidden = true;
  content.hidden = true;
  login.hidden = false;
  refreshButton.hidden = true;
  logoutButton.hidden = true;
  emailInput.value = "";
  passwordInput.value = "";
  mfaInput.value = "";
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

loginBack.addEventListener("click", () => setAuthStep("credentials"));
refreshButton.addEventListener("click", loadBookings);
logoutButton.addEventListener("click", signOut);
document.querySelectorAll("[data-filter]").forEach((tab) => tab.addEventListener("click", () => {
  filter = tab.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach((item) => {
    const active = item === tab;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-selected", String(active));
  });
  renderList();
}));
document.querySelectorAll("[data-view]").forEach((link) => link.addEventListener("click", (event) => {
  event.preventDefault();
  showView(link.dataset.view);
}));

if (isLocalPreview) previewNote.hidden = false;
