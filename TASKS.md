# Balinsasayaw Stays — Tasks & Roadmap

## Current two-property release work (2026-12-11)

- [x] Add The Guesthouse and Kerusso Haven room catalogs, client rates, property selection, Kerusso photos, and server price quotes.
- [x] Keep legacy Guesthouse bookings blocking until their room types are reconciled; isolate Kerusso availability and payment confirmation.
- [x] Add the rooftop hero rotation and gallery navigation for the new Guesthouse photos.
- [x] Consolidate pending bookings under Bookings. Add in-place Accept and Decline, booking Trash, and the room Trash countdown and empty action.
- [x] Add responsive trend filters, five-row totals pagination, and the two-column forecast and check-outs layout on large screens.
- [x] Implement owner email-code sign-in and password changes, single-use password reset, and session revocation.
- [x] Remove demo bookings, owner access, checkout, and browser-only promos. Disconnect the old hosted API from the frontend and keep the published catalog available.
- [x] Connect the frontend to the replacement Express API and MariaDB on the same localhost origin. Verify checkout and all admin pages with an isolated database.
- [x] Add booking anti-spam, receipt content checks, manual reference entry, the private receipt modal, owner QR settings, and live refresh for pending bookings.
- [x] Connect Room Promo activation to customer pricing and keep room card actions in a compact icon row.
- [ ] Confirm physical unit counts, Kerusso breakfast, Guesthouse Triple and Quadruple photos, and each property's approved payment details.
- [ ] Configure the production owner email and verified sender. Verify OTP, reset links, and guest acknowledgments with the hotel.
- [ ] Set up Hostinger staging, apply the database migration, and verify HTTPS, permissions, availability conflicts, and manual payment review before cutover.
- [ ] Test backup restoration and configure production monitoring, alerting, and data retention.

Older one-property and PayMongo tasks were removed on 2026-12-11 together with
the online payment integration. Payments are verified manually. See the
[backend handoff](../backend/HANDOFF.md) for current backend priorities.

## Open security task

- [ ] Rotate the Hostinger `DB_PASSWORD`. It is still the old weak value. See [Hostinger notes](HANDOFF.md#hostinger-notes-2026-12-02).
