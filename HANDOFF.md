# Balinsasayaw Stays — Current handoff and historical notes

## Current localhost handoff (2026-12-11)

The Express preview serves the frontend and API at `http://127.0.0.1:8795`.
The local MariaDB database is the source of truth for bookings, room settings,
promos, and payment options. The guest checkout uses a private retry key and
displays its ten-letter booking reference after the receipt is submitted.
The dashboard uses server-managed owner and booking staff sessions.

The payment step accepts a screenshot or clear phone photo. Local OCR checks for
payment details and suggests a reference when it can read one. The guest can
enter the reference manually for a recognized receipt. **Confirm receipt**
shows the guest details and both references. Simulated acknowledgments go to the
local guest inbox. Staff view the private receipt in a modal and verify payment
before accepting the booking.

The owner can publish, replace, and remove receiving QR images in **Payment
Gateway**. Each image belongs to one property and provider. Guests with a saved
pending booking see only the receiving options for their property.

Bookings and Overview refresh every 15 seconds while visible. Booking History
retains accepted and declined records. In Room Management, **Activate promo**
publishes the discount for eligible stay dates. The cards use one row of
labeled, borderless action icons, with green Enabled status, red Disabled
status, and a red Trash icon.

The standalone Python preview serves the catalog. Both GitHub review branches
use `feat/two-property-booking`. On a new laptop, clone both repos as siblings and
follow the [backend continuation guide](../backend-guesth/BACKEND-NEXT-STEPS.md).
The backend snapshot carries eight rooms and two saved room promos into a new
local database with zero bookings. The live Hostinger API returned HTTP 503, and
verified Resend delivery is still pending. See the
[backend handoff](../backend-guesth/HANDOFF.md) and [release tasks](TASKS.md).

## Previous static handoff (2026-12-10)

The frontend is in static mode while the replacement backend, database, and security controls are pending. The public pages use the client-approved property details, room rates, and photos. Booking, payment, live promos, owner sign-in, and password resets are unavailable. Sample bookings, the demo owner login, and browser-only room and promo editing have been removed from the frontend.

Run `python scripts/preview.py` and open `http://127.0.0.1:8787/`. The server serves static files, and its `/api` routes respond with HTTP 503. The API connection stays disabled in `js/lib/siteConfig.js` until a replacement backend serves same-origin `/api` routes and passes an integration check.

The frontend and reference backend use the `feat/two-property-booking` review branches. Hostinger deploys from `main`, so the review branches are the target for this handoff. The backend preserves the booking and owner API contracts for the next integration phase. [Backend handoff](https://github.com/sktle-niel/backend-guesth/blob/feat/two-property-booking/HANDOFF.md)

Chrome verified room browsing for both properties on desktop and mobile, image skeletons while photos load, and the unavailable states for booking and admin. The checked pages made zero requests to the API. The frontend date tests passed.

## Previous local integration (2026-12-10)

The client chose manual payment verification. Checkout saves a pending booking before displaying the server quote, booking reference, and payment options. Guests use the selected property's approved GCash or bank transfer QR when configured, or contact the property for payment instructions. Staff verify payment and availability before accepting a stay.

### Frontend and backend review branches

The previous integration covered the managed catalog, owner authentication, and the customer and admin flows below.

- **Customer site.** The two properties have separate room catalogs and photos. The backend checks availability and pricing and preserves the saved quote when prices or promos change. The homepage hero rotates through The Guesthouse rooftop photos with a fade. Gallery and lightbox arrows disappear at their respective ends.
- **Booking Overview.** The confirmed booking trend groups current accepted bookings and saved quotes by their request date in Palawan. Trend filters open from the filter icon at 1040 px and below. **View totals by date** shows up to five rows per page. **Stay forecast** and **Upcoming check-outs** share a row above 1040 px and stack at smaller widths.
- **Booking desk.** **Bookings** shows pending requests and their recent-item indicators. The former **Pending Review** route opens Bookings. Accepted and declined records appear in **Booking history**. Accept and Decline update the current page in place and show a toast. Declining and moving a booking to Trash offer a 30-second Undo. Staff can restore a booking within 30 days, empty booking Trash after confirmation, or reopen a declined request.
- **Room Management.** Staff manage both catalogs and room photos, listing visibility, and dated discounts. Room Trash cards show days remaining in the 30-day restore window. **Empty Trash** applies to both properties after confirmation. Room names remain available to historical bookings. Room promos and general discounts support up to 21 Palawan stay nights, and the highest eligible discount applies each night.
- **Featured Promos.** Staff choose one eligible offer per property from the floating dropdown and upload a poster. The home promo opens when the first poster is ready, advances every four seconds, and can be reopened with the **Promo** button. Expired and terminated offers drop out.
- **Owner account.** Dashboard access requires an owner session issued after email verification. **Account information** shows the configured email and **Administrator / Owner** role. **Request a password change** on the login page emails a single-use reset link that expires after 30 minutes. Password updates revoke existing owner sessions.

### Previous local verification

- Chrome checks covered the Overview trend, filters, table pagination, booking desk, account dialogs, and Room Trash on mobile and desktop. The latest layout places the forecast and check-outs side by side on large screens.
- Disposable MariaDB checks covered the owner email code, password change, single-use reset, session revocation, and Room Trash cleanup. These checks used a simulated mail provider and sample data.
- Frontend checks use `node --check js/main.js`, `node --check js/admin.js`, `git diff --check`, and `node --test tests/bookingDates.test.mjs`.
- Backend checks use `npm.cmd run typecheck`, `npm.cmd run build`, `git diff --check`, and `node --test tests/bookingRules.test.cjs tests/twoPropertyBooking.test.cjs`.

### Previous deployment notes

- **Owner sign-in.** Set `ADMIN_OWNER_EMAIL`, `ADMIN_OWNER_PASSWORD_HASH`, `ADMIN_OWNER_EMAIL_FROM`, `ADMIN_OWNER_FRONTEND_ORIGIN`, and `RESEND_API_KEY` in the backend environment. Add the frontend origin to `FRONTEND_ORIGIN`. Verify live sign-in codes, password change codes, and reset-link delivery with the owner after deployment. [Backend setup](https://github.com/sktle-niel/backend-guesth/blob/feat/two-property-booking/README.md#administrator-sign-in)
- **Property details.** Confirm physical room counts, Kerusso breakfast, Guesthouse Triple and Quadruple room photos, and each property's official receiving details and amount policy before release. See the [product facts](PRODUCT.md).
- **Release verification.** Deploy the backend before the frontend and verify the full manual booking flow with the owner. Exercise availability conflicts, Accept and Decline, and both Trash views using sample or approved test records. Track the remaining work in [TASKS.md](TASKS.md).

The PayMongo setup below is historical. Its go-live remains parked while the client uses manual payments.

## Historical local work (2026-12-07)

The `feat/two-property-booking` branches support The Guesthouse and Kerusso Haven on one site. The backend exposes `/api/catalog`, recognizes eight property-specific room IDs, returns a server price quote, enforces room capacity, and serializes paid confirmations by property. The frontend has a property selector, four room cards per property, the client-supplied Kerusso photos, and a property-aware booking sheet. Browser and local API smoke checks passed. This two-property work is **not deployed to `main`**; the live deployments still need release verification.

The availability algorithm permits one confirmed booking per new room type and overlapping date range. Existing Guesthouse bookings with old room names conservatively block new Guesthouse categories. See `PRODUCT.md` and both READMEs for the current contract.

The notes below are historical and may mention deleted admin routes, old room names, or the old one-property flow. Use the current README and source code for implementation details.

> **Update 2026-12-07:** The private `/admin` booking desk and token-guarded `/api/admin` routes are active again. Staff acceptance uses the same room lock and overlap check as the PayMongo webhook. The dashboard token is supplied through `ADMIN_DASHBOARD_TOKEN` and is never stored in the browser.
> The public booking status form and guest detail lookup API were also removed. Frontend booking save now completes before payment can start. Payment exceptions are recorded in the backend `payment_issues` table for reconciliation.
> **Refactor:** Frontend JavaScript now uses native modules in `js/lib/` and `js/components/`; serve the folder over HTTP for local preview. Backend code is grouped under `src/db/`, `src/domain/`, and `src/services/`. Live availability has no sample fallback. See each repository's README for the current layout.

## Historical next-session notes (2026-12-02)

1. **Add `payment.paid` to the PayMongo webhook** (if not done) — REQUIRED so
   in-site QR Ph payments auto-confirm. One owner curl (replace `sk_test_KEY`):
   `curl -X PUT https://api.paymongo.com/v1/webhooks/WEBHOOK_ID -u sk_test_KEY: -H "Content-Type: application/json" -d '{"data":{"attributes":{"events":["checkout_session.payment.paid","payment.paid"]}}}'`
   Verify: `GET /v1/webhooks/WEBHOOK_ID` lists both events.
2. **Test the payment.** QR Ph CANNOT be safely paid in test mode (PayMongo
   returns no `test_url` for the QR code flow, and scanning the test QR with a
   real GCash/Maya moves REAL money — do not). Options: (a) plumbing only —
   PayMongo dashboard → Developers → Webhooks → Send test event `payment.paid`,
   then check hPanel → Web App → Runtime logs; (b) full pay→confirm only once
   live (`sk_live`) with a small real payment.
3. **Rotate `DB_PASSWORD`** (security — still the old weak value). See task 2b.
4. **PayMongo go-live** (parked): business-type upgrade + documents →
   `sk_live` key → re-register webhook with the live key. See task 4.
5. Optional: set `PAYPAL_LINK` in `js/main.js`; email/SMS notify on confirm;
   auto-expire stale `pending` bookings; finish the design pass (color polish).

### Booking + payment flow as it stands (2026-12-02)
- Booking is a **4-step wizard inside the booking sheet** (`#book-sheet`):
  **Dates → Details → Review → Pay**, each with Back + Continue. There is no
  separate summary modal, and no Send-by-email / SMS / Copy-details buttons.
- The request is recorded **only via the backend**: `POST /api/bookings`
  creates a `pending` booking at the Review step; the owner sees it in `/admin`.
  (The old mailto/SMS fallback was removed.)
- **Pay step**: choose GCash or PayPal, then **Continue**. GCash generates an
  **in-site QR Ph** (`POST /api/paymongo/qrph`) shown on our page with a loading
  spinner, amount, and a live "Waiting for payment" poll (`GET
  /api/paymongo/status/:id`); no redirect. PayPal opens `PAYPAL_LINK` if set.
- The sheet **reopens at the same step after a page refresh** (state saved in
  `sessionStorage` key `tgb-sheet-state`; cleared when the sheet is closed).
- Other UI this session: current fonts are **Cormorant Garamond** for headings and **DM Sans** for body text; a floating **Book now**
  button appears when the hero scrolls away (desktop/tablet); removed the room
  availability badges, the hero "N of 3 rooms free tonight" pill, the static QR,
  and the "Send a text" contact pill.

---

## Historical deployment snapshot (2026-12-02)

Two repositories, two Hostinger deployments, both on the **Premium** plan,
both wired to **GitHub auto-deploy** (push to `main` = auto-redeploy).

### Frontend — static site
- Repo: `sktle-niel/theguesthouse-balinsasayaw` (this folder, `theguesthouse/`).
- Live: **https://rhythmic-gold-leopard-75.hostingersite.com**
- Deploy: hPanel → Advanced → **GIT**, branch `main` → `public_html`.
- `js/main.js` `API_BASE` points at the backend below. Cache-bust with the
  `?v=YYYYMMDD.N` on `css/style.css` and `js/main.js` in `index.html`; bump it
  on every change.

### Backend — TypeScript API (Express + mysql2)
- Repo: `sktle-niel/backend-guesth` (sibling folder `../backend-guesth/`).
- Live: **https://top-aquamarine-boar-39.hostingersite.com**
- Deploy: hPanel → Websites → **Web Apps**, branch `main`, Node 18.x. Hostinger
  runs `npm install` only (no build command); `package.json` has
  `postinstall: tsc` + the TS toolchain in `dependencies` to produce `dist/`.
  Entry `dist/index.js`. `PORT` is injected by Hostinger (no `PORT` env key).
- DB: Hostinger MySQL (name, host and port in hPanel → Databases; credentials
  only in the Web App env / `.env`). The `bookings` and `processed_events`
  tables auto-create on boot (`initSchema`).
- **DB access gotcha:** the Web App's egress IP is whitelisted in the DB's
  **External connections**. Without it the app gets
  `Access denied ... (using password: YES)` and the site returns 503. **If a
  redeploy changes that egress IP, re-add the new IP** (DB page → Allow IP; the
  IP appears in the runtime-log error). Runtime logs:
  Web App → **Runtime logs**.
- PayMongo is in **TEST mode** (Individual account → test keys only).

### Endpoints
```
POST /api/paymongo/qrph       -> { qr, intentId, amount, status }  in-site QR Ph (no redirect)
GET  /api/paymongo/status/:id -> { status }         poll a PaymentIntent (pi_...)
POST /api/paymongo/checkout   -> { url }            hosted checkout (legacy, unused by the site)
POST /api/paymongo/webhook    (PayMongo -> us)      auto-confirm on paid
GET  /api/availability        -> { booked:[...] }   confirmed bookings only
POST /api/bookings            -> { reference }       creates a PENDING booking
GET  /api/admin/bookings      (X-Admin-Token)        list
PATCH /api/admin/bookings/:reference/status           accept or cancel
GET  /admin                                           staff booking desk
```

### Payment gateway is in-site (no redirect) — 2026-12-02
The GCash option in the booking summary shows a **QR Ph code on our own page**
(no redirect to PayMongo's hosted checkout). Flow: `POST /api/paymongo/qrph`
creates a PaymentIntent (qrph) + PaymentMethod and returns the QR image
(`next_action.code.image_url`); the page shows it and polls
`GET /api/paymongo/status/:id` until `succeeded`. The `payment.paid` webhook
confirms the booking by `reference` (sent in the PaymentIntent metadata).
- **Webhook must subscribe to `payment.paid`** (QR Ph fires this, not
  `checkout_session.payment.paid`). Update the existing webhook (same secret):
  `PUT https://api.paymongo.com/v1/webhooks/WEBHOOK_ID` with
  `data.attributes.events = ["checkout_session.payment.paid","payment.paid"]`.
- QR expires after 30 min (single-use); "New QR code" re-generates it.
- Still TEST mode — the QR is a test QR; real money needs the `sk_live` key.
- Direct GCash e-wallet login cannot be in-site (it redirects to GCash); QR Ph
  is the in-site method, and GCash/Maya scan it.

---

## Historical deploy notes (2026-12-02)

- **Frontend change:** edit files → bump `?v=` in `index.html` → commit →
  `git push origin main`. Hostinger auto-deploys to `public_html`.
- **Backend change:** edit `src/…` → `npm run typecheck` → commit →
  `git push origin main`. Hostinger rebuilds (via `postinstall`) and restarts.
- **Backend env change** (secrets, URLs): hPanel → Web App →
  **Environment variables** → edit → redeploy/restart. Never commit secrets;
  `.env` is gitignored, `.env.example` holds `<what goes here>` placeholders.

---

## Historical deferred tasks (2026-12-02)

### 1. PayMongo webhook — auto-confirm paid bookings  (DONE in TEST mode)
`POST /api/paymongo/webhook` verifies the `Paymongo-Signature` HMAC and confirms
the matching booking on `checkout_session.payment.paid`.
- **Registered 2026-12-02 (TEST):** webhook `WEBHOOK_ID`,
  `enabled`, `livemode:false`, URL
  `https://top-aquamarine-boar-39.hostingersite.com/api/paymongo/webhook`,
  event `checkout_session.payment.paid`.
- `PAYMONGO_WEBHOOK_SECRET` is set in the Web App env; redeployed. Verified: an
  unsigned POST returns `400 Bad signature header` (not `500` = secret loaded).
- PayMongo has **no dashboard UI for webhooks** — register by API only:
  `POST https://api.paymongo.com/v1/webhooks` with the `sk_test`/`sk_live` key
  (Basic auth), body `{data:{attributes:{url,events:["checkout_session.payment.paid"]}}}`;
  the response `data.attributes.secret_key` is the `whsk_...`.
- **Going live:** the test webhook does NOT carry over. Re-register with the
  `sk_live` key, put the new `whsk_` in `PAYMONGO_WEBHOOK_SECRET`, redeploy.
Manual **Confirm** in `/admin` stays as the fallback for QR-scan / offline pay.

### 2. Rotate `ADMIN_TOKEN`  (security — DONE 2026-12-02)
`ADMIN_TOKEN` was weak and reused as `DB_PASSWORD`. Replaced with a 32-byte
random value (base64url), distinct from the DB password, in the Web App env;
redeployed. Verified: new token → `200` on `/api/admin/bookings`, old token →
`401`. The value lives only in the Web App env — not in any file or this repo.

### 2b. Rotate `DB_PASSWORD`  (security — STILL TO DO)
`DB_PASSWORD` is still the old weak value (it was the shared value before
task 2 — short, human-chosen). Rotate it:
1. hPanel → **Databases** → change the MySQL user's password to a long random
   distinct value.
2. Web App → Environment variables → edit `DB_PASSWORD` to match.
3. Redeploy. **Watch the egress IP** — if the redeploy changes it, re-whitelist
   in the DB's External connections or the site 503s.
4. Verify `GET /api/availability` returns `{"booked":[...]}` (DB reachable).

### 3. Set `PAYPAL_LINK`  (optional)
PayPal button is disabled until set. In `js/main.js` set
`PAYPAL_LINK = "https://paypal.me/<name>"`, bump `?v=`, push `main`.

### 4. Go-live PayMongo (live key)  (PARKED — blocked on owner/PayMongo)
**Status (2026-12-02):** parked by owner decision. PayMongo cannot receive real
money yet — the account is **Individual**, so only `sk_test` keys work, even for
QR Ph. Live keys require a **business-type upgrade** (submit business
registration documents + verification). The integration code + webhook are ready
and verified in test; nothing to change on our side until the account is live.
Also: PayMongo asks to **confirm business registration by 2027-01-29** or the
account is deactivated.

When the upgrade is approved:
1. PayMongo → get the `sk_live_...` secret key.
2. Web App env → swap `PAYMONGO_SECRET_KEY` to `sk_live_...`; redeploy.
3. **Re-register the webhook with the live key** (test webhook does NOT carry
   over) → put the new `whsk_...` in `PAYMONGO_WEBHOOK_SECRET`; redeploy.
4. Keep `PAYMONGO_METHODS=qrph`; add `gcash` only after the direct GCash
   e-wallet is approved for the account.

### 5. Static QR  (REMOVED 2026-12-02)
The static-QR fallback (the "Or pay by QR instead" block + `payment-qr.svg`) was
removed per owner request. QR Ph is served only through the **PayMongo dynamic
checkout**: the guest taps "Pay with GCash", PayMongo's hosted page shows the
QR Ph for the exact amount, and the webhook auto-confirms on payment. If a
static on-site QR is ever wanted again, re-add an `<img>` under the GCash panel
in `index.html`.

---

## Quick reference
- Hostinger plan: Premium (expires 2027-06-01). Git user: `sktle-niel`.
- Frontend repo: `sktle-niel/theguesthouse-balinsasayaw` (branch `main`).
- Backend repo: `sktle-niel/backend-guesth` (branch `main`).
- DB: Hostinger MySQL — name/host/port in hPanel → Databases; credentials in the
  Web App env (never committed).
- Never commit secrets; run no `--no-verify`; no Claude/Anthropic attribution in
  commits or committed files.
