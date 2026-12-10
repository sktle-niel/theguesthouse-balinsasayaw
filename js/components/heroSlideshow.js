const SLIDE_DURATION = 5500;

export function initHeroSlideshow(frame, galleryPhotos) {
  if (!frame || !galleryPhotos.length) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = frame.querySelector(".is-current");
  const sources = [current.src, ...galleryPhotos.map((photo) => photo.src)];
  const slides = [current];
  let previous;
  let index = 0;
  let timer;
  let loading = false;
  let inView = true;

  function canRotate() {
    return !reducedMotion.matches && inView && !document.hidden;
  }

  function schedule() {
    clearTimeout(timer);
    if (canRotate() && !loading) timer = setTimeout(advance, SLIDE_DURATION);
  }

  async function advance() {
    if (!canRotate()) return;
    index = (index + 1) % sources.length;
    loading = true;
    try {
      let next = slides[index];
      if (!next) {
        next = new Image();
        next.className = "hero-img";
        next.alt = "";
        next.src = sources[index];
        await next.decode();
        frame.append(next);
        slides[index] = next;
      }
      if (!canRotate() || next === current) return;

      // Keep the outgoing photo opaque underneath the incoming fade.
      previous?.classList.remove("is-previous");
      previous = current;
      previous.classList.replace("is-current", "is-previous");
      current = next;
      current.classList.add("is-current");
      frame.classList.add("is-fading");
    } catch {
      // Keep showing the current photo if the next image fails to load.
    } finally {
      loading = false;
      schedule();
    }
  }

  reducedMotion.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    });
    observer.observe(frame);
  }

  schedule();
}
