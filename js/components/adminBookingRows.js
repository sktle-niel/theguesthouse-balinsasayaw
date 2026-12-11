import { createElement as create } from "../lib/dom.js?v=20261210.1";

const statusLabels = { pending: "Pending", confirmed: "Accepted", cancelled: "Declined" };

export function createBookingRowRenderer({ formatDate, isUpdating, onChange, ownerAccess }) {
  const records = new WeakMap();

  function bookingButton(row, change, label, variant) {
    const button = create("button", "admin-button admin-button-" + variant, label);
    button.type = "button";
    button.disabled = isUpdating(records.get(row).reference);
    button.addEventListener("click", () => onChange(records.get(row), change));
    return button;
  }

  function render(booking, { view, allowActions, isNew = false }) {
    const row = create("article", "booking-row");
    row.dataset.bookingReference = booking.reference;
    row.dataset.bookingRevision = String(booking.revision ?? "");
    records.set(row, booking);
    const guest = create("div", "booking-primary");
    if (isNew) {
      row.classList.add("is-new");
      guest.append(create("span", "visually-hidden", "New booking"));
    }
    guest.append(create("strong", "", booking.guestName), create("span", "", booking.reference));
    if (view !== "trash" && typeof booking.paymentReference === "string" && /^[A-Z0-9-]{6,64}$/.test(booking.paymentReference)) {
      const receipt = create("a", "admin-text-link", "View receipt");
      receipt.href = `/api/admin/bookings/${encodeURIComponent(booking.reference)}/payment-receipt`;
      receipt.target = "_blank";
      receipt.rel = "noopener noreferrer";
      const receiptLink = create("span", "");
      receiptLink.append(receipt);
      guest.append(create("span", "", "Transaction " + booking.paymentReference));
      if (typeof booking.paymentAccountName === "string" && booking.paymentAccountName) {
        guest.append(create("span", "", "Account name: " + booking.paymentAccountName));
      }
      guest.append(receiptLink);
    }
    const room = create("div", "booking-meta");
    room.append(create("strong", "", booking.room?.name || "Room unavailable"),
      create("span", "", booking.property?.name || "Property unavailable"));
    const dates = create("div", "booking-dates");
    const guests = Number(booking.adults) + Number(booking.children);
    dates.append(create("strong", "", formatDate(booking.checkin) + " – " + formatDate(booking.checkout)));
    if (Number.isInteger(guests) && guests > 0) dates.append(create("span", "", guests + (guests === 1 ? " guest" : " guests")));
    row.append(guest, room, dates);
    const hasStatusColumn = view === "bookings";
    const showStatus = Object.hasOwn(statusLabels, booking.status) &&
      (hasStatusColumn || (booking.status !== "pending" && view !== "review" && view !== "schedule"));
    const status = showStatus ? create("span", "booking-status " + booking.status, statusLabels[booking.status]) : null;
    if (hasStatusColumn) {
      row.classList.add("has-status-column");
      if (status) row.append(status);
    }
    const canChange = allowActions && (booking.status === "pending" || booking.status === "confirmed");
    const canDelete = view === "history" && ownerAccess();
    const canReopen = booking.status === "cancelled" && view === "history";
    if (canChange || canReopen || canDelete || view === "trash" || (status && !hasStatusColumn)) {
      const actions = create("div", "booking-actions");
      if (canChange) {
        if (booking.status === "pending") actions.append(bookingButton(row, "confirmed", "Accept", "primary"));
        actions.append(bookingButton(row, "cancelled", "Decline", "danger"));
      }
      if (canReopen) actions.append(bookingButton(row, "reopen", "Reopen", "secondary"));
      if (canDelete) actions.append(bookingButton(row, "delete", "Delete", "danger"));
      if (view === "trash" && ownerAccess()) actions.append(bookingButton(row, "restore", "Restore", "primary"));
      if (status && !hasStatusColumn) actions.append(status);
      row.append(actions);
    }
    return row;
  }

  function reconcile(container, nextRows) {
    const references = new Set(nextRows.map((row) => row.dataset.bookingReference));
    const existing = new Map();
    for (const row of [...container.children]) {
      const reference = row.dataset.bookingReference;
      if (references.has(reference)) existing.set(reference, row);
      else row.remove();
    }
    let cursor = container.firstElementChild;
    for (const candidate of nextRows) {
      const previous = existing.get(candidate.dataset.bookingReference);
      const row = previous?.isEqualNode(candidate) ? previous : candidate;
      if (previous && previous !== row) previous.replaceWith(row);
      if (row === previous) records.set(row, records.get(candidate));
      if (row === cursor || previous === cursor) cursor = row.nextElementSibling;
      else container.insertBefore(row, cursor);
    }
  }

  return { render, reconcile, dataFor: (row) => records.get(row) };
}
