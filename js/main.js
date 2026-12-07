import { toISO, fromISO, addDays, nightsBetween, pretty } from "./lib/dates.js?v=20261207.10";
import { createBookingApi } from "./lib/bookingApi.js?v=20261207.10";
import { isFree as roomIsFree, isNightBooked as nightIsBooked, nextFree as nextFreeRange } from "./lib/availability.js?v=20261207.10";
import { initGallery } from "./components/gallery.js?v=20261207.10";
import { initFormControls } from "./components/formControls.js?v=20261207.10";
import { initPayment } from "./components/payment.js?v=20261207.10";
import { initQuickBooking } from "./components/quickBooking.js?v=20261207.10";
import { renderPropertyCards } from "./components/propertyCards.js?v=20261207.10";
import { PROPERTIES, ROOMS, LEGACY_GUESTHOUSE_ROOMS, peso, roomById, propertyById } from "./lib/catalog.js?v=20261207.10";

/* Balinsasayaw Stays booking page. Booking and payment state live in the API. */
(function () {
  "use strict";

  var DRAFT_KEY = "tgb-booking-draft";
  var CONSENT_KEY = "tgb-consent";
  // Payment links (owner-supplied). GCash runs through PayMongo; never put a PayMongo secret key here.
  var API_BASE = "https://top-aquamarine-boar-39.hostingersite.com";
  var PAYPAL_LINK = "";
  var bookingApi = createBookingApi(API_BASE);

  document.documentElement.classList.add("js");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // The hotel and API use Palawan dates, regardless of the visitor's timezone.
  var todayISO = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  var today = fromISO(todayISO);

  // The API is the only source of room availability and payable rates.
  var BOOKED = [];
  var availabilityReady = false;
  var availabilityFailed = false;

  function isNightBooked(room, day) { return nightIsBooked(BOOKED, room, day); }
  function isFree(room, checkin, checkout) { return roomIsFree(BOOKED, room, checkin, checkout); }
  function nextFree(room, checkin, nights) { return nextFreeRange(BOOKED, room, checkin, nights); }
  function short(d) { return d.toLocaleDateString("en-PH", { month: "short", day: "numeric" }); }

  var todayEl = $("#today");
  if (todayEl) {
    todayEl.textContent = today.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    todayEl.setAttribute("datetime", todayISO);
  }
  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = today.getFullYear();

  /* ---------- Toast ---------- */
  var toastEl = $("#toast"), toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2600);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  /* ---------- Header ---------- */
  var header = $(".site-header");
  var mobileBook = $(".mobile-book");
  var bookSection = $("#book");
  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle("is-solid", y > 40 || nav.classList.contains("is-open"));
    if (mobileBook && bookSection) {
      var r = bookSection.getBoundingClientRect();
      var inBooking = r.top < window.innerHeight && r.bottom > 0;
      mobileBook.classList.toggle("is-on", y > window.innerHeight * 0.55 && !inBooking);
    }
  }

  var nav = $("#site-nav");
  var toggle = $(".menu-toggle");
  function setMenu(open) {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    onScroll();
  }
  toggle.addEventListener("click", function () { setMenu(!nav.classList.contains("is-open")); });
  $$("a", nav).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("is-open")) { setMenu(false); toggle.focus(); }
  });
  document.addEventListener("click", function (e) {
    if (nav.classList.contains("is-open") && !nav.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Highlight the nav link of the section in view
  if ("IntersectionObserver" in window) {
    var links = $$("a[href^='#']", nav);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (l) {
          if (l.getAttribute("href") === "#" + en.target.id) l.setAttribute("aria-current", "true");
          else l.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    links.forEach(function (l) { var t = $(l.getAttribute("href")); if (t) spy.observe(t); });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealTargets = $$(".statement, .amenities li, .dining-photo, .dining-copy, .map, .contact-links");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); ro.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    revealTargets.forEach(function (el, i) {
      // stagger siblings in the same row
      var idx = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.style.transitionDelay = (Math.min(idx, 4) * 70) + "ms";
      el.classList.add("reveal");
      ro.observe(el);
    });
  }

  /* ---------- Booking form ---------- */
  var form = $("#book-form");
  var fIn = $("#f-in"), fOut = $("#f-out"), fRoom = $("#f-room"), fProperty = $("#f-property");
  var fAdults = $("#f-adults"), fKids = $("#f-kids");
  var fName = $("#f-name"), fPhone = $("#f-phone"), fEmail = $("#f-email");
  var fArrival = $("#f-arrival"), fNotes = $("#f-notes");
  var nightsEl = $("#nights"), formError = $("#form-error");

  [fIn, $("#qb-in")].forEach(function (el) { el.min = todayISO; });
  [fOut, $("#qb-out")].forEach(function (el) { el.min = toISO(addDays(today, 1)); });

  function syncOutMin(inEl, outEl) {
    var a = fromISO(inEl.value);
    if (!a) return;
    var minOut = addDays(a, 1);
    outEl.min = toISO(minOut);
    var b = fromISO(outEl.value);
    if (!b || b <= a) outEl.value = toISO(minOut);
  }

  var availTitle = $("#avail-title"), availList = $("#avail-list");
  var roomList = $("#room-list");
  renderPropertyCards($("#property-grid"), PROPERTIES);
  ROOMS.forEach(function (room) {
    var option = document.createElement("option"); option.value = room.id;
    option.textContent = room.name;
    fRoom.appendChild(option);
  });

  function renderRooms() {
    roomList.replaceChildren();
    var property = propertyById(fProperty.value);
    $("#rooms-property-label").textContent = property.shortName;
    $("#rooms-description").textContent = "Rates are per night. " +
      (property.breakfastIncluded === true ? "Breakfast included. " : "Ask the hotel about breakfast. ") +
      "Room photos and layouts may vary; confirm details before payment.";
    ROOMS.filter(function (room) { return room.property === fProperty.value; }).forEach(function (room) {
      var card = document.createElement("article"); card.className = "stay-room";
      var img = document.createElement("img"); img.src = room.image;
      img.alt = room.imageAlt || room.name + " at " + property.shortName; img.loading = "lazy";
      var info = document.createElement("div"); info.className = "stay-room-info";
      var title = document.createElement("h3"); title.textContent = room.name;
      var desc = document.createElement("p"); desc.textContent = room.description;
      var facts = document.createElement("p"); facts.className = "stay-room-facts";
      facts.textContent = "Up to " + room.capacity + " guests" + (property.breakfastIncluded ? " · Breakfast included" : "");
      var rate = document.createElement("p"); rate.className = "stay-room-rate";
      rate.textContent = peso(room.nightlyRate) + " / night";
      var button = document.createElement("button"); button.type = "button"; button.className = "btn btn-ink";
      button.dataset.room = room.id; button.textContent = "Check dates";
      info.append(title, desc, facts, rate, button); card.append(img, info); roomList.appendChild(card);
    });
  }

  function setProperty(id) {
    if (!propertyById(id)) return;
    fProperty.value = id;
    $("#qb-property").value = id;
    if (!roomById(fRoom.value) || roomById(fRoom.value).property !== id) fRoom.value = "";
    renderRooms();
    updateAvailability();
    saveDraft();
  }

  function stayRange() {
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    if (a && b && b > a && a >= today) return { a: a, b: b, chosen: true };
    return { a: today, b: addDays(today, 1), chosen: false };
  }

  function updateAvailability() {
    if (!availabilityReady) {
      availTitle.textContent = availabilityFailed ? "Availability unavailable" : "Checking availability";
      availList.textContent = availabilityFailed
        ? "We can't verify rooms right now. Please contact the hotel and try again later."
        : "Checking current room availability…";
      $$("option", fRoom).forEach(function (option) {
        if (roomById(option.value)) option.disabled = true;
      });
      return;
    }
    var r = stayRange(), n = nightsBetween(r.a, r.b);
    availTitle.textContent = r.chosen
      ? "Availability for " + short(r.a) + " to " + short(addDays(r.b, 0)) + " (" + n + " night" + (n === 1 ? "" : "s") + ")"
      : "Available tonight";
    var stripLen = Math.min(Math.max(n + 2, 7), 10);
    availList.innerHTML = "";
    ROOMS.filter(function (room) { return room.property === fProperty.value; }).forEach(function (room) {
      var free = isFree(room.id, r.a, r.b);
      var li = document.createElement("li");
      li.className = "avail-item " + (free ? "is-free" : "is-booked") + (fRoom.value === room.id ? " is-picked" : "");
      var days = "";
      for (var i = 0; i < stripLen; i++) {
        var d = addDays(r.a, i), booked = isNightBooked(room.id, d);
        days += '<span class="' + (booked ? "is-booked" : "") + (d < r.b ? " in-range" : "") + '" title="' +
          pretty(d) + (booked ? ": booked" : ": free") + '">' + d.getDate() + "</span>";
      }
      var status;
      if (free) status = r.chosen ? "Available for your dates" : "Available tonight";
      else {
        var nf = nextFree(room.id, r.a, n);
        status = "Booked" + (nf ? " · free from " + short(nf) : "");
      }
      li.innerHTML =
        '<img src="' + room.image + '" alt="" width="56" height="56" loading="lazy">' +
        '<div class="ai-main"><span class="ai-name">' + room.name + '</span>' +
        '<span class="ai-status">' + status + " · " + peso(room.nightlyRate) + '/night</span></div>' +
        '<button type="button" class="btn ' + (fRoom.value === room.id ? "btn-ink" : "btn-line") + '" data-pick="' + room.id + '"' +
        (free ? "" : " disabled") + ">" + (free ? (fRoom.value === room.id ? "Selected" : "Select") : "Unavailable") + "</button>" +
        '<div class="ai-days" aria-hidden="true">' + days + "</div>";
      availList.appendChild(li);
    });

    // keep the dropdown honest
    $$("option", fRoom).forEach(function (o) {
      var room = roomById(o.value);
      if (!room) return;
      var free = room.property === fProperty.value && isFree(room.id, r.a, r.b);
      o.disabled = !free;
      o.textContent = room.name + " · " + peso(room.nightlyRate) + "/night" + (free ? "" : " (unavailable)");
    });
    if (fRoom.value && fRoom.selectedOptions[0] && fRoom.selectedOptions[0].disabled) {
      var was = fRoom.value;
      fRoom.value = "";
      toast(was + " is booked for those dates. Please choose another room.");
    }

  }


  availList.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pick]");
    if (!b || b.disabled) return;
    fRoom.value = b.getAttribute("data-pick");
    setError(fRoom, "");
    saveDraft();
    updateAvailability();
  });
  fRoom.addEventListener("change", function () { updateAvailability(); });
  fProperty.addEventListener("change", function () { setProperty(fProperty.value); });

  function updateNights() {
    updateAvailability();
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    if (a && b && b > a) {
      var n = nightsBetween(a, b);
      nightsEl.innerHTML = "<strong>" + n + " night" + (n === 1 ? "" : "s") + "</strong> · " + pretty(a) + " to " + pretty(b);
    } else {
      nightsEl.textContent = "Pick your dates to see the number of nights.";
    }
  }

  fIn.addEventListener("change", function () { syncOutMin(fIn, fOut); updateNights(); saveDraft(); });
  fOut.addEventListener("change", function () { updateNights(); saveDraft(); });

  // Draft persistence (per browser, optional)
  function saveDraft() {
    var data = {};
    $$("input, select, textarea", form).forEach(function (el) { data[el.name] = el.value; });
    var json = JSON.stringify(data);
    try { sessionStorage.setItem(DRAFT_KEY, json); } catch (e) { /* session storage unavailable */ }
    try { if (localStorage.getItem(CONSENT_KEY) === "yes") localStorage.setItem(DRAFT_KEY, json); } catch (e) { /* ignore */ }
  }
  function loadDraft() {
    try {
      var raw = null;
      try { raw = localStorage.getItem(DRAFT_KEY); } catch (e) {}
      if (!raw) { try { raw = sessionStorage.getItem(DRAFT_KEY); } catch (e) {} }
      var data = JSON.parse(raw || "null");
      if (!data) return;
      $$("input, select, textarea", form).forEach(function (el) {
        if (data[el.name] != null && data[el.name] !== "") el.value = data[el.name];
      });
      // drop stale past dates
      var a = fromISO(fIn.value);
      if (a && a < today) { fIn.value = ""; fOut.value = ""; }
    } catch (e) { /* ignore */ }
  }
  loadDraft();
  $("#qb-property").value = fProperty.value;
  renderRooms();
  updateNights();
  form.addEventListener("input", saveDraft);

  /* ---------- Consent: remember booking details on this device ---------- */
  (function consent() {
    var el = $("#consent");
    if (!el) return;
    var choice = null;
    try { choice = localStorage.getItem(CONSENT_KEY); } catch (e) {}
    if (!choice) el.hidden = false;
    $$("[data-consent]", el).forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem(CONSENT_KEY, b.getAttribute("data-consent")); } catch (e) {}
        el.hidden = true;
        saveDraft();
      });
    });
  })();

  // Field errors
  function setError(el, msg) {
    var wrap = el.closest(".field");
    var m = wrap.querySelector(".field-msg");
    if (msg) {
      el.setAttribute("aria-invalid", "true");
      if (!m) {
        m = document.createElement("span");
        m.className = "field-msg";
        m.id = el.id + "-msg";
        wrap.appendChild(m);
      }
      m.textContent = msg;
      el.setAttribute("aria-describedby", m.id);
    } else {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
      if (m) m.remove();
    }
  }
  $$("input, select, textarea", form).forEach(function (el) {
    el.addEventListener("input", function () { if (el.getAttribute("aria-invalid")) setError(el, ""); });
    el.addEventListener("change", function () { if (el.getAttribute("aria-invalid")) setError(el, ""); });
  });

  function phoneOk(v) {
    var digits = v.replace(/[^\d+]/g, "");
    return /^(\+?63|0)9\d{9}$/.test(digits) || /^\+\d{8,15}$/.test(digits);
  }

  function validateStayFields() {
    var errs = [];
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    if (!a) errs.push([fIn, "Choose a check-in date."]);
    else if (a < today) errs.push([fIn, "Check-in can't be in the past."]);
    if (!b) errs.push([fOut, "Choose a check-out date."]);
    else if (a && b <= a) errs.push([fOut, "Check-out must be after check-in."]);
    else if (a && nightsBetween(a, b) > 60) errs.push([fOut, "For stays over 60 nights, please call us."]);
    var chosen = roomById(fRoom.value);
    if (!chosen || chosen.property !== fProperty.value) errs.push([fRoom, "Choose a room at this hotel."]);
    else if (!availabilityReady) errs.push([fRoom, "Room availability is unavailable. Please try again later."]);
    else if (a && b && b > a && !isFree(fRoom.value, a, b))
      errs.push([fRoom, chosen.name + " is booked for these dates. Choose another room or change your dates."]);
    return errs;
  }

  function validate() {
    var errs = validateStayFields();
    $$("[aria-invalid]", form).forEach(function (el) { setError(el, ""); });
    var ad = parseInt(fAdults.value, 10);
    if (!(ad >= 1 && ad <= 20)) errs.push([fAdults, "At least 1 adult."]);
    var kd = fKids.value === "" ? 0 : parseInt(fKids.value, 10);
    if (!(kd >= 0 && kd <= 20)) errs.push([fKids, "Enter 0 to 20."]);
    var selected = roomById(fRoom.value);
    if (selected && Number.isInteger(ad) && Number.isInteger(kd) && ad + kd > selected.capacity)
      errs.push([fAdults, "This room accommodates up to " + selected.capacity + " guests."]);
    if (fName.value.trim().length < 2) errs.push([fName, "Enter your full name."]);
    if (!phoneOk(fPhone.value)) errs.push([fPhone, "Enter a mobile number, e.g. 0917 123 4567."]);
    if (fEmail.value.trim() && !fEmail.checkValidity()) errs.push([fEmail, "Check the email address."]);

    errs.forEach(function (e) { setError(e[0], e[1]); });
    return errs;
  }

  function makeRef(a) {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    var rnd = crypto.getRandomValues(new Uint32Array(4));
    for (var i = 0; i < 4; i++) s += chars[rnd[i] % chars.length];
    return "TGB-" + toISO(a).replace(/-/g, "").slice(2) + "-" + s;
  }

  var current = null;
  var lastBookingAttempt = null;
  var bookingSavePending = false;

  function buildRequest() {
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    var n = nightsBetween(a, b);
    var kids = fKids.value === "" ? 0 : parseInt(fKids.value, 10);
    var rows = [
      ["Check-in", pretty(a)],
      ["Check-out", pretty(b)],
      ["Nights", String(n)],
      ["Hotel", propertyById(fProperty.value).name],
      ["Room", roomById(fRoom.value).name],
      ["Nightly rate", peso(roomById(fRoom.value).nightlyRate)],
      ["Stay total", peso(roomById(fRoom.value).nightlyRate * n)],
      ["Guests", fAdults.value + " adult" + (+fAdults.value === 1 ? "" : "s") + (kids ? ", " + kids + " child" + (kids === 1 ? "" : "ren") : "")],
      ["Name", fName.value.trim()],
      ["Mobile", fPhone.value.trim()]
    ];
    if (fEmail.value.trim()) rows.push(["Email", fEmail.value.trim()]);
    if (fArrival.value) rows.push(["Arrival time", fArrival.value]);
    if (fNotes.value.trim()) rows.push(["Requests", fNotes.value.trim()]);
    return { ref: makeRef(a), rows: rows };
  }

  // Fill the Review step (step 3) with the request summary and reference.
  function populateReview(req) {
    current = req;
    var sref = $("#s-ref"); if (sref) sref.textContent = req.ref;
    $$(".pay-ref").forEach(function (el) { el.textContent = req.ref; });
    $$(".pay-opt").forEach(function (o) { o.setAttribute("aria-pressed", "false"); });
    ["pay-gcash", "pay-paypal"].forEach(function (id) { var p = document.getElementById(id); if (p) p.hidden = true; });
    var dl = $("#summary-list");
    if (dl) {
      dl.innerHTML = "";
      req.rows.forEach(function (r) {
        var wrap = document.createElement("div");
        var dt = document.createElement("dt"); dt.textContent = r[0];
        var dd = document.createElement("dd"); dd.textContent = r[1];
        wrap.appendChild(dt); wrap.appendChild(dd); dl.appendChild(wrap);
      });
    }
  }

  /* ---------- Quick book (hero) ---------- */
  var qb = $("#quickbook"), qbIn = $("#qb-in"), qbOut = $("#qb-out"), qbErr = $("#qb-error");
  // Carry any saved draft dates into the hero bar
  if (fIn.value) qbIn.value = fIn.value;
  if (fOut.value) qbOut.value = fOut.value;
  var guestPicker = initQuickBooking({ today: today, checkinInput: qbIn, checkoutInput: qbOut,
    adultsInput: fAdults, childrenInput: fKids });
  qbIn.addEventListener("change", function () { syncOutMin(qbIn, qbOut); qbErr.textContent = ""; });
  qbOut.addEventListener("change", function () { qbErr.textContent = ""; });

  qb.addEventListener("submit", function (e) {
    e.preventDefault();
    var a = fromISO(qbIn.value), b = fromISO(qbOut.value);
    if (!a) { qbErr.textContent = "Choose a check-in date."; guestPicker.showDates(); return; }
    if (a < today) { qbErr.textContent = "Check-in can't be in the past."; guestPicker.showDates(); return; }
    if (!b || b <= a) { qbErr.textContent = "Check-out must be after check-in."; guestPicker.showDates(); return; }
    qbErr.textContent = "";
    setProperty($("#qb-property").value);
    fIn.value = qbIn.value;
    fOut.min = toISO(addDays(a, 1));
    fOut.value = qbOut.value;
    var guests = guestPicker.getGuests();
    fAdults.value = String(guests.adults);
    fKids.value = String(guests.children);
    updateNights(); saveDraft();
    openBookSheet();
    setTimeout(function () { (fRoom.value ? fName : fRoom).focus({ preventScroll: true }); }, 350);
  });

  /* ---------- "Book this room" buttons ---------- */
  roomList.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-room]");
    if (!btn) return;
    fRoom.value = btn.getAttribute("data-room");
    setError(fRoom, "");
    updateAvailability();
    saveDraft();
    openBookSheet();
    setTimeout(function () { (fIn.value ? fName : fIn).focus({ preventScroll: true }); }, 350);
    if (fRoom.value) toast(roomById(fRoom.value).name + " selected");
  });
  $$("[data-property]").forEach(function (link) {
    link.addEventListener("click", function () { setProperty(link.dataset.property); });
  });

  /* ---------- Copy address ---------- */
  $("#copy-address").addEventListener("click", function () {
    copyText("PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300, Philippines")
      .then(function () { toast("Address copied"); }, function () { toast("Couldn't copy the address"); });
  });

  var reduce = initGallery();

  initFormControls(today, todayISO);

  /* ---------- Booking modal (desktop) / bottom sheet (phone) ----------
     One dialog hosts the booking card: moved in on open, returned on close.
     Opened by Check availability and the room buttons. */
  var bookSheet = $("#book-sheet");
  var sheetBody = $("#book-sheet-body");
  var bookingCard = $(".booking-card");
  var cardHome = bookingCard ? bookingCard.parentNode : null;
  // Remember the open sheet + step across a page refresh (per tab session).
  var SHEET_KEY = "tgb-sheet-state";
  var wizCurrent = 1;
  function saveSheetState() {
    try { sessionStorage.setItem(SHEET_KEY, JSON.stringify({ open: true, step: wizCurrent, ref: current ? current.ref : "" })); } catch (e) {}
  }
  function clearSheetState() { try { sessionStorage.removeItem(SHEET_KEY); } catch (e) {} }
  function openBookSheet(keepStep) {
    if (!keepStep && typeof wizReset === "function") wizReset();
    if (!bookSheet || !bookingCard) { bookSection.scrollIntoView({ behavior: "smooth" }); return; }
    if (bookSheet.open) return;
    sheetBody.appendChild(bookingCard);
    if (typeof bookSheet.showModal === "function") bookSheet.showModal(); else bookSheet.setAttribute("open", "");
    document.body.style.overflow = "hidden";
    var panel = bookSheet.querySelector(".sheet-panel"); if (panel) panel.scrollTop = 0;
    saveSheetState();
  }
  function closeBookSheet() {
    if (!bookSheet) return;
    if (bookSheet.open && typeof bookSheet.close === "function") bookSheet.close(); else bookSheet.removeAttribute("open");
  }
  if (bookSheet) {
    bookSheet.addEventListener("close", function () {
      if (cardHome && bookingCard && bookingCard.parentNode !== cardHome) cardHome.appendChild(bookingCard);
      document.body.style.overflow = "";
      clearSheetState();
    });
    $(".sheet-close", bookSheet).addEventListener("click", closeBookSheet);
    try {
      var saved = JSON.parse(sessionStorage.getItem(SHEET_KEY) || "null");
      if (saved && saved.open) {
        // Reopen where the visitor left off after a refresh.
        window.addEventListener("load", function () {
          openBookSheet(true);
          var step = saved.step || 1;
          if (step >= 3) {
            if (fIn.value && fOut.value && fRoom.value) {
              try { var req = buildRequest(); if (saved.ref) req.ref = saved.ref; populateReview(req); }
              catch (e) { step = 1; }
            } else { step = 1; }
          }
          wizShow(step);
        });
      }
    } catch (e) { /* Storage may be unavailable in private browsing. */ }
  }

  // The inline booking section is hidden, so every "Book a stay" link opens the sheet.
  $$('a[href="#book"]').forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); openBookSheet(); });
  });

  // Floating "Book now" button: show once the hero's Check availability button scrolls out of view.
  var bookFab = $(".book-fab");
  var qbBtn = $(".qb-submit");
  if (bookFab) {
    bookFab.addEventListener("click", function () { openBookSheet(); });
    if (qbBtn && "IntersectionObserver" in window) {
      var fabIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { bookFab.classList.toggle("is-shown", !en.isIntersecting); });
      }, { rootMargin: "0px 0px -40px 0px" });
      fabIo.observe(qbBtn);
    }
  }

  /* ---------- Booking wizard: Dates -> Details -> Review -> Pay ---------- */
  var wizSteps = $$(".wiz-step", form);
  var wizTabs = $$(".wiz-steps li", form);
  var err1 = $("#form-error-1");
  function wizMark(n) {
    wizTabs.forEach(function (t) {
      var i = +t.getAttribute("data-for");
      t.classList.toggle("is-on", i <= n);
      t.classList.toggle("is-current", i === n);
    });
  }
  function wizShow(n) {
    wizCurrent = n;
    wizSteps.forEach(function (sec) { sec.hidden = sec.getAttribute("data-step") !== String(n); });
    wizMark(n);
    var sc = document.querySelector("dialog[open] .sheet-panel");
    if (sc && sc.scrollTo) sc.scrollTo({ top: 0, behavior: "smooth" });
    if (bookSheet && bookSheet.open) saveSheetState();
  }
  function wizReset() {
    if (err1) err1.textContent = "";
    if (formError) formError.textContent = "";
    wizShow(1);
  }
  function validateStep1() {
    var errs = validateStayFields();
    $$("[aria-invalid]", wizSteps[0]).forEach(function (el) { setError(el, ""); });
    errs.forEach(function (e) { setError(e[0], e[1]); });
    if (err1) err1.textContent = errs.length ? (errs.length === 1 ? "Please fix the highlighted field." : "Please fix the " + errs.length + " highlighted fields.") : "";
    if (errs.length) errs[0][0].focus();
    return errs.length === 0;
  }
  if (form) {
    form.addEventListener("click", function (e) {
      var nx = e.target.closest("[data-next]"), bk = e.target.closest("[data-back]");
      if (nx) {
        var to = +nx.getAttribute("data-next");
        if (to === 2) { if (validateStep1()) wizShow(2); return; }
        if (to === 3) {
          var errs = validate();
          if (errs.length) {
            formError.textContent = errs.length === 1 ? "Please fix the highlighted field." : "Please fix the " + errs.length + " highlighted fields.";
            if (errs[0][0].closest('[data-step="1"]')) wizShow(1);
            errs[0][0].focus();
            return;
          }
          if (bookingSavePending) return;
          formError.textContent = "";
          var req = buildRequest();
          var payload = bookingPayload();
          var fingerprint = JSON.stringify(payload);
          if (lastBookingAttempt && lastBookingAttempt.fingerprint === fingerprint) req.ref = lastBookingAttempt.ref;
          lastBookingAttempt = { fingerprint: fingerprint, ref: req.ref };
          bookingSavePending = true;
          nx.disabled = true;
          var originalLabel = nx.textContent;
          nx.textContent = "Saving booking…";
          postBooking(req).then(function (saved) {
            req.ref = saved.reference;
            if (saved.status !== "pending" || !saved.quote ||
                !Number.isSafeInteger(saved.quote.nightlyRate) || saved.quote.nightlyRate <= 0 ||
                !Number.isSafeInteger(saved.quote.total) || saved.quote.currency !== "PHP" ||
                saved.quote.nights !== nightsBetween(fromISO(fIn.value), fromISO(fOut.value)) ||
                saved.quote.total !== saved.quote.nightlyRate * saved.quote.nights) {
              var quoteError = new Error("Booking quote was incomplete.");
              quoteError.bookingStored = true;
              throw quoteError;
            }
            req.rows = req.rows.map(function (row) {
              if (row[0] === "Nightly rate") return [row[0], peso(saved.quote.nightlyRate)];
              if (row[0] === "Stay total") return [row[0], peso(saved.quote.total)];
              return row;
            });
            populateReview(req);
            wizShow(3);
          }).catch(function (err) {
            if (err.status === 409) lastBookingAttempt = null;
            formError.textContent = err.bookingStored
              ? "Your request was saved, but we couldn't verify the price. Contact the hotel with reference " + req.ref + " before paying."
              : err.status === 429 ? "Too many attempts. Please wait a minute and try again."
              : "We couldn't save your booking. Please try again before payment.";
          }).finally(function () {
            bookingSavePending = false;
            nx.disabled = false;
            nx.textContent = originalLabel;
          });
          return;
        }
        if (to === 4) { wizShow(4); return; }
      } else if (bk) { wizShow(+bk.getAttribute("data-back")); }
    });
  }

  initPayment({ bookingApi: bookingApi, bookSheet: bookSheet, roomInput: fRoom,
    getCurrent: function () { return current; }, paypalLink: PAYPAL_LINK, toast: toast });

  // Confirmed bookings from the API block rooms for all visitors.
  function refreshAvailabilityUI() { updateAvailability(); }
  function loadAvailability() {
    if (!bookingApi.enabled) {
      availabilityFailed = true;
      refreshAvailabilityUI();
      return;
    }
    bookingApi.availability()
      .then(function (d) {
        if (!d || !Array.isArray(d.booked)) throw new Error("Invalid availability response");
        var ranges = d.booked.map(function (b) {
          var f = fromISO(b.checkin), t = fromISO(b.checkout);
          if (!f || !t || t <= f || !(roomById(b.room) || LEGACY_GUESTHOUSE_ROOMS.includes(b.room)))
            throw new Error("Invalid availability range");
          return { room: b.room, from: f, to: t };
        });
        BOOKED.length = 0;
        ranges.forEach(function (range) { BOOKED.push(range); });
        availabilityReady = true;
        availabilityFailed = false;
        refreshAvailabilityUI();
      })
      .catch(function () { availabilityReady = false; availabilityFailed = true; refreshAvailabilityUI(); });
  }
  function bookingPayload() {
    var notes = [
      fArrival.value ? "Arrival time: " + fArrival.value : "",
      fNotes.value.trim()
    ].filter(Boolean).join("\n");
    return {
      room: fRoom.value,
      checkin: fIn.value,
      checkout: fOut.value,
      guest_name: fName.value.trim(),
      phone: fPhone.value.trim(),
      email: fEmail.value.trim() || null,
      adults: parseInt(fAdults.value, 10) || 1,
      children: fKids.value === "" ? 0 : (parseInt(fKids.value, 10) || 0),
      notes: notes || null
    };
  }
  function postBooking(req) {
    if (!bookingApi.enabled) return Promise.reject(new Error("Booking API unavailable"));
    return bookingApi.createBooking(Object.assign({ reference: req.ref }, bookingPayload())).then(function (data) {
      if (!data.reference) throw new Error("Booking response was incomplete.");
      return data;
    });
  }
  refreshAvailabilityUI();
  bookingApi.catalog().then(function (catalog) {
    if (!catalog || !Array.isArray(catalog.rooms)) return;
    PROPERTIES.forEach(function (property) {
      var serverProperty = catalog.properties && catalog.properties[property.id];
      if (serverProperty && (serverProperty.breakfastIncluded === true || serverProperty.breakfastIncluded === false || serverProperty.breakfastIncluded === null))
        property.breakfastIncluded = serverProperty.breakfastIncluded;
    });
    catalog.rooms.forEach(function (serverRoom) {
      var localRoom = roomById(serverRoom.id);
      if (localRoom && localRoom.property === serverRoom.property &&
          Number.isSafeInteger(serverRoom.nightlyRate) && serverRoom.nightlyRate > 0 &&
          Number.isSafeInteger(serverRoom.capacity) && serverRoom.capacity > 0) {
        localRoom.nightlyRate = serverRoom.nightlyRate;
        localRoom.capacity = serverRoom.capacity;
      }
    });
    renderRooms();
    updateAvailability();
  }).catch(function () { /* availability request supplies the booking failure state */ });
  loadAvailability();

  /* ---------- Clean URLs (no #hash) ----------
     On the live site: yourdomain.com/rooms, /book, /gallery ...
     (.htaccess serves index.html for these paths).
     Opened from disk (file://): links scroll without adding #. */
  var SECTIONS = ["about", "stays", "rooms", "dining", "gallery", "book", "location", "contact"];
  var isHttp = /^https?:$/.test(location.protocol);

  function scrollToSection(id, smooth) {
    var behavior = smooth && !reduce.matches ? "smooth" : "auto";
    if (id === "top") { window.scrollTo({ top: 0, behavior: behavior }); return; }
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: behavior, block: "start" });
  }

  function setUrl(id, push) {
    if (isHttp) {
      var path = id === "top" ? "/" : "/" + id;
      if (location.pathname !== path) history[push ? "pushState" : "replaceState"]({ id: id }, "", path + location.search);
    } else if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function idFromLocation() {
    var seg = location.pathname.replace(/\/+$/, "").split("/").pop();
    if (SECTIONS.indexOf(seg) > -1) return seg;
    var h = location.hash.slice(1);
    if (h === "top" || SECTIONS.indexOf(h) > -1) return h;
    return null;
  }

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute("href").slice(1);
    if (!id || (id !== "top" && !document.getElementById(id))) return;
    e.preventDefault();
    scrollToSection(id, true);
    setUrl(id, true);
    if (a.classList.contains("skip")) { var f = $("#f-in"); if (f) f.focus({ preventScroll: true }); }
  });

  window.addEventListener("popstate", function () {
    scrollToSection(idFromLocation() || "top", true);
  });

  // Deep link on first load (/rooms, /book, or an old #hash link)
  var startId = idFromLocation();
  if (startId) {
    setUrl(startId, false);
    window.addEventListener("load", function () { scrollToSection(startId, false); });
  } else if (isHttp && /\/index\.html$/.test(location.pathname)) {
    history.replaceState(null, "", location.pathname.replace(/index\.html$/, "") + location.search);
  }
})();
