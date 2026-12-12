# Balinsasayaw Stays — product facts

## Properties

The site books two distinct properties in Puerto Princesa:

| Property | Address | Contact |
| --- | --- | --- |
| The Guesthouse by Balinsasayaw | PEO Road, Bancao-Bancao, Puerto Princesa City, Palawan 5300 | 0999 884 6076; theguesthouse.balinsasayaw2026@gmail.com |
| Kerusso Haven by Balinsasayaw | Balinsasayaw Seaside, Bancao-Bancao, Puerto Princesa City, Palawan | kerussohaven@gmail.com |

The Guesthouse is a city guesthouse. Its HAPAG restaurant, rooftop, and garden courtyard are on site; the Balinsasayaw nipa huts are a separate nearby restaurant. Do not present The Guesthouse as a waterfront property. Kerusso Haven has separate rooms and a mangrove cottage. Do not use one property's photos to imply they depict the other.

## Room catalog and published nightly rates

Client message supplied 2026-12-07. Currency interpreted as Philippine pesos.

| Property | Room | Max guests | Nightly rate |
| --- | --- | ---: | ---: |
| Guesthouse | Standard Room | 2 | ₱1,500 |
| Guesthouse | Deluxe Double | 2 | ₱2,000 |
| Guesthouse | Deluxe Triple | 3 | ₱2,300 |
| Guesthouse | Deluxe Quadruple | 4 | ₱2,500 |
| Kerusso Haven | Deluxe Double | 2 | ₱2,300 |
| Kerusso Haven | Attic Room | 2 | ₱2,200 |
| Kerusso Haven | Cottage by the Mangrove | 2 | ₱2,300 |
| Kerusso Haven | Family Room | 4 | ₱2,600 |

Breakfast was stated with the Guesthouse rates. Kerusso breakfast inclusion needs client confirmation, so the site makes no claim about it. Room capacities follow the room names and client labels; confirm actual occupancy rules before production. Exact physical unit counts were not supplied; the backend currently treats each room type as one bookable unit. This deliberately avoids overselling but may hide additional rooms. Old Guesthouse bookings cannot be mapped reliably to the new room categories and conservatively block new Guesthouse categories for overlapping dates.

Kerusso photos in `assets/img/kerusso/` came from `C:/Users/user/Downloads/imgk` and match the client's screenshots. The Kerusso building original is 549×1191 pixels. The Guesthouse gallery and hero include client-supplied photos of rooftop dining, the games area, and the drinks bar. The games and drinks bar photos use responsive WebP variants. The header, footer, and favicon use the client's Black Swallow logo from `C:/Users/user/Downloads/Black Swallow Silhouette.png`. Guesthouse Deluxe Triple and Quadruple cards use property photos with a note that the room photos are pending.

## Booking and payment

The standalone preview shows the published catalog. The same-origin Express deployment enables the booking and admin flows after the database and server environment are configured.

Guests choose a property, check-in/out, guests, and room. The API owns availability, room capacity, and the price quote. The frontend sends a stable retry key and waits for a successful pending booking write before displaying the server quote and payment options. The owner publishes a receiving QR per property and bank or app in **Payment Gateway**. Guests can see that property's QR under GCash, Bank Transfer, or PayPal. Bank Transfer highlights Maya (PayMaya) and MariBank. Guests contact the hotel for payment details when a QR is unavailable or to ask about in-person card payments. Checkout shows a tap-to-call button when the property has a published mobile number and uses its email otherwise.

After paying, guests upload a screenshot or clear phone photo of the completed payment. The backend checks for readable payment details and tries to extract the reference. The guest checks or enters the number, fills in the payment account holder's name, and selects **Confirm receipt**. After the API acknowledges the receipt, a dialog shows the guest details, ten-letter booking reference, transaction number, and payment account name. Submitting the receipt sends the guest no email. With email configured, the guest's only email is the formal booking confirmation, with the same details in an attached PDF, sent after staff accept the booking. Staff review the private receipt image, account name, and submitted number, verify the payment manually, and confirm the stay after rechecking availability. Checkout keeps the booking pending and collects no payment credentials. Owner sign-in needs production email configuration and delivery verification. [Release handoff](HANDOFF.md)

## Owner workflow

**Bookings** is the pending queue. The owner accepts or declines requests there. **Booking history** retains accepted and declined records and allows declined requests to be reopened. Booking Overview combines the confirmed booking trend, latest pending requests, stay forecast, and upcoming check-outs. The stay forecast and upcoming check-outs appear side by side on large screens. Trend totals by date are paginated.

The owner activates room promos in **Room Management**. The room cards show publishing and promo status. Guests see each published room promo's dates on Rooms, and the server applies the best eligible discount per stay night.

Booking Trash and Room Trash each have a 30-day restore window and a separate **Empty Trash** confirmation. Room cards in Trash show days remaining. The owner email receives sign-in codes, password change codes, and single-use reset links requested from the login page.

## UX and design

The booking entry follows the multi-property pattern of Two Seasons Resorts: choose the property, dates, and guests on the home page, then open a dedicated room page. That page switches hotels, shows all room types for the selected hotel, and labels each room available, booked, unsuitable for the guest count, or unverified when the API fails. An available room opens a dedicated checkout with a stay summary and guest details, followed by payment options once the request is saved. The room selection is transferred through per-tab session storage. Guest details stay out of URLs and browser storage. Availability is informational until the backend confirms the booking. The visual direction uses a photo hero, transparent navigation, a compact booking bar, and editorial property cards with client-provided photos. The client-selected palette is volcanic slag `#3D3D3D`, alpine ice `#EBECEE`, lichen green `#C4E326`, and summit stone `#8A8C8F`; display headings use Cormorant Garamond and body text uses DM Sans, both self-hosted from `assets/fonts` (see `css/fonts.css`). Headings use sentence case. Photos fill their frames (`object-fit: cover`); the gallery lightbox shows them uncropped. Rooms list from the lowest nightly rate. Eligible room discounts apply automatically by stay date without a promo code. The guest picker supports one room per booking because the backend creates one room booking at a time. Keep the mobile flow fast, accessible, and truthful. Never invent ratings, testimonials, amenities, or cancellation policies.

## Release checks

Before a production push, verify actual room inventory, Kerusso breakfast, Guesthouse room-photo mapping, each property's manual payment policy, and staff access for manual confirmation. Push the backend before the frontend because `main` auto-deploys both Hostinger projects.
