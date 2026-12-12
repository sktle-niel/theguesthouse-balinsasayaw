# Balinsasayaw Stays — Current handoff and historical notes

## Current localhost handoff (2026-12-11)

The Express preview serves the frontend and API at `http://127.0.0.1:8795`.
The local MariaDB database is the source of truth for bookings, room settings,
promos, and payment options. The guest checkout uses a private retry key and
displays its ten-letter booking reference after the receipt is submitted.
The dashboard has one administrator account with server-managed sessions.

The payment step accepts a screenshot or clear phone photo. Local OCR checks for
payment details and suggests a reference when it can read one. The guest can
enter the reference manually for a recognized receipt. **Confirm receipt**
shows the guest details and both references and sends no email. The booking
confirmation, sent only after acceptance, goes to the local guest inbox. Staff view the private receipt in a modal and verify payment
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
use `feat/two-property-booking`. Production setup and verification are tracked
in the [backend handoff](../backend/HANDOFF.md) and [release tasks](TASKS.md).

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
- **Owner account.** Dashboard access requires an owner session issued after email verification. **Account information** shows the account email and the **Administrator** role. **Change email** sends a code to the new address; after it is verified every session signs out. **Request a password change** on the login page emails a single-use reset link that expires after 30 minutes. Password updates revoke existing owner sessions.

### Previous local verification

- Chrome checks covered the Overview trend, filters, table pagination, booking desk, account dialogs, and Room Trash on mobile and desktop. The latest layout places the forecast and check-outs side by side on large screens.
- Disposable MariaDB checks covered the owner email code, password change, single-use reset, session revocation, and Room Trash cleanup. These checks used a simulated mail provider and sample data.
- Frontend checks use `node --check js/main.js`, `node --check js/admin.js`, `git diff --check`, and `node --test tests/bookingDates.test.mjs`.
- Backend checks use `npm.cmd run typecheck`, `npm.cmd run build`, `git diff --check`, and `node --test tests/bookingRules.test.cjs tests/twoPropertyBooking.test.cjs`.

### Previous deployment notes

- **Owner sign-in.** Set `ADMIN_OWNER_EMAIL`, `ADMIN_OWNER_PASSWORD_HASH`, `ADMIN_OWNER_EMAIL_FROM`, `ADMIN_OWNER_FRONTEND_ORIGIN`, and `RESEND_API_KEY` in the backend environment. Add the frontend origin to `FRONTEND_ORIGIN`. Verify live sign-in codes, password change codes, and reset-link delivery with the owner after deployment. [Backend setup](https://github.com/sktle-niel/backend-guesth/blob/feat/two-property-booking/README.md#administrator-sign-in)
- **Property details.** Confirm physical room counts, Kerusso breakfast, Guesthouse Triple and Quadruple room photos, and each property's official receiving details and amount policy before release. See the [product facts](PRODUCT.md).
- **Release verification.** Deploy the backend before the frontend and verify the full manual booking flow with the owner. Exercise availability conflicts, Accept and Decline, and both Trash views using sample or approved test records. Track the remaining work in [TASKS.md](TASKS.md).

## Online payment removed (2026-12-11)

The PayMongo integration was removed from both repositories. There is no online
gateway, webhook, or automatic confirmation. Guests pay with the property's
published QR or account, upload a receipt, and the owner or staff verify the
payment and accept the booking in the dashboard. Older databases may still hold
the retired gateway tables; see the [backend README](../backend/README.md#manual-payment-confirmation).

## Hostinger notes (2026-12-02)

- Frontend: `https://rhythmic-gold-leopard-75.hostingersite.com`, Git
  auto-deploy from `main` to `public_html`.
- Backend: `https://top-aquamarine-boar-39.hostingersite.com`, Web App with
  GitHub auto-deploy from `main`. Hostinger runs `npm install`; `postinstall`
  builds `dist/`. Change environment variables in hPanel and redeploy.
- The database allowlists the Web App's egress IP under **External connections**.
  If a redeploy changes that IP, the app gets `Access denied` and returns 503.
  Re-add the new IP from the runtime log error.
- **Still to do:** rotate `DB_PASSWORD`. It is still the old weak value. Change
  it in hPanel → Databases, update the Web App variable, redeploy, and recheck
  the egress IP.

## Quick reference
- Hostinger plan: Premium (expires 2027-06-01). Git user: `sktle-niel`.
- Frontend repo: `sktle-niel/theguesthouse-balinsasayaw` (branch `main`), cloned as `frontend/`.
- Backend repo: `sktle-niel/backend-guesth` (branch `main`), cloned as `../backend`.
- DB: Hostinger MySQL — name/host/port in hPanel → Databases; credentials in the
  Web App env (never committed).
- Never commit secrets; run no `--no-verify`; no Claude/Anthropic attribution in
  commits or committed files.
