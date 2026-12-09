import { createBookingApi } from "../lib/bookingApi.js?v=20261209.44";
import { propertyById, validPromotion, validRoomId } from "../lib/catalog.js?v=20261209.32";
import { todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { featuredPosterUrl } from "../lib/featuredPromos.js?v=20261209.39";
import { previewCatalogChangeKey } from "../lib/previewRoomCatalog.js?v=20261209.44";
import { API_BASE, isLocalPreview } from "../lib/siteConfig.js?v=20261207.22";

const slideDuration = 4000;
const refreshInterval = 30_000;
const transitionTiming = { duration: 280, easing: "cubic-bezier(.2, .65, .3, 1)" };

function readOffers(records, today) {
  const properties = new Set();
  return records.flatMap((record) => {
    const property = propertyById(record?.property);
    const promo = record?.promotion;
    if (!property || properties.has(property.id) || !validPromotion(promo) || promo.end < today ||
        (record.roomId !== null && !validRoomId(record.roomId, property.id))) return [];
    properties.add(property.id);
    const id = JSON.stringify([property.id, record.roomId, promo.start, promo.end, promo.percent, record.revision]);
    return [{ id, property, record }];
  });
}

function releasePoster(url) {
  if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}

async function loadPoster({ id, property, record }) {
  const url = featuredPosterUrl(record, API_BASE);
  if (!url) return null;
  const photo = new Image();
  photo.className = "home-promo-photo";
  photo.alt = `Promo poster for ${property.shortName}`;
  photo.src = url;
  try {
    await photo.decode();
    return { id, photo, url };
  } catch {
    releasePoster(url);
    return null;
  }
}

export function initHomePromo(dialog, trigger) {
  if (!dialog?.showModal || !trigger) return;

  const api = createBookingApi(API_BASE);
  const controls = dialog.querySelector(".home-promo-carousel");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const posters = new Map();
  const loading = new Set();
  let catalogOffers = new Map();
  let slides = [];
  let photo = dialog.querySelector(".home-promo-photo");
  let index = 0;
  let rotationTimer;
  let refreshTimer;
  let slideAnimation;
  let autoOpen = true;
  let requestVersion = 0;
  let request;

  function showSlide() {
    const nextPhoto = slides[index].photo;
    if (photo === nextPhoto) return;
    dialog.style.setProperty("--poster-ratio", String(nextPhoto.naturalWidth / nextPhoto.naturalHeight));
    photo.replaceWith(nextPhoto);
    photo = nextPhoto;
  }

  function scheduleRotation() {
    clearTimeout(rotationTimer);
    if (dialog.open && !document.hidden && !reducedMotion.matches && slides.length > 1) {
      rotationTimer = setTimeout(() => move(1), slideDuration);
    }
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    if (dialog.open && !document.hidden) refreshTimer = setTimeout(refresh, refreshInterval);
  }

  function move(step) {
    if (slides.length < 2) return;
    index = (index + step + slides.length) % slides.length;
    slideAnimation?.cancel();
    showSlide();
    if (!reducedMotion.matches && typeof photo.animate === "function") {
      slideAnimation = photo.animate([
        { opacity: .4, transform: `translateX(${step * 10}px)` },
        { opacity: 1, transform: "translateX(0)" },
      ], transitionTiming);
    }
    scheduleRotation();
  }

  function openPromo() {
    if (!slides.length || document.querySelector("dialog[open]")) return;
    autoOpen = false;
    index = 0;
    showSlide();
    dialog.showModal();
    scheduleRotation();
    scheduleRefresh();
  }

  function updateSlides() {
    const selected = slides[index];
    const next = [...catalogOffers.keys()].map((id) => posters.get(id)).filter(Boolean);
    const changed = next.length !== slides.length || next.some((item, position) => item !== slides[position]);
    slides = next;
    index = Math.max(0, slides.indexOf(selected));
    controls.hidden = slides.length < 2;
    trigger.hidden = slides.length === 0;
    if (!slides.length && dialog.open) dialog.close();
    else if (slides.length && dialog.open) {
      showSlide();
      if (changed) scheduleRotation();
    } else if (autoOpen && !document.hidden) openPromo();
  }

  async function preparePoster(offer) {
    loading.add(offer.id);
    const poster = await loadPoster(offer);
    loading.delete(offer.id);
    if (!poster) return;
    if (!catalogOffers.has(offer.id)) {
      releasePoster(poster.url);
      return;
    }
    posters.set(offer.id, poster);
    updateSlides();
  }

  function applyCatalog(records) {
    catalogOffers = new Map(readOffers(records, todayInPalawanISO()).map((offer) => [offer.id, offer]));
    for (const [id, poster] of posters) {
      if (!catalogOffers.has(id)) {
        releasePoster(poster.url);
        posters.delete(id);
      }
    }
    updateSlides();
    for (const offer of catalogOffers.values()) {
      if (!posters.has(offer.id) && !loading.has(offer.id)) void preparePoster(offer);
    }
  }

  function refresh(force = false) {
    if (request && !force) return request;
    const version = ++requestVersion;
    request = api.catalog().then((catalog) => {
      if (version !== requestVersion || !Array.isArray(catalog?.featuredPromotions)) return false;
      applyCatalog(catalog.featuredPromotions);
      return true;
    }).catch(() => false).finally(() => {
      if (version !== requestVersion) return;
      request = null;
      scheduleRefresh();
    });
    return request;
  }

  controls.querySelector("[data-promo-prev]").addEventListener("click", () => move(-1));
  controls.querySelector("[data-promo-next]").addEventListener("click", () => move(1));
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) slideAnimation?.cancel();
    scheduleRotation();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
    scheduleRotation();
    scheduleRefresh();
  });
  window.addEventListener("focus", () => { if (!document.hidden) void refresh(); });
  window.addEventListener("pageshow", (event) => { if (event.persisted) void refresh(); });
  if (isLocalPreview) window.addEventListener("storage", (event) => {
    if (event.key === previewCatalogChangeKey) void refresh(true);
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    clearTimeout(rotationTimer);
    clearTimeout(refreshTimer);
    slideAnimation?.cancel();
  });
  trigger.addEventListener("click", async () => {
    if (await refresh()) openPromo();
  });
  void refresh();
}
