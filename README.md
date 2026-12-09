# Balinsasayaw Stays

Static booking site for The Guesthouse and Kerusso Haven by Balinsasayaw in Puerto Princesa, Palawan. The live site is https://rhythmic-gold-leopard-75.hostingersite.com/. Product facts, rates, assumptions, and release checks are in [PRODUCT.md](PRODUCT.md). The two-property work is local until deployed.

## How booking works

1. A guest chooses a property, dates, and guests on the home page, then moves to `rooms.html`. The room page can switch hotels and shows availability for every room type from the backend. It does not invent free rooms when the API is unavailable.
2. Selecting an available room opens `booking.html` with a stay summary and guest details form. The page checks current availability, saves a pending booking, and receives its reference and server price quote before enabling payment.
3. The guest can generate an in-page PayMongo QR Ph code. The backend webhook confirms a paid booking if the room is still free. The confirmation page appears only when the payment status API verifies both the deposit and the booking. Payment issues are kept for owner reconciliation.
4. Guests can contact the guesthouse with their reference. Staff manage reservations in the private `/admin` booking desk.

The frontend is static HTML, CSS, and native JavaScript modules. Booking data and PayMongo secrets are handled by the sibling TypeScript API in `../backend-guesth`. PayPal remains disabled until the owner supplies a link.

## Layout

| Path | Responsibility |
| --- | --- |
| `index.html` | Guest-facing sections and stay search |
| `booking.html`, `js/booking.js` | Room summary, guest details, payment, and booking confirmation |
| `admin.html`, `js/admin.js`, `css/admin.css` | Token-protected staff booking desk |
| `rooms.html` | Hotel filter, search controls, and room availability |
| `css/style.css` | Design tokens, layout, components, responsive rules |
| `js/main.js` | Page wiring and booking state transitions |
| `js/rooms.js` | Room search state, API refresh, and booking handoff |
| `js/lib/dates.js` | Date parsing and formatting |
| `js/lib/availability.js` | Room interval checks |
| `js/lib/roomSearch.js` | Per-tab search and selected-room handoff |
| `js/lib/catalog.js` | Property details, room copy, photos, and initial rates; the API owns the payable quote |
| `js/lib/bookingApi.js` | JSON API calls and HTTP errors |
| `js/components/` | Reusable property and room cards, select controls, gallery, form controls, payment panel |
| `assets/` | Client photos and Black Swallow logo |
| `.htaccess` | HTTPS, clean URLs, compression, cache rules |
| `AGENTS.md` | Engineering rules for future changes |

## Local preview

Start the loopback preview server:

```bash
python scripts/preview.py
```

Open `http://127.0.0.1:8787/` or `http://127.0.0.1:8787/rooms.html`. The static preview shows live availability and rates. For a PayMongo QR Ph test checkout, start the sibling backend with `PAYMONGO_LOCAL_CHECKOUT=1`, a PayMongo test secret, and a local database named with the `_test` suffix. Open the backend's loopback URL (default `http://127.0.0.1:3000/`). Use the test link returned by PayMongo when available.

Run the date, property, and availability checks with `node --test tests/bookingDates.test.mjs`.

## Deployment

Hostinger deploys the frontend from Git `main` to `public_html`. The backend is a separate Hostinger Web App. A push to `main` deploys that repository, so coordinate API and frontend changes.

Hostinger caches CSS and JS. When changing JavaScript, bump the `?v=` query in the `index.html` module script and every module import; bump the CSS query when changing CSS. Keep backend secrets out of this repository.

## Contact

- The Guesthouse: 0999 884 6076; theguesthouse.balinsasayaw2026@gmail.com; PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300.
- Kerusso Haven: kerussohaven@gmail.com; Balinsasayaw Seaside, Bancao-Bancao, Puerto Princesa City, Palawan.
