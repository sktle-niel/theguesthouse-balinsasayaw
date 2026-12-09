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

Kerusso photos in `assets/img/kerusso/` came from `C:/Users/user/Downloads/imgk` and match the client's screenshots. Content photos fit entirely inside fixed frames without upscaling; gallery and Guesthouse room cards use the largest supplied files. The Kerusso building original is only 549×1191 pixels, so more detail requires a higher-resolution source from the client. The header, footer, and favicon use the client's Black Swallow logo from `C:/Users/user/Downloads/Black Swallow Silhouette.png`. Guesthouse Deluxe Triple and Quadruple room photos have not been supplied; those cards show property photos and say room photo to follow. Do not label property photos as exact room photos.

## Booking and payment

Guests choose a property, check-in/out, guests, and room; the API is authoritative for availability, eligibility, room capacity, and price quote. The frontend sends a stable booking reference and waits for a successful pending booking write before payment. The review displays the server quote. A fixed server-configured PayMongo deposit is collected via QR Ph. A signed paid webhook confirms the booking only if the room is still free. A paid conflict is recorded for staff reconciliation; a successful payment poll alone does not prove booking confirmation.

The site has no public guest lookup form. A private staff dashboard at `/admin` lists bookings and lets an authenticated owner accept or cancel them. PayPal is disabled until the owner supplies a link. The PayMongo account and webhook subscription must be verified before accepting live payments.

## UX and design

The booking entry follows the multi-property pattern of Two Seasons Resorts: choose the property, dates, and guests on the home page, then open a dedicated room page. That page switches hotels, shows all room types for the selected hotel, and labels each room available, booked, unsuitable for the guest count, or unverified when the API fails. An available room opens a dedicated checkout with a stay summary, guest details, deposit payment, and confirmation. The room selection is transferred through per-tab session storage. Guest details stay out of URLs and browser storage. Availability is informational until the backend confirms the booking. The visual direction uses a photo hero, transparent navigation, a compact booking bar, and editorial property cards with client-provided photos. The client-selected palette is volcanic slag `#3D3D3D`, alpine ice `#EBECEE`, lichen green `#C4E326`, and summit stone `#8A8C8F`; display headings use Cormorant Garamond and body text uses DM Sans. There are no promo fields or offers. The guest picker supports one room per booking because the backend creates one room booking at a time. Keep the mobile flow fast, accessible, and truthful. Never invent ratings, testimonials, amenities, or cancellation policies.

## Release checks

Before a production push, verify actual room inventory, Kerusso breakfast, Guesthouse room-photo mapping, PayMongo deposit policy, and the paid webhook subscription. Push the backend before the frontend because `main` auto-deploys both Hostinger projects.
