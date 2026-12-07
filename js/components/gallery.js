export function initGallery() {
  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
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

  return reduce;
}
