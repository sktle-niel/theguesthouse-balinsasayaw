# The Guesthouse — Session Handoff & Resume Flow

Last updated: 2026-12-01.

This file is the entry point when resuming work. It records the current live
state, the deploy flow, and the remaining tasks with exact steps, so a later
session can pick up without re-discovering everything. For the full history see
[`TASKS.md`](TASKS.md); backend details are in
[`../backend-guesth/README.md`](../backend-guesth/README.md).

---

## System overview (what is live)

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
  IP appears in the runtime-log error), or switch to "Any IP". Runtime logs:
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
PATCH /api/admin/bookings/:id/confirm | /cancel
GET  /admin                                           owner console (web page)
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
  `PUT https://api.paymongo.com/v1/webhooks/hook_mLJKvZuMupck2ieowJLoMekc` with
  `data.attributes.events = ["checkout_session.payment.paid","payment.paid"]`.
- QR expires after 30 min (single-use); "New QR code" re-generates it.
- Still TEST mode — the QR is a test QR; real money needs the `sk_live` key.
- Direct GCash e-wallet login cannot be in-site (it redirects to GCash); QR Ph
  is the in-site method, and GCash/Maya scan it.

---

## Deploy flow (how to ship a change)

- **Frontend change:** edit files → bump `?v=` in `index.html` → commit →
  `git push origin main`. Hostinger auto-deploys to `public_html`.
- **Backend change:** edit `src/…` → `npm run typecheck` → commit →
  `git push origin main`. Hostinger rebuilds (via `postinstall`) and restarts.
- **Backend env change** (secrets, URLs): hPanel → Web App →
  **Environment variables** → edit → redeploy/restart. Never commit secrets;
  `.env` is gitignored, `.env.example` holds `<what goes here>` placeholders.

---

## Remaining tasks (deferred — do later)

### 1. PayMongo webhook — auto-confirm paid bookings  (DONE in TEST mode)
`POST /api/paymongo/webhook` verifies the `Paymongo-Signature` HMAC and confirms
the matching booking on `checkout_session.payment.paid`.
- **Registered 2026-12-02 (TEST):** webhook `hook_mLJKvZuMupck2ieowJLoMekc`,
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
