import { createElement as create } from "../lib/dom.js?v=20261210.1";
import { formatClock } from "../lib/stayTimes.js?v=20261212.8";

const statusLabels = { pending: "Pending", confirmed: "Accepted", cancelled: "Declined" };

export function createBookingRowRenderer({ formatDate, isUpdating, onChange, onReceipt }) {
  const records = new WeakMap();

  function bookingButton(row, change, label, variant, blockedReason = "") {
    const button = create("button", "admin-button admin-button-" + variant, label);
    button.type = "button";
    button.disabled = Boolean(blockedReason) || isUpdating(records.get(row).reference);
    if (blockedReason) button.title = blockedReason;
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
    const hasReceiptColumn = view !== "trash";
    const receiptColumn = create("div", "booking-receipt");
    if (hasReceiptColumn && typeof booking.paymentReference === "string" && /^[A-Z0-9-]{6,64}$/.test(booking.paymentReference)) {
      const receipt = create("button", "admin-text-link booking-receipt-trigger", "View receipt");
      receipt.type = "button";
      receipt.setAttribute("aria-haspopup", "dialog");
      receipt.setAttribute("aria-controls", "booking-receipt-dialog");
      receipt.addEventListener("click", () => onReceipt(booking.reference, receipt));
      receiptColumn.append(receipt);
      guest.append(create("span", "", "Transaction " + booking.paymentReference));
      if (typeof booking.paymentAccountName === "string" && booking.paymentAccountName) {
        guest.append(create("span", "", "Account name: " + booking.paymentAccountName));
      }
    }
    const room = create("div", "booking-meta");
    room.append(create("strong", "", booking.room?.name || "Room unavailable"),
      create("span", "", booking.property?.name || "Property unavailable"));
    const dates = create("div", "booking-dates");
    const guests = Number(booking.adults) + Number(booking.children);
    dates.append(create("strong", "", formatDate(booking.checkin) + " – " + formatDate(booking.checkout)));
    const arrival = formatClock(booking.arrivalTime);
    const guestText = Number.isInteger(guests) && guests > 0 ? guests + (guests === 1 ? " guest" : " guests") : "";
    const detail = [guestText, arrival && "arriving about " + arrival].filter(Boolean).join(" · ");
    if (detail) dates.append(create("span", "", detail));
    // The server flags pending requests whose dates another confirmed stay now holds.
    const roomTaken = booking.status === "pending" && booking.roomTaken === true;
    if (roomTaken) dates.append(create("span", "booking-conflict", "Dates taken by a confirmed stay"));
    row.append(guest, room, dates);
    if (hasReceiptColumn) {
      row.classList.add("has-receipt-column");
      row.append(receiptColumn);
    }
    const hasStatusColumn = view === "bookings";
    const showStatus = Object.hasOwn(statusLabels, booking.status) &&
      (hasStatusColumn || (booking.status !== "pending" && view !== "review" && view !== "schedule"));
    const status = showStatus ? create("span", "booking-status " + booking.status, statusLabels[booking.status]) : null;
    if (hasStatusColumn) {
      row.classList.add("has-status-column");
      if (status) row.append(status);
    }
    const canChange = allowActions && (booking.status === "pending" || booking.status === "confirmed");
    const canReopen = booking.status === "cancelled" && view === "history";
    if (canChange || canReopen || view === "trash" || (status && !hasStatusColumn)) {
      const actions = create("div", "booking-actions");
      if (canChange) {
        if (booking.status === "pending") {
          actions.append(bookingButton(row, "confirmed", "Accept", "primary",
            roomTaken ? "Another confirmed stay holds this room for these dates." : ""));
        }
        actions.append(bookingButton(row, "cancelled", "Decline", "danger"));
      }
      if (canReopen) actions.append(bookingButton(row, "reopen", "Reopen", "secondary"));
      if (view === "trash") actions.append(bookingButton(row, "restore", "Restore", "primary"));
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
