# Engineering rules — guest booking frontend

Apply these rules to every change in this repository. Read `PRODUCT.md` and the current backend contract before changing booking or payment behavior. Preserve existing user changes.

The [handoff](HANDOFF.md) records the current release state. The [README](README.md) covers local preview and admin workflows. API details are in the [backend README](../backend-guesth/README.md).

## Safety and privacy

- Treat all browser input and server responses as untrusted. The backend validates every booking, payment, and lookup independently.
- Never put API secrets, payment credentials, admin tokens, or database credentials in HTML, JavaScript, logs, or Git.
- Do not expose booking lists, guest contact details, or payment data through public pages, forms, URLs, or browser storage. A public status flow must return only the minimum data needed and require a strong proof of ownership.
- Use `textContent` or explicit DOM nodes for untrusted data. Avoid `innerHTML` with user or API data.
- Store booking drafts only for the time and consent the guest chose. Do not persist payment details. Do not put personal data in query strings.
- Rate limiting belongs on the server. The UI must also disable duplicate submissions and handle HTTP 429 with a useful retry message.

## Booking correctness

- The booking API must acknowledge a stored booking before the UI presents a reference as valid or enables payment. Never hide a failed booking request.
- Do not assume the availability view reserves a room. Recheck on the server before a state change. Confirmed booking ranges use `[check-in, check-out)` so checkout day is free.
- Use a stable request reference for retries. Avoid creating duplicate bookings or payment intents on repeated clicks.
- Keep booking, payment, and status messages truthful. A successful payment poll alone is not proof that a booking was confirmed in the database.
- Keep property, room ID, rate, capacity, and contact details aligned with the backend catalog. The server quote is authoritative before payment. Never use one hotel's photos or amenities to describe the other.
- If exact physical room counts are unknown, use conservative availability and ask the owner before increasing bookable inventory.

## Maintainability and performance

- Prefer small named functions with one responsibility. Extract shared validation, fetch, date, and rendering logic when duplication appears.
- Keep state transitions explicit. Handle loading, success, HTTP errors, network failure, retries, and stale responses.
- For the expected 30–100 visits per day, use simple code and modest network polling. Stop polling when the dialog closes, the tab is hidden, or a terminal state is reached.
- Do not add caches or frameworks without evidence of a bottleneck. Keep image sizes and script payloads small.
- Explain non-obvious decisions in comments; remove obsolete comments and dead code. Update the JS `?v=` in `index.html` and all module imports when JavaScript changes. Update the CSS `?v=` when CSS changes. Dedicated pages such as `admin.html`, `booking.html`, and `rooms.html` have their own asset versions.

## Change checks

- Run `node --check js/main.js` and `git diff --check` after JavaScript edits.
- Run `node --test tests/bookingDates.test.mjs` when date or availability logic changes.
- Exercise the booking path and its failure states before release. Verify no personal information appears in URLs or browser console output.
- Coordinate API changes with `../backend-guesth`; update both sides and the relevant README in the same work.
