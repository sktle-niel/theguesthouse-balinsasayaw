/* The Guesthouse by Balinsasayaw: front-end only, no server needed. */
(function () {
  "use strict";

  var CONTACT = {
    email: "theguesthouse.balinsasayaw2026@gmail.com",
    phone: "+639998846076",
    name: "The Guesthouse by Balinsasayaw"
  };
  var DRAFT_KEY = "tgb-booking-draft";
  var CONSENT_KEY = "tgb-consent";
  // Payment links (owner-supplied). GCash runs through PayMongo; never put a PayMongo secret key here.
  var API_BASE = "https://top-aquamarine-boar-39.hostingersite.com"; // TypeScript backend origin. Leave "" to disable live availability + checkout.
  var PAYPAL_LINK = "";   // e.g. "https://paypal.me/yourname"
  var QRPH_URL = API_BASE ? API_BASE + "/api/paymongo/qrph" : "";
  var STATUS_URL = API_BASE ? API_BASE + "/api/paymongo/status/" : "";
  var AVAILABILITY_URL = API_BASE ? API_BASE + "/api/availability" : "";
  var BOOKINGS_URL = API_BASE ? API_BASE + "/api/bookings" : "";
  var LOOKUP_URL = API_BASE ? API_BASE + "/api/bookings/lookup" : "";

  document.documentElement.classList.add("js");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Dates ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fromISO(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
    var p = s.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? null : d;
  }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function nightsBetween(a, b) { return Math.round((b - a) / 86400000); }
  function pretty(d) {
    return d.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  var today = new Date(); today.setHours(0, 0, 0, 0);
  var todayISO = toISO(today);

  /* ---------- Room availability (SAMPLE DATA) ----------
     Demo only: no backend. Bookings are offsets in days from today, so the
     calendar always looks lived-in. Ranges are [check-in, check-out): the
     check-out day itself is free. One room per type.
     To use real data later, replace BOOKED with real dates, e.g.
       { room: "Twin Room", from: "2026-12-20", to: "2026-12-27" } */
  var ROOMS = [
    { name: "Twin Room", img: "assets/img/twin-room-sm.jpg" },
    { name: "Double Room", img: "assets/img/double-room-sm.jpg" },
    { name: "Queen Room", img: "assets/img/queen-room-sm.jpg" }
  ];
  var BOOKED = [
    { room: "Twin Room", from: 2, to: 5 },
    { room: "Twin Room", from: 12, to: 15 },
    { room: "Double Room", from: 0, to: 3 },
    { room: "Double Room", from: 9, to: 11 },
    { room: "Queen Room", from: 5, to: 8 },
    { room: "Queen Room", from: 20, to: 24 }
  ].map(function (b) {
    var f = typeof b.from === "number" ? addDays(today, b.from) : fromISO(b.from);
    var t = typeof b.to === "number" ? addDays(today, b.to) : fromISO(b.to);
    return { room: b.room, from: f, to: t };
  });

  function isNightBooked(room, day) {
    for (var i = 0; i < BOOKED.length; i++) {
      var b = BOOKED[i];
      if (b.room === room && day >= b.from && day < b.to) return true;
    }
    return false;
  }
  function isFree(room, a, b) {
    for (var d = new Date(a); d < b; d = addDays(d, 1)) if (isNightBooked(room, d)) return false;
    return true;
  }
  function nextFree(room, a, nights) {
    for (var i = 1; i <= 120; i++) {
      var s = addDays(a, i);
      if (isFree(room, s, addDays(s, nights))) return s;
    }
    return null;
  }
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
  var revealTargets = $$(".statement, .amenities li, .room, .dining-photo, .dining-copy, .map, .contact-links");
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
  var fIn = $("#f-in"), fOut = $("#f-out"), fRoom = $("#f-room");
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

  function stayRange() {
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    if (a && b && b > a && a >= today) return { a: a, b: b, chosen: true };
    return { a: today, b: addDays(today, 1), chosen: false };
  }

  function updateAvailability() {
    var r = stayRange(), n = nightsBetween(r.a, r.b);
    availTitle.textContent = r.chosen
      ? "Availability for " + short(r.a) + " to " + short(addDays(r.b, 0)) + " (" + n + " night" + (n === 1 ? "" : "s") + ")"
      : "Available tonight";
    var stripLen = Math.min(Math.max(n + 2, 7), 10);
    availList.innerHTML = "";
    ROOMS.forEach(function (room) {
      var free = isFree(room.name, r.a, r.b);
      var li = document.createElement("li");
      li.className = "avail-item " + (free ? "is-free" : "is-booked") + (fRoom.value === room.name ? " is-picked" : "");
      var days = "";
      for (var i = 0; i < stripLen; i++) {
        var d = addDays(r.a, i), booked = isNightBooked(room.name, d);
        days += '<span class="' + (booked ? "is-booked" : "") + (d < r.b ? " in-range" : "") + '" title="' +
          pretty(d) + (booked ? ": booked" : ": free") + '">' + d.getDate() + "</span>";
      }
      var status;
      if (free) status = r.chosen ? "Available for your dates" : "Available tonight";
      else {
        var nf = nextFree(room.name, r.a, n);
        status = "Booked" + (nf ? " · free from " + short(nf) : "");
      }
      li.innerHTML =
        '<img src="' + room.img + '" alt="" width="56" height="56" loading="lazy">' +
        '<div class="ai-main"><span class="ai-name">' + room.name + '</span>' +
        '<span class="ai-status">' + status + "</span></div>" +
        '<button type="button" class="btn ' + (fRoom.value === room.name ? "btn-ink" : "btn-line") + '" data-pick="' + room.name + '"' +
        (free ? "" : " disabled") + ">" + (free ? (fRoom.value === room.name ? "Selected" : "Select") : "Unavailable") + "</button>" +
        '<div class="ai-days" aria-hidden="true">' + days + "</div>";
      availList.appendChild(li);
    });

    // keep the dropdown honest
    $$("option", fRoom).forEach(function (o) {
      var room = ROOMS.filter(function (x) { return x.name === o.value; })[0];
      if (!room) return;
      var free = isFree(room.name, r.a, r.b);
      o.disabled = !free;
      o.textContent = room.name + (free ? "" : " (booked)");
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

  function validate() {
    var errs = [];
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    $$("[aria-invalid]", form).forEach(function (el) { setError(el, ""); });

    if (!a) errs.push([fIn, "Choose a check-in date."]);
    else if (a < today) errs.push([fIn, "Check-in can't be in the past."]);
    if (!b) errs.push([fOut, "Choose a check-out date."]);
    else if (a && b <= a) errs.push([fOut, "Check-out must be after check-in."]);
    else if (a && nightsBetween(a, b) > 60) errs.push([fOut, "For stays over 60 nights, please call us."]);
    if (!fRoom.value) errs.push([fRoom, "Choose a room, or pick “Not sure yet”."]);
    else if (a && b && b > a && ROOMS.some(function (x) { return x.name === fRoom.value; }) && !isFree(fRoom.value, a, b))
      errs.push([fRoom, fRoom.value + " is booked for these dates. Choose another room or change your dates."]);
    var ad = parseInt(fAdults.value, 10);
    if (!(ad >= 1 && ad <= 20)) errs.push([fAdults, "At least 1 adult."]);
    var kd = fKids.value === "" ? 0 : parseInt(fKids.value, 10);
    if (!(kd >= 0 && kd <= 20)) errs.push([fKids, "Enter 0 to 20."]);
    if (fName.value.trim().length < 2) errs.push([fName, "Enter your full name."]);
    if (!phoneOk(fPhone.value)) errs.push([fPhone, "Enter a mobile number, e.g. 0917 123 4567."]);
    if (fEmail.value.trim() && !fEmail.checkValidity()) errs.push([fEmail, "Check the email address."]);

    errs.forEach(function (e) { setError(e[0], e[1]); });
    return errs;
  }

  function makeRef(a) {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    var rnd = window.crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(4)) : [1, 2, 3, 4].map(function () { return Math.random() * 1e9; });
    for (var i = 0; i < 4; i++) s += chars[rnd[i] % chars.length];
    return "TGB-" + toISO(a).replace(/-/g, "").slice(2) + "-" + s;
  }

  var current = null;

  function buildRequest() {
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    var n = nightsBetween(a, b);
    var kids = fKids.value === "" ? 0 : parseInt(fKids.value, 10);
    var rows = [
      ["Check-in", pretty(a)],
      ["Check-out", pretty(b)],
      ["Nights", String(n)],
      ["Room", fRoom.value],
      ["Guests", fAdults.value + " adult" + (+fAdults.value === 1 ? "" : "s") + (kids ? ", " + kids + " child" + (kids === 1 ? "" : "ren") : "")],
      ["Name", fName.value.trim()],
      ["Mobile", fPhone.value.trim()]
    ];
    if (fEmail.value.trim()) rows.push(["Email", fEmail.value.trim()]);
    if (fArrival.value) rows.push(["Arrival time", fArrival.value]);
    if (fNotes.value.trim()) rows.push(["Requests", fNotes.value.trim()]);
    return { ref: makeRef(a), rows: rows, checkin: a };
  }

  function requestText(req) {
    var lines = [
      "Hello " + CONTACT.name + ",",
      "",
      "I'd like to request a booking:",
      "",
      "Reference: " + req.ref
    ];
    req.rows.forEach(function (r) { lines.push(r[0] + ": " + r[1]); });
    lines.push("", "Please confirm availability and the rate. Thank you!");
    return lines.join("\n");
  }

  function smsText(req) {
    var get = function (k) { for (var i = 0; i < req.rows.length; i++) if (req.rows[i][0] === k) return req.rows[i][1]; return ""; };
    return "Booking request " + req.ref + ": " + get("Room") + ", " + get("Check-in") + " to " + get("Check-out") +
      " (" + get("Nights") + " night/s), " + get("Guests") + ". Name: " + get("Name") + ", " + get("Mobile") + "." +
      (get("Requests") ? " Notes: " + get("Requests") : "");
  }

  function smsHref(body) {
    // iOS uses "&body=", most others "?body="
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return "sms:" + CONTACT.phone + (ios ? "&" : "?") + "body=" + encodeURIComponent(body);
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
  qbIn.addEventListener("change", function () { syncOutMin(qbIn, qbOut); qbErr.textContent = ""; });
  qbOut.addEventListener("change", function () { qbErr.textContent = ""; });
  // Carry any saved draft dates into the hero bar
  if (fIn.value) qbIn.value = fIn.value;
  if (fOut.value) qbOut.value = fOut.value;

  qb.addEventListener("submit", function (e) {
    e.preventDefault();
    var a = fromISO(qbIn.value), b = fromISO(qbOut.value);
    if (!a) { qbErr.textContent = "Choose a check-in date."; qbIn.focus(); return; }
    if (a < today) { qbErr.textContent = "Check-in can't be in the past."; qbIn.focus(); return; }
    if (!b || b <= a) { qbErr.textContent = "Check-out must be after check-in."; qbOut.focus(); return; }
    qbErr.textContent = "";
    fIn.value = qbIn.value;
    fOut.min = toISO(addDays(a, 1));
    fOut.value = qbOut.value;
    var g = parseInt($("#qb-guests").value, 10);
    fAdults.value = String(g);
    updateNights(); saveDraft();
    openBookSheet();
    setTimeout(function () { (fRoom.value ? fName : fRoom).focus({ preventScroll: true }); }, 350);
  });

  /* ---------- "Book this room" buttons ---------- */
  $$("[data-room]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      fRoom.value = btn.getAttribute("data-room");
      setError(fRoom, "");
      updateAvailability();
      saveDraft();
      openBookSheet();
      setTimeout(function () { (fIn.value ? fName : fIn).focus({ preventScroll: true }); }, 350);
      if (fRoom.value) toast(fRoom.value + " selected");
    });
  });

  /* ---------- Copy address ---------- */
  $("#copy-address").addEventListener("click", function () {
    copyText("PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300, Philippines")
      .then(function () { toast("Address copied"); }, function () { toast("Couldn't copy the address"); });
  });

  /* ---------- Gallery + lightbox ---------- */
  var PHOTOS = [
    { src: "assets/img/rooftop-sunset.jpg", cap: "Rooftop dining at dusk" },
    { src: "assets/img/twin-room.jpg", cap: "Twin Room" },
    { src: "assets/img/double-room.jpg", cap: "Double Room" },
    { src: "assets/img/queen-room.jpg", cap: "Queen Room" },
    { src: "assets/img/twin-room-lamps.jpg", cap: "Twin Room with rattan lamps" },
    { src: "assets/img/twin-room-2.jpg", cap: "Twin Room, side view" },
    { src: "assets/img/rooftop-bar.jpg", cap: "Rooftop bar and lounge" },
    { src: "assets/img/courtyard.jpg", cap: "Garden courtyard" },
    { src: "assets/img/courtyard-2.jpg", cap: "Courtyard seating" },
    { src: "assets/img/hero-balinsasayaw.jpg", cap: "Balinsasayaw huts, a short walk away" }
  ];
  var ROOM_SETS = { twin: [1, 4, 5], double: [2], queen: [3] };

  var lb = $("#lightbox"), lbImg = $("#lb-img"), lbCap = $("#lb-cap");
  var set = [], pos = 0, lastFocus = null;

  function render() {
    var p = PHOTOS[set[pos]];
    lbImg.src = p.src;
    lbImg.alt = p.cap;
    lbCap.textContent = p.cap + (set.length > 1 ? "  ·  " + (pos + 1) + " / " + set.length : "");
    $(".lb-prev", lb).hidden = $(".lb-next", lb).hidden = set.length < 2;
  }
  function openLB(indices, start) {
    set = indices; pos = start || 0; lastFocus = document.activeElement;
    render();
    if (typeof lb.showModal === "function") lb.showModal(); else lb.setAttribute("open", "");
    document.body.style.overflow = "hidden";
  }
  function closeLB() {
    if (lb.open && typeof lb.close === "function") lb.close(); else lb.removeAttribute("open");
  }
  lb.addEventListener("close", function () {
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  });
  function step(d) { pos = (pos + d + set.length) % set.length; render(); }

  $(".lb-close", lb).addEventListener("click", closeLB);
  $(".lb-prev", lb).addEventListener("click", function () { step(-1); });
  $(".lb-next", lb).addEventListener("click", function () { step(1); });
  lb.addEventListener("click", function (e) { if (e.target === lb || e.target.tagName === "FIGURE") closeLB(); });
  lb.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  });
  // swipe
  var sx = null;
  lb.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (sx == null) return;
    var dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    sx = null;
  });

  var all = PHOTOS.map(function (_, i) { return i; });
  $$(".g-item").forEach(function (b) {
    b.addEventListener("click", function () { openLB(all, +b.getAttribute("data-index")); });
  });
  $$("[data-gallery]").forEach(function (b) {
    b.addEventListener("click", function () { openLB(ROOM_SETS[b.getAttribute("data-gallery")] || [0], 0); });
  });

  /* ---------- Gallery: scroll-driven strip ---------- */
  var gallery = $("#gallery"), track = $("#gallery-track"), viewport = $("#gallery-viewport");
  var gpNow = $("#gp-now"), gpFill = $("#gp-fill");
  var items = $$(".g-item", track);
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var travel = 0, ticking = false;

  function pinned() { return gallery.classList.contains("is-pinned"); }

  function measure() {
    if (reduce.matches || window.innerWidth < 720) {
      gallery.classList.remove("is-pinned");
      gallery.style.height = "";
      track.style.transform = "";
      return;
    }
    gallery.classList.add("is-pinned");
    travel = Math.max(0, track.scrollWidth - window.innerWidth);
    gallery.style.height = (window.innerHeight + travel) + "px";
    update();
  }

  function update() {
    ticking = false;
    if (!pinned()) return;
    var top = gallery.getBoundingClientRect().top;
    var p = travel ? Math.min(1, Math.max(0, -top / travel)) : 0;
    track.style.transform = "translate3d(" + (-p * travel).toFixed(1) + "px,0,0)";
    gpFill.style.transform = "scaleX(" + p.toFixed(4) + ")";
    var vw = window.innerWidth, best = 0, bestD = Infinity;
    items.forEach(function (it, i) {
      var r = it.getBoundingClientRect();
      var c = (r.left + r.width / 2 - vw / 2) / vw; // distance from centre, about -1..1
      var img = it.firstElementChild;
      img.style.setProperty("--px", (c * -6).toFixed(2) + "%");
      img.style.setProperty("--sc", (1 + Math.min(Math.abs(c), 1) * 0.06).toFixed(3));
      if (Math.abs(c) < bestD) { bestD = Math.abs(c); best = i; }
    });
    gpNow.textContent = (best < 9 ? "0" : "") + (best + 1);
  }

  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  viewport.addEventListener("scroll", function () {
    var max = viewport.scrollWidth - viewport.clientWidth;
    var p = max > 0 ? viewport.scrollLeft / max : 0;
    gpFill.style.transform = "scaleX(" + p.toFixed(4) + ")";
    gpNow.textContent = "0" + (Math.round(p * (items.length - 1)) + 1);
  }, { passive: true });
  window.addEventListener("resize", measure);
  if (reduce.addEventListener) reduce.addEventListener("change", measure);
  $$("img", track).forEach(function (im) { if (!im.complete) im.addEventListener("load", measure); });
  measure();

  // Keyboard: focusing a photo scrolls the page so that photo slides into view
  items.forEach(function (it, i) {
    it.addEventListener("focus", function () {
      if (!pinned() || items.length < 2) return;
      var y = gallery.offsetTop + travel * (i / (items.length - 1));
      window.scrollTo({ top: y, behavior: "smooth" });
    });
  });

  // Reduced-motion fallback: arrow buttons scroll the strip sideways
  $$("[data-scroll]").forEach(function (b) {
    b.addEventListener("click", function () {
      viewport.scrollBy({ left: +b.getAttribute("data-scroll") * viewport.clientWidth * 0.8, behavior: "smooth" });
    });
  });

  /* ---------- Custom select popup (desktop pointer only) ----------
     Native closed control keeps its styling; this replaces only the
     dated native option list for mouse users. Keyboard and touch users
     keep the fully accessible native <select>. */
  (function customSelects() {
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    var open = null;

    function close(focusSel) {
      if (!open) return;
      var o = open; open = null;
      o.panel.remove();
      o.select.removeAttribute("aria-expanded");
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (focusSel) o.select.focus();
    }
    function place() {
      if (!open) return;
      var r = open.select.getBoundingClientRect(), p = open.panel;
      p.style.minWidth = r.width + "px";
      p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - p.offsetWidth - 8)) + "px";
      var below = window.innerHeight - r.bottom;
      p.style.top = (below < p.offsetHeight + 12 && r.top > p.offsetHeight + 12
        ? r.top - p.offsetHeight - 6 : r.bottom + 6) + "px";
    }
    function onDocDown(e) {
      if (open && !open.panel.contains(e.target) && e.target !== open.select) close(false);
    }
    function setActive(i) {
      if (!open) return;
      open.opts.forEach(function (el, j) { el.classList.toggle("is-active", j === i); });
      open.active = i;
      if (open.opts[i]) open.opts[i].scrollIntoView({ block: "nearest" });
    }
    function move(d) {
      if (!open) return;
      var n = open.opts.length, i = open.active;
      for (var k = 0; k < n; k++) { i = (i + d + n) % n; if (!open.opts[i].classList.contains("is-disabled")) { setActive(i); return; } }
    }
    function commit(i) {
      if (!open) return;
      var el = open.opts[i], sel = open.select;
      if (!el || el.classList.contains("is-disabled")) return;
      if (sel.value !== el.getAttribute("data-value")) {
        sel.value = el.getAttribute("data-value");
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      close(true);
    }
    function openFor(sel) {
      close(false);
      var panel = document.createElement("ul");
      panel.className = "cs-panel";
      panel.setAttribute("aria-hidden", "true");
      panel.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep focus on select
      var opts = [], selIdx = 0;
      Array.prototype.forEach.call(sel.options, function (o) {
        var li = document.createElement("li");
        li.className = "cs-opt";
        if (o.disabled) li.classList.add("is-disabled");
        if (o.selected) { li.classList.add("is-selected"); selIdx = opts.length; }
        li.setAttribute("data-value", o.value);
        li.textContent = o.textContent;
        li.addEventListener("click", function () { commit(opts.indexOf(li)); });
        li.addEventListener("mousemove", function () { setActive(opts.indexOf(li)); });
        panel.appendChild(li);
        opts.push(li);
      });
      (document.querySelector("dialog[open]") || document.body).appendChild(panel);
      sel.setAttribute("aria-expanded", "true");
      open = { select: sel, panel: panel, opts: opts, active: selIdx };
      place(); setActive(selIdx);
      document.addEventListener("pointerdown", onDocDown, true);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
    }
    function enhance(sel) {
      sel.addEventListener("mousedown", function (e) {
        if (!fine.matches) return;
        e.preventDefault();
        if (open && open.select === sel) close(true); else { sel.focus(); openFor(sel); }
      });
      sel.addEventListener("keydown", function (e) {
        if (!(open && open.select === sel)) return;
        if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        else if (e.key === "Home") { e.preventDefault(); setActive(0); }
        else if (e.key === "End") { e.preventDefault(); setActive(open.opts.length - 1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); commit(open.active); }
        else if (e.key === "Escape") { e.preventDefault(); close(true); }
      });
      sel.addEventListener("blur", function () {
        setTimeout(function () { if (open && open.select === sel && document.activeElement !== sel) close(false); }, 0);
      });
    }
    ["#qb-guests", "#f-room"].forEach(function (s) { var el = $(s); if (el) enhance(el); });
    if (fine.addEventListener) fine.addEventListener("change", function () { if (!fine.matches) close(false); });
  })();

  /* ---------- Custom date picker (desktop pointer only) ----------
     Replaces only the dated native calendar popup for mouse users; the
     native <input type="date"> stays the control for keyboard and touch
     and remains the single source of truth (we set .value + fire change). */
  (function customDates() {
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    var WD = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    var MON = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    var ARROW_L = "M13 5l-5 5 5 5", ARROW_R = "M8 5l5 5-5 5";
    var open = null;

    function svg(d) {
      return '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + d + '"/></svg>';
    }
    function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
    function minOf(i) { return i.min ? fromISO(i.min) : null; }
    function maxOf(i) { return i.max ? fromISO(i.max) : null; }
    function disabled(d) {
      var mn = minOf(open.input), mx = maxOf(open.input);
      return (mn && d < mn) || (mx && d > mx);
    }

    function close(focus) {
      if (!open) return;
      var o = open; open = null;
      o.panel.remove();
      o.input.removeAttribute("aria-expanded");
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (focus) o.input.focus();
    }
    function place() {
      if (!open) return;
      var r = open.input.getBoundingClientRect(), p = open.panel;
      p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - p.offsetWidth - 8)) + "px";
      var below = window.innerHeight - r.bottom;
      p.style.top = (below < p.offsetHeight + 12 && r.top > p.offsetHeight + 12
        ? r.top - p.offsetHeight - 6 : r.bottom + 6) + "px";
    }
    function onDocDown(e) {
      if (open && !open.panel.contains(e.target) && e.target !== open.input) close(false);
    }
    function pick(d) {
      if (!open || disabled(d)) return;
      var inp = open.input;
      inp.value = toISO(d);
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      close(true);
    }
    function moveActive(days) {
      if (!open) return;
      open.active = addDays(open.active, days);
      if (open.active.getMonth() !== open.view.getMonth() || open.active.getFullYear() !== open.view.getFullYear()) {
        open.view = startOfMonth(open.active);
      }
      build();
    }
    function setMonth(delta) {
      if (!open) return;
      open.view = new Date(open.view.getFullYear(), open.view.getMonth() + delta, 1);
      build();
    }
    function build() {
      var p = open.panel, view = open.view;
      p.innerHTML = "";
      var head = document.createElement("div");
      head.className = "cd-head";
      head.innerHTML = '<span class="cd-title">' + MON[view.getMonth()] + " " + view.getFullYear() + "</span>" +
        '<span class="cd-nav"><button type="button" data-mv="-1" aria-label="Previous month">' + svg(ARROW_L) +
        '</button><button type="button" data-mv="1" aria-label="Next month">' + svg(ARROW_R) + "</button></span>";
      p.appendChild(head);

      var grid = document.createElement("div");
      grid.className = "cd-grid";
      WD.forEach(function (w) { var c = document.createElement("div"); c.className = "cd-dow"; c.textContent = w; grid.appendChild(c); });
      var first = startOfMonth(view);
      var start = addDays(first, -first.getDay());
      var selISO = open.input.value, activeISO = toISO(open.active);
      for (var i = 0; i < 42; i++) {
        var d = addDays(start, i);
        var b = document.createElement("button");
        b.type = "button"; b.className = "cd-day"; b.textContent = d.getDate();
        if (d.getMonth() !== view.getMonth()) b.classList.add("is-out");
        if (disabled(d)) b.disabled = true;
        if (toISO(d) === todayISO) b.classList.add("is-today");
        if (selISO && toISO(d) === selISO) b.classList.add("is-selected");
        if (toISO(d) === activeISO) b.classList.add("is-active");
        (function (dd) { b.addEventListener("click", function () { pick(dd); }); })(d);
        grid.appendChild(b);
      }
      p.appendChild(grid);

      var foot = document.createElement("div");
      foot.className = "cd-foot";
      foot.innerHTML = '<button type="button" data-act="clear">Clear</button><button type="button" data-act="today">Today</button>';
      p.appendChild(foot);

      head.querySelectorAll("[data-mv]").forEach(function (btn) {
        btn.addEventListener("click", function () { setMonth(+btn.getAttribute("data-mv")); });
      });
      foot.querySelector('[data-act="clear"]').addEventListener("click", function () {
        open.input.value = ""; open.input.dispatchEvent(new Event("change", { bubbles: true })); close(true);
      });
      foot.querySelector('[data-act="today"]').addEventListener("click", function () {
        if (disabled(today)) return; pick(today);
      });
      place();
    }
    function openFor(input) {
      close(false);
      var panel = document.createElement("div");
      panel.className = "cd-panel";
      panel.setAttribute("aria-hidden", "true");
      panel.addEventListener("mousedown", function (e) { e.preventDefault(); });
      (document.querySelector("dialog[open]") || document.body).appendChild(panel);
      var val = fromISO(input.value), mn = minOf(input);
      var active = val || (mn && mn > today ? mn : today);
      open = { input: input, panel: panel, view: startOfMonth(active), active: active };
      input.setAttribute("aria-expanded", "true");
      build();
      document.addEventListener("pointerdown", onDocDown, true);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
    }
    function enhance(input) {
      input.addEventListener("mousedown", function (e) {
        if (!fine.matches) return;
        e.preventDefault();
        if (open && open.input === input) close(true); else { input.focus(); openFor(input); }
      });
      input.addEventListener("keydown", function (e) {
        if (!(open && open.input === input)) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); moveActive(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); moveActive(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-7); }
        else if (e.key === "ArrowDown") { e.preventDefault(); moveActive(7); }
        else if (e.key === "PageUp") { e.preventDefault(); setMonth(-1); }
        else if (e.key === "PageDown") { e.preventDefault(); setMonth(1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(open.active); }
        else if (e.key === "Escape") { e.preventDefault(); close(true); }
      });
      input.addEventListener("blur", function () {
        setTimeout(function () { if (open && open.input === input && document.activeElement !== input) close(false); }, 0);
      });
    }
    ["#qb-in", "#qb-out", "#f-in", "#f-out"].forEach(function (s) { var el = $(s); if (el) enhance(el); });
    if (fine.addEventListener) fine.addEventListener("change", function () { if (!fine.matches) close(false); });
  })();

  /* ---------- Booking modal (desktop) / bottom sheet (phone) ----------
     One dialog hosts the booking card: moved in on open, returned on close.
     Opened by Check availability, the room buttons, and once per session. */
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
      } else if (!sessionStorage.getItem("tgb-sheet-seen")) {
        sessionStorage.setItem("tgb-sheet-seen", "1");
        window.addEventListener("load", function () { setTimeout(function () { openBookSheet(); }, 900); });
      }
    } catch (e) { /* storage blocked: skip auto-open */ }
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

  /* ---------- Booking wizard: Dates -> Details -> Payment ---------- */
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
    var errs = [];
    var a = fromISO(fIn.value), b = fromISO(fOut.value);
    $$("[aria-invalid]", wizSteps[0]).forEach(function (el) { setError(el, ""); });
    if (!a) errs.push([fIn, "Choose a check-in date."]);
    else if (a < today) errs.push([fIn, "Check-in can't be in the past."]);
    if (!b) errs.push([fOut, "Choose a check-out date."]);
    else if (a && b <= a) errs.push([fOut, "Check-out must be after check-in."]);
    if (!fRoom.value) errs.push([fRoom, "Choose a room, or pick “Not sure yet”."]);
    else if (a && b && b > a && ROOMS.some(function (x) { return x.name === fRoom.value; }) && !isFree(fRoom.value, a, b))
      errs.push([fRoom, fRoom.value + " is booked for these dates. Choose another room or change your dates."]);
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
          formError.textContent = "";
          var req = buildRequest();
          populateReview(req);
          postBooking(req);
          wizShow(3);
          return;
        }
        if (to === 4) { wizShow(4); return; }
      } else if (bk) { wizShow(+bk.getAttribute("data-back")); }
    });
  }

  /* ---------- Payment step (GCash QR Ph / PayPal), driven by Continue ---------- */
  (function paymentChoice() {
    var opts = $$(".pay-opt");
    if (!opts.length) return;
    var panels = { gcash: $("#pay-gcash"), paypal: $("#pay-paypal") };
    // In-site QR Ph: fetch a QR from our backend, show it here, poll until paid.
    var qrPoll = null;
    function stopPoll() { if (qrPoll) { clearInterval(qrPoll); qrPoll = null; } }
    function setQrStatus(text, cls) {
      var s = $("#qr-status"); if (!s) return;
      s.textContent = text;
      s.classList.toggle("is-paid", cls === "paid");
      s.classList.toggle("is-expired", cls === "expired");
    }
    function resetQr() {
      stopPoll();
      var box = $("#qr-box"); if (box) { box.hidden = true; box.classList.remove("is-loading"); }
      var img = $("#qr-img"); if (img) img.removeAttribute("src");
      var hint = $("#gcash-hint"); if (hint) hint.hidden = false;
      setQrStatus("Waiting for your payment\u2026", "");
    }
    function pollStatus(intentId) {
      stopPoll();
      qrPoll = setInterval(function () {
        fetch(STATUS_URL + encodeURIComponent(intentId))
          .then(function (r) { return r.json(); })
          .then(function (j) {
            if (j.status === "succeeded") {
              stopPoll();
              setQrStatus("Paid \u2014 your booking is confirmed.", "paid");
              toast("Payment received. Booking confirmed!");
            } else if (j.status === "awaiting_payment_method") {
              stopPoll();
              setQrStatus("QR expired. Tap Continue for a new code.", "expired");
            }
          })
          .catch(function () { /* transient: keep polling */ });
      }, 4000);
    }
    function startQrph() {
      if (!QRPH_URL) { toast("Online payment is being set up. Please contact us to pay."); return; }
      var ref = current ? current.ref : "";
      var room = (fRoom && fRoom.value) ? fRoom.value : "";
      stopPoll();
      var box = $("#qr-box"); if (box) { box.hidden = false; box.classList.add("is-loading"); }
      var img = $("#qr-img"); if (img) img.removeAttribute("src");
      var hint = $("#gcash-hint"); if (hint) hint.hidden = true;
      setQrStatus("Generating QR\u2026", "");
      fetch(QRPH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: ref, room: room })
      }).then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, j: j }; });
      }).then(function (x) {
        if (!x.ok || !x.j || !x.j.qr) throw new Error((x.j && x.j.error) || "Could not generate the QR code.");
        if (img) {
          img.onload = function () { if (box) box.classList.remove("is-loading"); };
          img.src = x.j.qr;
        } else if (box) { box.classList.remove("is-loading"); }
        var amt = $("#qr-amount");
        if (amt && typeof x.j.amount === "number") amt.textContent = "Pay " + (x.j.currency || "PHP") + " " + (x.j.amount / 100).toFixed(2) + " deposit";
        setQrStatus("Waiting for your payment\u2026", "");
        if (x.j.intentId) pollStatus(x.j.intentId);
      }).catch(function (err) {
        if (box) { box.classList.remove("is-loading"); box.hidden = true; }
        toast(err.message || "Online payment is unavailable right now. Please contact us to pay.");
      });
    }
    if (bookSheet) bookSheet.addEventListener("close", resetQr);
    var payContinue = $("#pay-continue");
    if (payContinue) payContinue.addEventListener("click", function () {
      var sel = $(".pay-opt[aria-pressed='true']");
      var method = sel ? sel.getAttribute("data-pay") : "";
      if (!method) { toast("Choose GCash or PayPal first."); return; }
      if (method === "gcash") startQrph();
      else if (method === "paypal") {
        if (PAYPAL_LINK) window.open(PAYPAL_LINK, "_blank", "noopener");
        else toast("PayPal is being set up. Please choose GCash.");
      }
    });
    opts.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-pay");
        resetQr();
        opts.forEach(function (o) { o.setAttribute("aria-pressed", String(o === btn)); });
        Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== key); });
      });
    });
  })();

  /* ---------- Live availability + pending booking (backend) ----------
     Confirmed bookings from the backend block a room for everyone. With no
     API_BASE the page keeps its built-in sample data (demo only). */
  function refreshAvailabilityUI() { updateAvailability(); }
  function loadAvailability() {
    if (!AVAILABILITY_URL) return;
    fetch(AVAILABILITY_URL)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.booked) return;
        BOOKED.length = 0;
        d.booked.forEach(function (b) {
          var f = fromISO(b.checkin), t = fromISO(b.checkout);
          if (f && t) BOOKED.push({ room: b.room, from: f, to: t });
        });
        refreshAvailabilityUI();
      })
      .catch(function () { /* offline: leave current availability */ });
  }
  function postBooking(req) {
    if (!BOOKINGS_URL) return;
    fetch(BOOKINGS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference: req.ref,
        room: fRoom.value,
        checkin: fIn.value,
        checkout: fOut.value,
        guest_name: fName.value.trim(),
        phone: fPhone.value.trim(),
        email: fEmail.value.trim() || null,
        adults: parseInt(fAdults.value, 10) || 1,
        children: fKids.value === "" ? 0 : (parseInt(fKids.value, 10) || 0),
        notes: fNotes.value.trim() || null
      })
    }).catch(function () { /* request still goes by email/SMS */ });
  }
  if (API_BASE) { BOOKED.length = 0; refreshAvailabilityUI(); }
  loadAvailability();

  /* ---------- Booking lookup (guest status check) ---------- */
  var lkForm = $("#lookup-form");
  var lkRef = $("#lk-ref");
  var lkEmail = $("#lk-email");
  var lkError = $("#lk-error");
  var lkResult = $("#lk-result");
  var lkDetails = $("#lk-details");
  var lkNote = $("#lk-note");

  if (lkForm && LOOKUP_URL) {
    lkForm.addEventListener("submit", function (e) {
      e.preventDefault();
      lkError.textContent = "";
      lkResult.hidden = true;
      lkDetails.innerHTML = "";

      var ref = lkRef.value.trim().toUpperCase();
      var email = lkEmail.value.trim().toLowerCase();
      if (!ref || !email) {
        lkError.textContent = "Both reference and email are required.";
        return;
      }

      fetch(LOOKUP_URL + "?reference=" + encodeURIComponent(ref) + "&email=" + encodeURIComponent(email))
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) {
            lkError.textContent = (x.j && x.j.error) || "Booking not found. Check your reference and email.";
            return;
          }
          var b = x.j;
          lkDetails.innerHTML = "";
          var rows = [
            ["Reference", b.reference],
            ["Status", b.status.charAt(0).toUpperCase() + b.status.slice(1)],
            ["Room", b.room],
            ["Check-in", b.checkin],
            ["Check-out", b.checkout],
            ["Guests", b.adults + " adult" + (b.adults === 1 ? "" : "s") + (b.children ? ", " + b.children + " child" + (b.children === 1 ? "" : "ren") : "")],
            ["Name", b.guest_name],
            ["Mobile", b.phone],
            ["Email", b.email],
            ["Created", new Date(b.created_at).toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" })]
          ];
          if (b.notes) rows.push(["Requests", b.notes]);
          rows.forEach(function (r) {
            var wrap = document.createElement("div");
            var dt = document.createElement("dt"); dt.textContent = r[0];
            var dd = document.createElement("dd"); dd.textContent = r[1];
            wrap.appendChild(dt); wrap.appendChild(dd); lkDetails.appendChild(wrap);
          });
          if (b.status === "pending") {
            lkNote.textContent = "Your booking is pending. It will be confirmed once payment is received.";
          } else if (b.status === "confirmed") {
            lkNote.textContent = "Your booking is confirmed. We look forward to hosting you!";
          } else if (b.status === "cancelled") {
            lkNote.textContent = "This booking was cancelled. Contact us if you have questions.";
          } else {
            lkNote.textContent = "";
          }
          lkResult.hidden = false;
          lkResult.scrollIntoView({ behavior: "smooth", block: "nearest" });
        })
        .catch(function () {
          lkError.textContent = "Could not reach the server. Please try again.";
        });
    });
  }

  /* ---------- Owner console direct link (in footer, nav) ---------- */
  $$(".admin-link").forEach(function (link) {
    if (lookupLimiter && "URL" in window && location.hostname === "localhost") {
      link.href = "http://localhost:3000/admin";
    } else if (lookupLimiter && "URL" in window && location.hostname === "top-aquamarine-boar-39.hostingersite.com") {
      link.href = "https://top-aquamarine-boar-39.hostingersite.com/admin";
    }
  });

  /* ---------- Clean URLs (no #hash) ----------
     On the live site: yourdomain.com/rooms, /book, /gallery ...
     (.htaccess serves index.html for these paths).
     Opened from disk (file://): links scroll without adding #. */
  var SECTIONS = ["about", "rooms", "dining", "gallery", "book", "lookup", "location", "contact"];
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
