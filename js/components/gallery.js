import { trackSkeletonImage } from "../lib/skeleton.js?v=20261210.2";

export function initGallery() {
  const gallery = document.querySelector("#gallery");
  const viewport = gallery.querySelector("#gallery-viewport");
  const track = gallery.querySelector("#gallery-track");
  const controls = gallery.querySelector(".gallery-nav");
  const previousScroll = controls.querySelector('[data-scroll="-1"]');
  const nextScroll = controls.querySelector('[data-scroll="1"]');
  const items = Array.from(track.querySelectorAll(".g-item"));
  const photos = items.map((item) => {
    const image = item.querySelector("img");
    return { src: image.src, alt: image.alt, caption: item.querySelector(".g-cap").textContent };
  });
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const lightbox = document.querySelector("#lightbox");
  const image = lightbox.querySelector("#lb-img");
  const imageFrame = image.parentElement;
  const caption = lightbox.querySelector("#lb-cap");
  let current = 0;
  let opener = null;
  let swipeStart = null;

  function displayPhoto(index) {
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    image.alt = photo.alt;
    image.src = photo.src;
    trackSkeletonImage(image, imageFrame);
    caption.textContent = photo.caption;
  }

  items.forEach((item, index) => {
    item.addEventListener("click", () => {
      opener = item;
      displayPhoto(index);
      lightbox.showModal();
      document.body.classList.add("lightbox-open");
    });
  });
  lightbox.querySelector(".lb-close").addEventListener("click", () => lightbox.close());
  lightbox.querySelector(".lb-prev").addEventListener("click", () => displayPhoto(current - 1));
  lightbox.querySelector(".lb-next").addEventListener("click", () => displayPhoto(current + 1));
  lightbox.addEventListener("close", () => {
    document.body.classList.remove("lightbox-open");
    opener?.focus({ preventScroll: true });
  });
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox || event.target.tagName === "FIGURE") lightbox.close();
  });
  lightbox.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    displayPhoto(current + (event.key === "ArrowRight" ? 1 : -1));
  });
  lightbox.addEventListener("touchstart", (event) => {
    swipeStart = event.touches[0].clientX;
  }, { passive: true });
  lightbox.addEventListener("touchend", (event) => {
    if (swipeStart === null) return;
    const distance = event.changedTouches[0].clientX - swipeStart;
    if (Math.abs(distance) > 50) displayPhoto(current + (distance < 0 ? 1 : -1));
    swipeStart = null;
  }, { passive: true });
  lightbox.addEventListener("touchcancel", () => { swipeStart = null; });

  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-scroll]");
    if (!button) return;
    viewport.scrollBy({
      left: Number(button.dataset.scroll) * viewport.clientWidth * 0.8,
      behavior: reducedMotion.matches ? "auto" : "smooth"
    });
  });

  function updateControls() {
    const focused = document.activeElement;
    const maxScroll = viewport.scrollWidth - viewport.clientWidth;
    previousScroll.hidden = viewport.scrollLeft <= 1;
    nextScroll.hidden = viewport.scrollLeft >= maxScroll - 1;
    controls.hidden = previousScroll.hidden && nextScroll.hidden;

    if (focused === previousScroll && previousScroll.hidden) {
      (nextScroll.hidden ? items[0] : nextScroll)?.focus({ preventScroll: true });
    } else if (focused === nextScroll && nextScroll.hidden) {
      (previousScroll.hidden ? items[0] : previousScroll)?.focus({ preventScroll: true });
    }
  }
  viewport.addEventListener("scroll", updateControls, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    const resizeObserver = new ResizeObserver(updateControls);
    resizeObserver.observe(viewport);
    resizeObserver.observe(track);
  }
  updateControls();

  return reducedMotion;
}
