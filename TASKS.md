# The Guesthouse — Tasks & Roadmap

Tracker for the website (`theguesthouse/`) and the payment/booking backend
(`../backend-guesth/`, Laravel). Dates are absolute.

Status legend: **[x]** done · **[ ]** to do · **[~]** needs owner action (config/deploy)

---

## Done (as of 2026-12-01)

### Content / copy
- [x] Corrected positioning: guesthouse is residential, **not** on the water; Balinsasayaw nipa huts are a sister restaurant ~1.5 km away (walking distance).
- [x] Featured **HAPAG** on-site restaurant (ground floor by the lobby) + rooftop.
- [x] Removed the **Single Room** everywhere (cards, booking, availability, gallery, lightbox).
- [x] Removed all window/view claims (room windows are permanently closed).
- [x] Moved the 1.5 km distance to the **Location** section (pill).
- [x] Trimmed long copy across hero, about, booking, dining.
- [x] Added owner rooftop + courtyard photos to hero/dining/gallery.

### UI / UX
- [x] Room cards redesigned as full-bleed photo cards (overlay, facts, availability badge, zoom-to-gallery).
- [x] Custom accessible dropdown (replaces the dated native `<select>` popup; desktop pointer; native for keyboard/touch).
- [x] Custom accessible date picker (replaces the native calendar; desktop pointer; native for keyboard/touch).
- [x] Booking presented in a dialog: **centered modal on desktop, bottom sheet on phone**; auto-opens once per session; opened by Check availability and the room buttons.
- [x] Booking **step wizard**: Dates → Details → Payment.
- [x] Dialog no longer closes on outside click; close icon has no circle.
- [x] Consent banner: form draft kept in `sessionStorage` for the visit, in `localStorage` only after "Allow & remember".
- [x] Reserved the scrollbar gutter so opening the dialog does not shift the page.
- [x] Overlay text contrast fixed on room cards (WCAG AA over photos).

### Payments (frontend)
- [x] Payment step: choose **GCash (via PayMongo)** or **PayPal**, with logos; selecting one reveals its panel and injects the booking reference.
- [x] GCash "Pay" button posts to the backend and redirects to the PayMongo checkout; QR Ph image as a fallback.
- [x] PayPal opens the owner's PayPal.me link.
- [x] Handles the `?paid=1/0` return with a toast.

### Backend (`../backend-guesth/`, Laravel — drop-in files)
- [x] `bookings` table + `Booking` model.
- [x] `POST /api/paymongo/checkout` — creates a PayMongo Checkout Session (amount fixed server-side; secret key only in `.env`).
- [x] `GET /api/availability` — returns **confirmed** bookings only (these block a room for everyone).
- [x] `POST /api/bookings` — creates a **pending** booking on submit (does not block).
- [x] Owner console `/admin` + token-guarded admin API: list / **Confirm** / Cancel.
- [x] CORS limited to the site origin; `AdminToken` middleware; config + README.

### Availability (frontend ↔ backend)
- [x] With `API_BASE` set, the site reads live availability; confirmed bookings show as unavailable for all visitors. Without it, built-in sample data (demo).
- [x] Current verification is **manual**: owner clicks Confirm in `/admin` after checking payment.

---

## Needs owner action — config / deploy (to go live)

- [~] **PayMongo**: on an Individual account only **QR Ph** is active. To enable the direct **GCash** e-wallet, upgrade the business type and submit documents (keep `PAYMONGO_METHODS=qrph` until approved).
- [~] Replace the placeholder QR at `assets/img/payment-qr.svg` with the real QR Ph image.
- [~] Deploy the Laravel backend (see `../backend-guesth/README.md`): `php artisan migrate`, set `.env` (`PAYMONGO_SECRET_KEY`, `ADMIN_TOKEN`, `DB_*`, success/cancel URLs, `FRONTEND_ORIGIN`), point a subdomain's web root at `public/`, HTTPS.
- [~] In `js/main.js` set `API_BASE` to the backend origin and `PAYPAL_LINK` to the PayPal.me link.
- [~] Deploy the static site and bump the `?v=` cache-busting values.

---

## To do — FULLY AUTOMATED (not started; do later)

Goal: when a gateway payment succeeds, the booking is confirmed and the room is
blocked **without any manual click**. Applies to **PayMongo payments only**
(a static QR scan + receipt has no callback, so that path stays manual).

- [ ] **PayMongo webhook endpoint**: `POST /api/paymongo/webhook` in the backend.
- [ ] Register the webhook in PayMongo (dashboard or API) for the `checkout_session.payment.paid` (and `payment.paid`) events; store its signing secret in `.env` as `PAYMONGO_WEBHOOK_SECRET`.
- [ ] **Verify the `Paymongo-Signature` header** (HMAC with the webhook secret) before trusting any event — reject anything unsigned/invalid.
- [ ] Map the paid event to a booking via `reference_number` (or metadata set at checkout) and set its status to `confirmed`.
- [ ] **Idempotency**: record processed event IDs so duplicate deliveries don't double-apply.
- [ ] Keep the manual **Confirm** in `/admin` as the fallback for QR-scan / offline payments.
- [ ] Add the booking reference to the checkout as `reference_number`/metadata so the webhook can find it (checkout already sends the reference).
- [ ] (Optional) On confirm, auto-notify guest + owner by email/SMS.
- [ ] (Optional) Auto-expire stale `pending` bookings after N hours.

### Notes / constraints
- The PayMongo **secret key** and **webhook secret** live only in the backend `.env` — never in the static site.
- Static QR (`payment-qr.svg`) cannot be auto-verified; it remains a manual path.
