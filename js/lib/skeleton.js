const pendingImages = new WeakMap();

export function setSkeletonLoading(region, skeleton, pending, hasContent = false) {
  region.setAttribute("aria-busy", String(pending));
  skeleton.hidden = !pending || hasContent;
}

export function trackSkeletonImage(image, surface = image) {
  pendingImages.get(image)?.();
  surface.classList.toggle("skeleton-media", !image.complete);
  if (image.complete) return;

  function clear() {
    surface.classList.remove("skeleton-media");
    image.removeEventListener("load", finish);
    image.removeEventListener("error", finish);
    pendingImages.delete(image);
  }

  function finish() {
    if (image.complete) clear();
  }

  pendingImages.set(image, clear);
  image.addEventListener("load", finish);
  image.addEventListener("error", finish);
}

export function trackSkeletonImages(root = document) {
  for (const image of root.querySelectorAll("img[src], img[srcset]")) {
    trackSkeletonImage(image, image.closest("[data-image-skeleton]") ?? image);
  }
}
