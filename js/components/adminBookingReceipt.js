export function initAdminBookingReceipt({ request, onExpired }) {
  const dialog = document.getElementById("booking-receipt-dialog");
  const referenceLine = document.getElementById("booking-receipt-reference");
  const status = document.getElementById("booking-receipt-status");
  const error = document.getElementById("booking-receipt-error");
  const image = document.getElementById("booking-receipt-image");
  const close = document.getElementById("booking-receipt-close");
  let loading;
  let imageUrl;
  let opener;

  function clearImage() {
    loading?.abort();
    loading = undefined;
    image.hidden = true;
    image.removeAttribute("src");
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = undefined;
  }

  function hide() {
    clearImage();
    if (dialog.open) dialog.close();
  }

  async function open(reference, trigger) {
    clearImage();
    opener = trigger;
    referenceLine.textContent = "Booking " + reference;
    status.textContent = "Loading payment receipt…";
    error.textContent = "";
    if (!dialog.open) dialog.showModal();
    const controller = new AbortController();
    loading = controller;
    try {
      const file = await request("/api/admin/bookings/" + encodeURIComponent(reference) + "/payment-receipt", {
        binary: true, signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (file.type !== "image/jpeg" || file.size === 0 || file.size > 3 * 1024 * 1024) {
        throw new Error("Unexpected receipt image.");
      }
      imageUrl = URL.createObjectURL(file);
      image.src = imageUrl;
      await image.decode();
      if (!controller.signal.aborted) image.hidden = false;
    } catch (issue) {
      if (controller.signal.aborted) return;
      if (issue.status === 401) {
        hide();
        onExpired();
        return;
      }
      clearImage();
      status.textContent = "";
      error.textContent = issue.status === 429
        ? "Too many requests. Wait a minute before opening the receipt again."
        : "Could not display this receipt. Close this window and try again.";
    } finally {
      if (loading === controller) {
        loading = undefined;
        status.textContent = "";
      }
    }
  }

  close.addEventListener("click", hide);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) hide();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    hide();
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    clearImage();
    referenceLine.textContent = status.textContent = error.textContent = "";
    if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
    opener = undefined;
  });

  return { open, close: hide };
}
