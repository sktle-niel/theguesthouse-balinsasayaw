import { initStayDraft } from "./lib/stayDraft.js?v=20261207.20";
import { toISO, fromISO, addDays, isStayLengthValid, MAX_STAY_NIGHTS, todayInPalawanISO } from "./lib/dates.js?v=20261207.18";
import { readRoomSearch, saveRoomSearch } from "./lib/roomSearch.js?v=20261207.20";
import { initGallery } from "./components/gallery.js?v=20261207.14";
import { initCustomSelects } from "./components/customSelects.js?v=20261207.14";
import { initQuickBooking } from "./components/quickBooking.js?v=20261207.20";
import { renderPropertyCards } from "./components/propertyCards.js?v=20261207.14";
import { PROPERTIES, propertyById } from "./lib/catalog.js?v=20261207.14";

/* Balinsasayaw Stays booking page. Booking and payment state live in the API. */
(function () {
  "use strict";

  document.documentElement.classList.add("js");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // The hotel and API use Palawan dates, regardless of the visitor's timezone.
  var todayISO = todayInPalawanISO();
  var today = fromISO(todayISO);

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
  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle("is-solid", y > 40 || nav.classList.contains("is-open"));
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

  /* ---------- Quick book (hero) ---------- */
  var qb = $("#quickbook"), qbIn = $("#qb-in"), qbOut = $("#qb-out"), qbErr = $("#qb-error");
  renderPropertyCards($("#property-grid"), PROPERTIES);
  initStayDraft(qb, $("#consent"));
  var savedSearch = readRoomSearch();
  if (savedSearch && fromISO(savedSearch.checkin) >= today) {
    $("#qb-property").value = savedSearch.property;
    qbIn.value = savedSearch.checkin;
    qbOut.value = savedSearch.checkout;
    $("#qb-adults").value = String(savedSearch.adults);
    $("#qb-children").value = String(savedSearch.children);
  }
  if (fromISO(qbIn.value) && fromISO(qbIn.value) < today) {
    qbIn.value = "";
    qbOut.value = "";
  }
  qbIn.min = todayISO;
  qbOut.min = toISO(addDays(fromISO(qbIn.value) || today, 1));
  var guestPicker = initQuickBooking({ today: today, checkinInput: qbIn, checkoutInput: qbOut,
    adultsInput: $("#qb-adults"), childrenInput: $("#qb-children") });
  function syncOutMin(inEl, outEl) {
    var checkin = fromISO(inEl.value);
    if (!checkin) return;
    outEl.min = toISO(addDays(checkin, 1));
    if (!fromISO(outEl.value) || outEl.value < outEl.min) outEl.value = outEl.min;
  }
  qbIn.addEventListener("change", function () { syncOutMin(qbIn, qbOut); qbErr.textContent = ""; });
  qbOut.addEventListener("change", function () { qbErr.textContent = ""; });

  function rememberHeroSearch() {
    var a = fromISO(qbIn.value), b = fromISO(qbOut.value);
    if (!isStayLengthValid(a, b) || a < today) return false;
    var guests = guestPicker.getGuests();
    return saveRoomSearch({ property: $("#qb-property").value, checkin: qbIn.value,
      checkout: qbOut.value, adults: guests.adults, children: guests.children });
  }

  qb.addEventListener("submit", function (e) {
    e.preventDefault();
    var a = fromISO(qbIn.value), b = fromISO(qbOut.value);
    if (!a) { qbErr.textContent = "Choose a check-in date."; guestPicker.showDates(); return; }
    if (a < today) { qbErr.textContent = "Check-in can't be in the past."; guestPicker.showDates(); return; }
    if (!isStayLengthValid(a, b)) { qbErr.textContent = "Choose a check-out 1 to " + MAX_STAY_NIGHTS + " nights after check-in."; guestPicker.showDates(); return; }
    qbErr.textContent = "";
    if (!rememberHeroSearch()) { qbErr.textContent = "Your dates could not be carried to the room page. Please enable session storage and try again."; return; }
    window.location.assign("rooms.html");
  });
  $(".header-book").addEventListener("click", rememberHeroSearch);

  $$("[data-property]").forEach(function (link) {
    link.addEventListener("click", function () { if (propertyById(link.dataset.property)) $("#qb-property").value = link.dataset.property; });
  });

  /* ---------- Copy address ---------- */
  $("#copy-address").addEventListener("click", function () {
    copyText("PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300, Philippines")
      .then(function () { toast("Address copied"); }, function () { toast("Couldn't copy the address"); });
  });

  var reduce = initGallery();

  initCustomSelects(["#qb-property"]);

  // Floating entry to the same room search after the hero scrolls away.
  var bookFab = $(".book-fab");
  var qbBtn = $(".qb-submit");
  if (bookFab) {
    bookFab.addEventListener("click", function () { rememberHeroSearch(); window.location.assign("rooms.html"); });
    if (qbBtn && "IntersectionObserver" in window) {
      var fabIo = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { bookFab.classList.toggle("is-shown", !en.isIntersecting); });
      }, { rootMargin: "0px 0px -40px 0px" });
      fabIo.observe(qbBtn);
    }
  }

  /* ---------- Clean URLs (no #hash) ----------
     On the live site: yourdomain.com/gallery ...
     (.htaccess serves index.html for these paths).
     Opened from disk (file://): links scroll without adding #. */
  var SECTIONS = ["about", "stays", "dining", "gallery", "location", "contact"];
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
    if (a.classList.contains("skip")) { var f = $("#qb-dates-trigger"); if (f) f.focus({ preventScroll: true }); }
  });

  window.addEventListener("popstate", function () {
    scrollToSection(idFromLocation() || "top", true);
  });

  // Deep link on first load.
  var startId = idFromLocation();
  if (startId) {
    setUrl(startId, false);
    window.addEventListener("load", function () { scrollToSection(startId, false); });
  } else if (isHttp && /\/index\.html$/.test(location.pathname)) {
    history.replaceState(null, "", location.pathname.replace(/index\.html$/, "") + location.search);
  }
})();
