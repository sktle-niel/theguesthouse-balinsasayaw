# Balinsasayaw Stays

Static booking site for The Guesthouse and Kerusso Haven by Balinsasayaw in Puerto Princesa, Palawan. The live site is https://rhythmic-gold-leopard-75.hostingersite.com/. Product facts, rates, assumptions, and release checks are in [PRODUCT.md](PRODUCT.md). The two-property work is local until deployed.

## How booking works

1. A guest chooses a property, dates, and guests on the home page, then moves to `rooms.html`. The room page can switch hotels and shows availability for every room type from the backend. It does not invent free rooms when the API is unavailable.
2. Selecting an available room opens `booking.html` with a stay summary and guest details form. The page checks availability, saves a pending booking, then displays its reference and server price quote.
3. Guests open the GCash or Bank Transfer dropdown. Each dropdown shows the selected hotel's approved receiving QR when configured, with contact instructions as the fallback. Staff check payment and availability before confirming the stay. See `HANDOFF.md` for the remaining staff dashboard work.

If a retry returns a booking the hotel has already confirmed or cancelled, checkout shows that status and the saved reference. Payment options are shown for pending bookings.

The frontend is static HTML, CSS, and native JavaScript modules. The sibling TypeScript API in `../backend-guesth` handles booking data. Customer checkout no longer calls the legacy PayMongo endpoints.

## Layout

| Path | Responsibility |
| --- | --- |
| `index.html` | Guest-facing sections and stay search |
| `booking.html`, `js/booking.js` | Room summary, guest details, pending request, and manual payment options |
| `admin.html`, `js/admin.js`, `css/admin.css` | Booking Overview, pending bookings, stay schedule, history, and booking Trash |
| `rooms.html` | Hotel filter, search controls, and room availability |
| `css/style.css` | Design tokens, layout, components, responsive rules |
| `js/main.js` | Page wiring and booking state transitions |
| `js/rooms.js` | Room search state, API refresh, and booking handoff |
| `js/lib/dates.js` | Date parsing and formatting |
| `js/lib/availability.js` | Room interval checks |
| `js/lib/roomSearch.js` | Per-tab search and selected-room handoff |
| `js/lib/catalog.js` | Property details, room copy, photos, and initial rates; the API owns the payable quote |
| `js/components/roomManagement.js` | Admin room editor, property tabs, and Room Trash |
| `js/components/featuredPromoAdmin.js` | Featured promotion selection and poster upload |
| `js/components/heroSlideshow.js`, `js/components/gallery.js` | Rooftop hero transitions, gallery navigation, and lightbox |
| `js/lib/bookingApi.js` | JSON API calls and HTTP errors |
| `js/components/` | Reusable property and room cards, select controls, gallery, and form controls |
| `assets/` | Client photos and Black Swallow logo |
| `.htaccess` | HTTPS, clean URLs, compression, cache rules |
| `AGENTS.md` | Engineering rules for future changes |

Checkout brand marks are sourced from Wikimedia Commons ([BDO](https://commons.wikimedia.org/wiki/File:BDO_Unibank_(logo).svg), [BPI](https://commons.wikimedia.org/wiki/File:Official_BPI_Logo.svg), [Metrobank](https://commons.wikimedia.org/wiki/File:Metropolitan_Bank_and_Trust_Company.svg), and [Visa](https://commons.wikimedia.org/wiki/File:Visa_Inc._logo_(2021%E2%80%93present).svg)). The BPI mark is credited to Bank of the Philippine Islands under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and displayed without visual changes.

The bank dropdown lists the 30 banks eligible to send merchant QR payments in the [BSP's QR Ph P2M list](https://www.bsp.gov.ph/PaymentAndSettlement/QR%20Ph%20P2M%20Participants.pdf) dated October 31, 2026. The logos identify participating banks and their apps. See [image sources](assets/img/banks/SOURCES.md).

To enable a receiving QR, add the hotel's approved public QR image to `assets/img/` and set the corresponding entry in `js/components/manualPayment.js` to `{ image, recipient }`. Use the site-relative image path and the exact recipient name shown by the receiving app. The image is loaded only after the booking API acknowledges the saved request. Local preview shows the dropdowns with contact instructions.

## Local preview

Start the loopback preview server:

```bash
python scripts/preview.py
```

Open `http://127.0.0.1:8787/` or `http://127.0.0.1:8787/rooms.html`. The static preview reads the public catalog, availability, and published photos. Choose a room and use sample guest details to view the manual payment options. The preview does not send booking requests or show booking references.

At `/admin`, use **Open dashboard preview** to exercise the dashboard with sample bookings. Preview accounts use sample credentials. Production sign-in uses the configured administrator email and verified sender. **Account Information** shows the **Administrator / Owner** role and the email for login codes, password-change codes, and reset links. **Forgot password?** requests a single-use link. [Administrator sign-in setup](../backend-guesth/README.md#administrator-sign-in)

## Booking desk

Booking Overview groups confirmed bookings and saved quotes by Palawan request date. Records without a saved quote still count as bookings and are flagged in the breakdown. The trend filters appear inline above 1040 px and open from the filter icon at smaller widths. **View totals by date** shows up to five rows per page with Back and Next. **Stay forecast** and **Upcoming check-outs** appear side by side above 1040 px and stack at smaller widths.

Bookings shows pending requests. Old Pending Review links open Bookings. Accepted and declined bookings appear in History. A green dot marks unseen requests created in the last 24 hours. Leaving Bookings marks requests shown there as seen for the current dashboard session.

Staff use **Accept** or **Decline** on pending requests. Both show a toast and update the current page in place. Staff can use **Delete** in History to move a record to Trash, then
use **Undo** within 30 seconds or restore it from Trash within 30 days. **Empty Trash**
permanently removes all bookings in Trash after confirmation. Booking actions update
the current list in place. After staff decline a booking, **Undo** is available
for 30 seconds. **Reopen** in History returns a declined booking to Pending for
manual review and acceptance.

The **Room management** page has separate The Guesthouse and Kerusso Haven tabs.
Staff can add or edit room details and photos, enable or disable listings, and
restore rooms from Room Trash within 30 days. Each card in Trash shows how many
days remain. **Empty Trash** permanently removes trashed rooms from both
properties after confirmation and keeps room names in past bookings.
Use **Promo** on a room card to
schedule a percentage discount. **Terminate discount** ends the room promo
or the selected general discount for new bookings after confirmation.
**Add room** also accepts an optional promo. **General discount** can target
both properties or either one separately.
Choose a start date and duration of up to 21 days. The start date counts as the first promo night.
Each stay night uses its highest eligible discount. In **Featured promos**, staff
can choose one current or upcoming room or general promo per property. Upload a
JPEG, PNG, or WebP poster to feature it. The home banner opens when the first
poster is ready and cycles through the featured promos every four seconds.
The floating **Promo** button opens it again while a featured promo is available.
For eligible stay dates, the Rooms and checkout pages display the original
amount struck through beside the discounted amount. Room edits in the local admin
preview are saved only in that browser and are visible in its customer preview.

Run `node --check js/main.js` and `node --check js/admin.js` for JavaScript syntax, `git diff --check` for patch whitespace, and `node --test tests/bookingDates.test.mjs` for date, property, and availability checks.

## Deployment

Hostinger deploys the frontend from Git `main` to `public_html`. The backend is a separate Hostinger Web App. A push to `main` deploys that repository. Release the backend first when work spans both repositories. [Current release handoff](HANDOFF.md)

Hostinger caches CSS and JavaScript. Bump `?v=` on the changed assets in the loading HTML pages and module imports. Keep backend secrets out of this repository.

## Contact

- The Guesthouse: 0999 884 6076; theguesthouse.balinsasayaw2026@gmail.com; PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300.
- Kerusso Haven: kerussohaven@gmail.com; Balinsasayaw Seaside, Bancao-Bancao, Puerto Princesa City, Palawan.
