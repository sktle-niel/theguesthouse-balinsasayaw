import { trackSkeletonImage } from "../lib/skeleton.js?v=20261210.2";

// Configure only owner-approved public receiving images and their exact recipient names.
// A method without an approved QR keeps its contact instructions.
const RECEIVING_QRS = {
  guesthouse: { gcash: null, bank: null },
  kerusso: { gcash: null, bank: null }
};

export function addReceivingQrs(panel, property) {
  const methods = RECEIVING_QRS[property.id];
  if (!methods) return;

  const template = panel.querySelector("#receiving-qr-template");
  for (const option of panel.querySelectorAll("[data-payment-method]")) {
    const qr = methods[option.dataset.paymentMethod];
    if (!qr) continue;

    const fallback = option.querySelector("[data-qr-fallback]");
    const figure = template.content.firstElementChild.cloneNode(true);
    const image = figure.querySelector("img");
    const details = figure.querySelector("figcaption");
    image.alt = option.querySelector("summary").textContent.trim() + " receiving QR for " + property.name;
    figure.querySelector("[data-qr-recipient]").textContent = qr.recipient;
    details.hidden = true;

    image.addEventListener("load", () => {
      details.hidden = false;
      fallback.hidden = true;
    }, { once: true });
    image.addEventListener("error", () => figure.remove(), { once: true });
    fallback.before(figure);
    image.src = qr.image;
    trackSkeletonImage(image);
    figure.hidden = false;
  }
}
