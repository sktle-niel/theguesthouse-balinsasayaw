# Balinsasayaw Stays

Static booking site for The Guesthouse and Kerusso Haven by Balinsasayaw in Puerto Princesa, Palawan. The live site is https://rhythmic-gold-leopard-75.hostingersite.com/. Product facts, rates, assumptions, and release checks are in [PRODUCT.md](PRODUCT.md). The two-property work is local until deployed.

## Current frontend

The public site shows the published room catalog and photos for both properties. Room availability is unverified, and checkout, payment, owner sign-in, password resets, and live promos are unavailable while the API is disconnected.

The backend can serve the site and `/api` on one origin via `FRONTEND_DIR`. A
standalone static preview keeps its API connection disabled. See the
[backend deployment guide](../backend/README.md#hostinger-deployment).

## Booking flow with a backend

1. A guest chooses a property, dates, and guests on the home page, then moves to `/rooms` (`rooms.html`). The room page can switch hotels and shows availability for every room type from the backend. It does not invent free rooms when the API is unavailable.
2. Selecting an available room opens `/booking` (`booking.html`) with a stay summary and guest details form. The page checks availability, saves a pending booking, then displays the server price quote and payment options.
3. Guests open GCash, Bank Transfer, or PayPal to see the selected hotel's receiving QR when available. Bank Transfer lists the banks and apps configured for that property. For payment questions, checkout shows the property's published mobile number or an email link when a number is unavailable.
4. After paying, guests upload a JPEG, PNG, or WebP screenshot or clear phone photo of the completed payment up to 3 MB. The API checks the image for payment details and suggests the transaction number when available. Guests check or enter that number, fill in the name on the account used to pay, and select **Confirm receipt**. The server acknowledgment opens a dialog with the guest details, booking reference, transaction number, and payment account name. The dialog tells the guest that the booking is not confirmed yet. Submitting a receipt sends no email; when email delivery is configured, the guest's only email is the booking confirmation, with a PDF copy, sent after staff accept the booking. The booking stays pending until staff review the payment and recheck availability.

Rooms and checkout refresh availability every 10 seconds while visible. If staff accept another guest's overlapping stay during payment, checkout replaces the payment options with a notice and the API refuses the receipt. [Conflict handling](../backend/README.md#manual-payment-confirmation)

If a retry returns a booking the hotel has already confirmed or cancelled, checkout shows that status and the saved reference. Payment options are shown for pending bookings.

The frontend is static HTML, CSS, and native JavaScript modules. The checkout reuses its private retry key for the same booking details. The API returns the saved quote and a ten-letter public reference such as `HAWKDJHKJA`. [Previous API contract and booking algorithm](https://github.com/sktle-niel/backend-guesth/blob/feat/two-property-booking/README.md#booking-and-availability-algorithm)

## Page addresses

Pages use clean URLs. The backend (`../backend/src/frontend.ts`), `.htaccess`, and `scripts/preview.py` serve the same fixed list, so keep the three in step when a page or dashboard view changes.

| Address | Page |
|---|---|
| `/`, `/about`, `/stays`, `/dining`, `/gallery`, `/location`, `/contact` | Home, opened at that section |
| `/rooms` | Room availability |
| `/booking` | Booking request and payment (`no-store`, `noindex`) |
| `/privacy` | Privacy Policy |
| `/cancellation` | Booking and cancellation terms |
| `/admin` | Booking desk overview (`no-store`, `noindex`) |
| `/admin/bookings`, `/admin/schedule`, `/admin/history`, `/admin/trash`, `/admin/rooms`, `/admin/promos`, `/admin/payments` | Booking desk views |

Old addresses (`/index.html`, `/rooms.html`, `/booking.html`, `/privacy.html`, `/cancellation.html`, `/admin.html`, `/book`) and trailing slashes redirect with 301 to the clean URL, keeping the query string. Redirect targets come only from that fixed list, so no address can redirect to another site. Any other address returns the 404 page. Older dashboard bookmarks such as `/admin#schedule` open the matching view and switch to its clean address. Guest and booking details never appear in a URL; the booking draft stays in session storage.

Pages linked from a nested address (`404.html`, `admin.html`, `privacy.html`, `cancellation.html`) load assets from the site root (`/css/...`, `/assets/...`).

## Layout

| Path | Responsibility |
| --- | --- |
| `index.html` | Guest-facing sections and stay search |
| `booking.html`, `js/booking.js` | Room summary, guest details, pending request, and manual payment options |
| `js/components/paymentReceipt.js` | Receipt image upload, detected or manually entered transaction number, and submission |
| `admin.html`, `js/admin.js`, `css/admin.css` | Booking Overview, pending bookings, stay schedule, history, and booking Trash |
| `rooms.html` | Hotel filter, search controls, and room availability |
| `css/style.css` | Design tokens, layout, components, responsive rules |
| `css/fonts.css`, `assets/fonts/` | Self-hosted Cormorant Garamond and DM Sans (OFL); every page loads them, so the CSP allows fonts and styles from `'self'` only |
| `js/main.js` | Page wiring and booking state transitions |
| `js/rooms.js` | Room search state, API refresh, and booking handoff |
| `js/lib/dates.js` | Date parsing and formatting |
| `js/lib/availability.js` | Room interval checks |
| `js/lib/roomSearch.js` | Per-tab search and selected-room handoff |
| `js/lib/catalog.js` | Property details, room copy, photos, and initial rates; the API owns the payable quote |
| `js/components/roomManagement.js` | Admin room editor, property tabs, and Room Trash |
| `js/components/adminAccount.js` | Owner and staff sign-in, password flows, and cookie-based session UI |
| `js/components/adminBookingAlerts.js`, `admin-sw.js` | **Account information → Booking alerts**: turns Web Push on or off for this device. The service worker (served at `/admin-sw.js`, scope `/admin`) shows a notification for each new booking request, even with no admin tab open, and caches nothing. It needs the backend's VAPID keys; without them the dialog says alerts arrive by email only. |
| `js/components/adminBookingRows.js` | Booking rows and in-place updates for the owner dashboard |
| `js/components/adminPromotionFields.js` | Shared date selection and validation for admin discounts |
| `js/components/featuredPromoAdmin.js` | Featured promotion selection and poster upload |
| `js/components/paymentGatewayAdmin.js`, `js/components/manualPayment.js` | Owner receiving QR settings and guest checkout display |
| `js/components/heroSlideshow.js`, `js/components/gallery.js` | Rooftop hero transitions, gallery navigation, and lightbox |
| `js/lib/bookingApi.js` | JSON API calls and HTTP errors |
| `js/lib/apiRequest.js` | Shared customer and staff request timeout, cancellation, and response handling |
| `js/lib/livePoll.js` | Visibility-aware live refresh for Rooms availability and checkout status |
| `js/components/adminBookingTrend.js` | Overview trend controls, chart, and paginated totals |
| `js/components/` | Reusable property and room cards, select controls, gallery, and form controls |
| `assets/` | Client photos and Black Swallow logo |
| `.htaccess` | HTTPS, clean URLs, compression, cache rules |
| `404.html` | Page for unknown addresses; uses root-absolute asset URLs because it is served at any path |
| `AGENTS.md` | Engineering rules for future changes |

The stored BDO, BPI, Metrobank, and Visa assets come from Wikimedia Commons ([BDO](https://commons.wikimedia.org/wiki/File:BDO_Unibank_(logo).svg), [BPI](https://commons.wikimedia.org/wiki/File:Official_BPI_Logo.svg), [Metrobank](https://commons.wikimedia.org/wiki/File:Metropolitan_Bank_and_Trust_Company.svg), and [Visa](https://commons.wikimedia.org/wiki/File:Visa_Inc._logo_(2021%E2%80%93present).svg)). The BPI mark is credited to Bank of the Philippine Islands under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and displayed without visual changes.

The bank dropdown highlights Maya (PayMaya) and MariBank. The card inquiry uses the supplied Visa, Discover, American Express, and Mastercard strip. PayPal has its own option. [Image sources](assets/img/banks/SOURCES.md)

Sign in as the owner and open **Payment Gateway**. Open the property's tab and choose a bank or app from the logo list. Optionally enter the recipient name shown by the receiving app and upload the property's official QR as a PNG, JPEG, or WebP up to 1 MB. Preview the image and select **Publish QR**. Each property and provider can have one published QR. Select the same pair to replace or remove it. Checkout retrieves the QR after the booking API saves an eligible pending request. Staff still verify the receipt before accepting the stay.

## Local preview

For local booking and admin with MariaDB on Windows, run these commands from
`../backend`:

```powershell
npm.cmd run build
npm.cmd run preview:local
```

Open `http://127.0.0.1:8795/rooms` for guest booking or
`http://127.0.0.1:8795/admin` for the dashboard. The frontend and API use the
same localhost origin. Preview data and simulated mail stay on this machine.
See the [local account and database setup](../backend/README.md#persistent-offline-preview-on-windows).

For a catalog-only preview, run:

```bash
python scripts/preview.py
```

Open `http://127.0.0.1:8787/` or `http://127.0.0.1:8787/rooms` to browse both properties. The local server serves frontend files. Direct requests to `/api` return HTTP 503.

Open `/booking` and `/admin` to check their unavailable states. With a backend configured, owner and staff access requires a work email, password, and an email verification code. **Request a password change** sends a single-use reset link to the configured owner.

## Booking desk with a backend

Booking Overview groups confirmed bookings and saved quotes by Palawan request date. Records without a saved quote still count as bookings and are flagged in the breakdown. The trend filters appear inline above 1040 px and open from the filter icon at smaller widths. **View totals by date** shows up to five rows per page with Back and Next. **Stay forecast** and **Upcoming check-outs** appear side by side above 1040 px and stack at smaller widths.

Bookings shows pending requests. Bookings and Overview check for new requests and updated receipt details every 15 seconds while the dashboard tab is visible. Old Pending Review links open Bookings. History keeps accepted and declined bookings and lets staff reopen a declined booking. A green dot marks unseen requests created in the last 24 hours. Leaving Bookings marks requests shown there as seen for the current dashboard session.

**View receipt** sits between Dates and Status in the booking list and opens the private payment image in a modal.

Staff use **Accept** or **Decline** on pending requests. Both show a toast and update the current page in place. Staff can use **Delete** in History to move a record to Trash, then
use **Undo** within 30 seconds or restore it from Trash within 30 days. **Empty Trash**
permanently removes all bookings in Trash after confirmation. Booking actions update
the current list in place. After staff decline a booking, **Undo** is available
for 30 seconds. **Reopen** in History returns a declined booking to Pending for
manual review and acceptance.

The **Room management** page has separate The Guesthouse and Kerusso Haven tabs.
The owner can add or edit room details and photos, enable or disable listings, and
restore rooms from Room Trash within 30 days. Moving a room to Trash shows an
**Undo** button in the confirmation toast for 10 seconds. **Check-in times** sets the
selected property's times: Standard (check-in 2:00 PM, check-out 12:00 PM) or Custom.
The booking page shows these times, and guests may add an estimated arrival time that
appears on the booking row and in the confirmation. Each card in Trash shows how many
days remain. **Empty Trash** permanently removes trashed rooms from both
properties after confirmation and keeps room names in past bookings.
Room card actions use labeled icons. Enabled rooms have a green status,
disabled rooms have a red status, and the red Trash icon opens confirmation.
Use the **Room promo** icon on a room card and select **Activate promo** to publish a
percentage discount for the selected dates. Room Management shows whether a
promo is active, scheduled, hidden while the room is disabled, or ended.
**Terminate discount** ends the room promo
or the selected general discount for new bookings after confirmation.
**Add room** also accepts an optional promo. **General discount** can target
both properties or either one separately.
Room promos and general discounts require an end date after the start date and
on or after today in Palawan. Both dates count toward the 21-night limit. Room
results show the highest current or upcoming promo, from the room or a general
discount.
Each stay night uses its highest eligible discount. In **Featured promos**, the owner
can choose one current or upcoming room or general promo per property. Upload a
JPEG, PNG, or WebP poster to feature it. The home banner opens when the first
poster is ready and cycles through the featured promos every four seconds.
The floating **Promo** button opens it again while a featured promo is available.
The Rooms page displays each published room promo's dates. For eligible stay
dates, Rooms and checkout display the original amount beside the discounted amount.

Run `node --check js/main.js` and `node --check js/admin.js` for JavaScript syntax, `git diff --check` for patch whitespace, and `node --test tests/bookingDates.test.mjs` for date, property, and availability checks.

## Deployment

The current frontend changes are on the `feat/two-property-booking` review branch. Stage the frontend with the Express backend for a same-origin Hostinger deployment. Verify the full booking and admin flows before cutover. [Current release handoff](HANDOFF.md)

Hostinger caches CSS and JavaScript. Bump `?v=` on the changed assets in the loading HTML pages and module imports. Keep backend secrets out of this repository.

The browser security policy restricts script requests and API connections to the same origin. Checkout and admin documents use `Cache-Control: no-store`. Browser restores clear guest form fields and recheck the server session before displaying the dashboard. Public static assets use the existing versioned cache.

Admin sessions survive browser restart for up to eight hours. During sign-in, select **Keep me signed in on this device for 7 days** on the verification form to use a seven-day session. **Log out** ends the current session immediately.

## Contact

- The Guesthouse: 0999 884 6076; theguesthouse.balinsasayaw2026@gmail.com; PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300.
- Kerusso Haven: kerussohaven@gmail.com; Balinsasayaw Seaside, Bancao-Bancao, Puerto Princesa City, Palawan.
