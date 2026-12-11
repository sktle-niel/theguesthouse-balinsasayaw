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

Older tasks below describe the previous integration and one-property catalog. See the [backend handoff](../backend-guesth/HANDOFF.md) for current backend priorities.

Tracker for the website (`theguesthouse/`) and the payment/booking backend
(`../backend-guesth/`, TypeScript — Express + mysql2). Dates are absolute.

> **Resuming a session? Start with [`HANDOFF.md`](HANDOFF.md)** — live URLs,
> deploy flow, and the remaining deferred tasks with exact steps.

Status legend: **[x]** done · **[ ]** to do · **[~]** needs owner action (config/deploy)

---

## Historical PayMongo tasks (2026-12-02)

These tasks belong to the former gateway flow. PayMongo go-live remains parked under the current manual payment direction.

1. [~] **Add `payment.paid` to the PayMongo webhook** (owner curl) — required for in-site QR Ph auto-confirm. Exact command in [`HANDOFF.md`](HANDOFF.md) "Historical next-session notes".
2. [ ] **Test the payment** — QR Ph is not safely testable in test mode (no `test_url`; never scan the test QR with a real wallet). Plumbing test via dashboard "Send test event"; full test only when live.
3. [ ] **Rotate `DB_PASSWORD`** (security — still weak/shared value).
4. [~] **PayMongo go-live** — business upgrade + docs → `sk_live` → re-register webhook with live key.
5. [ ] Optional: set `PAYPAL_LINK`; email/SMS on confirm; auto-expire stale `pending`; finish design pass (color polish).

## Done (as of 2026-12-02)

### Booking flow + UI (2026-12-02)
- [x] Booking is now a **4-step wizard in the sheet** — Dates → Details → Review → Pay, each with Back + Continue. Removed the separate summary modal and the Send-by-email / SMS / Copy-details buttons; the request is recorded via `POST /api/bookings` (pending) at Review and seen in `/admin`.
- [x] **In-site QR Ph gateway (no redirect)**: Pay step → choose GCash → Continue → `POST /api/paymongo/qrph` shows the QR on our page with a loading spinner, amount, and live status poll (`GET /api/paymongo/status/:id`). `payment.paid` webhook confirms by `reference`.
- [x] Booking sheet **reopens at the same step after a page refresh** (`sessionStorage` `tgb-sheet-state`).
- [x] Font swapped **Geist → Hanken Grotesk**; floating **Book now** button (desktop/tablet) when the hero scrolls away.
- [x] Removed: room-card availability badges, hero "N of 3 rooms free tonight" pill, static placeholder QR, the "Send a text" contact pill; cleaned the dead CSS/JS they left behind.
- [x] Security: `ADMIN_TOKEN` rotated to a random value (verified new→200, old→401).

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

### Backend (`../backend-guesth/`, TypeScript — Express + mysql2)
- [x] **Rewritten from Laravel PHP to TypeScript** (Express + mysql2 on Hostinger MySQL); behavior preserved. PHP files removed.
- [x] `bookings` table auto-created on boot (`initSchema`, no separate migration).
- [x] `POST /api/paymongo/checkout` — creates a PayMongo Checkout Session (amount fixed server-side; secret key only in `.env`).
- [x] `GET /api/availability` — returns **confirmed** bookings only (these block a room for everyone).
- [x] `POST /api/bookings` — creates a **pending** booking on submit (does not block); zod validation.
- [x] Owner console `/admin` + token-guarded admin API: list / **Confirm** / Cancel.
- [x] CORS limited to the site origin; `X-Admin-Token` guard (constant-time); rate limits; config + README.
- [x] Typecheck + build pass; `npm audit` clean (0 vulnerabilities).

### Availability (frontend ↔ backend)
- [x] With `API_BASE` set, the site reads live availability; confirmed bookings show as unavailable for all visitors. Without it, built-in sample data (demo).
- [x] Current verification is **manual**: owner clicks Confirm in `/admin` after checking payment.

---

## Needs owner action — config / deploy (to go live)

- [~] **PayMongo go-live — PARKED (2026-12-02, owner).** Account is Individual = `sk_test` only, so **no real money yet, even via QR Ph**. Live keys need a business-type upgrade (business docs + verification). Integration + webhook are ready/verified in test. Resume when the account is upgraded: swap `sk_live` key, re-register the webhook with it, keep `qrph` (add `gcash` after direct-GCash approval). PayMongo also requires confirming business registration by 2027-01-29.
- [x] **Static QR removed** (2026-12-02, owner request): dropped the "Or pay by QR instead" block + `payment-qr.svg`. QR Ph is served only via the PayMongo dynamic checkout (auto-confirm).
- [x] **Deployed** the TypeScript backend on **Hostinger Premium → Web Apps** (GitHub auto-deploy, repo `sktle-niel/backend-guesth`, branch `main`, Node 18.x). Live at **`https://top-aquamarine-boar-39.hostingersite.com`**. Verified: `/` ok, `/api/availability` → `{"booked":[]}`, `/admin` loads. Env set (PayMongo test key, DB, URLs); `bookings` table auto-created on boot.
  - DB access needed the Web App egress IP whitelisted in the DB's External connections. **If a future redeploy changes that egress IP, DB access breaks** — update the specific allowlisted address.
  - `PAYMONGO_WEBHOOK_SECRET` env is now **set** (webhook registered 2026-12-02, TEST mode); redeployed.
  - **Security:** `ADMIN_TOKEN` rotated 2026-12-02 to a 32-byte random value, distinct from the DB password (verified: new→`200`, old→`401`). **Still to do:** rotate `DB_PASSWORD` (still the old weak shared value) — change the MySQL user password in hPanel → Databases, update the `DB_PASSWORD` env, redeploy, re-whitelist the egress IP if it changes.
- [x] In `js/main.js` set `API_BASE = https://top-aquamarine-boar-39.hostingersite.com`; bumped `main.js?v=20261201.10`. `PAYPAL_LINK` still `""` (no PayPal.me link yet → PayPal button disabled).
- [x] **Static site deployed** via **Hostinger Git auto-deploy** (repo `theguesthouse-balinsasayaw`, branch `main` → `public_html`). Merged `feat/dec-revisions-ui` → `main` and pushed. Live at `https://rhythmic-gold-leopard-75.hostingersite.com` serving `main.js?v=20261201.10`. **Future deploys: push to `main` = auto-deploy.**

---

## FULLY AUTOMATED — webhook (built 2026-12-01)

Goal: when a gateway payment succeeds, the booking is confirmed and the room is
blocked **without any manual click**. Applies to **PayMongo payments only**
(a static QR scan + receipt has no callback, so that path stays manual).

- [x] **PayMongo webhook endpoint**: `POST /api/paymongo/webhook` (`src/routes/webhook.ts`).
- [x] **Verify the `Paymongo-Signature` header** (HMAC-SHA256 over `t.rawBody`, test→`te`/live→`li`, constant-time) before trusting any event; rejects unsigned/invalid. Raw body parsed (mounted before `express.json`). Replay window ±5 min.
- [x] Map the paid event to a booking via `reference_number` and set `confirmed` (only if still `pending` — never resurrects a cancelled one).
- [x] **Idempotency**: `processed_events` table; duplicate event id hits the PK and is skipped.
- [x] Keep the manual **Confirm** in `/admin` as the fallback for QR-scan / offline payments.
- [x] Checkout already sends the reference as `reference_number`.
- [x] **In-site QR Ph gateway (no redirect)** (2026-12-02): GCash option shows a QR Ph on our own page via `POST /api/paymongo/qrph` (PaymentIntent + PaymentMethod attach → `next_action.code.image_url`), polling `GET /api/paymongo/status/:id`. Verified live: QR renders in the booking summary, "Pay PHP 500.00 deposit", waiting state polls. **Owner action:** add `payment.paid` to the webhook events (`PUT /v1/webhooks/WEBHOOK_ID`) so QR payments auto-confirm. Still TEST mode.
- [x] **Registered the webhook in PayMongo** (API only — no dashboard UI) for `checkout_session.payment.paid` at `https://top-aquamarine-boar-39.hostingersite.com/api/paymongo/webhook` (2026-12-02, TEST mode, `WEBHOOK_ID`). `PAYMONGO_WEBHOOK_SECRET` set in the Web App env; redeployed. Verified: unsigned POST → `400 Bad signature header`. **Going live needs a fresh re-register with the `sk_live` key** (test webhook does not carry over).
- [ ] (Optional) On confirm, auto-notify guest + owner by email/SMS.
- [ ] (Optional) Auto-expire stale `pending` bookings after N hours.

### Notes / constraints
- The PayMongo **secret key** and **webhook secret** live only in the backend `.env` — never in the static site.
- Static QR was removed (2026-12-02). Only the PayMongo dynamic QR Ph path remains, which auto-confirms via the webhook.
