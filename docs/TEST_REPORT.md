# Local verification

Windows, Node 22.20.0, npm 10.9.3, MongoDB 7.0.24 single-member replica sets, Playwright with Microsoft Edge. These are local results. There is no cloud CI or deployment result.

|Command|Observed result|
|---|---|
|npm run seed|18 movies and 848 shows. Repeated run preserved these totals.|
|npm run lint|Completed without diagnostics|
|npm run test:server|19 passed across two Jest suites|
|npm run test:client|9 passed in one Vitest file|
|npm run build|Succeeded. Vite reported ignored dependency directives, annotation warnings and an approximately 508 kB minified main chunk.|
|npm run test:e2e|5 passed in the submission copy (39.9 seconds)|
|npm start|Built home and /movies returned 200. Health ready was true. Admin login, analytics and logout returned 200.|

## Post-review verification

The clean submission copy passed the full suite. Both npm audit and npm audit --omit=dev reported zero known vulnerabilities at verification time. The full run included 33 passing tests. The additional checks cover MongoDB index ordering, multi-seat failure isolation, daily revenue at the IST date boundary and accessible password validation. The browser suite also checks the direct ticket download and extracts the one-page PDF text.

## What was exercised

- Supertest sends requests through Express to an isolated replica set. Tests cover customer-only registration, duplicate email, credential errors, rotation and replay, access and session expiry, remote revocation, password changes, suspension, administrator permissions, validation, cache invalidation, theatre and screen creation, concurrent scheduling and seat availability.
- Two Promise.all cases compete for identical and overlapping seats. Each checks exactly one 201, one 409, one active hold and exactly two claimed seats. Controlled expiry permits immediate reacquisition and rejects stale confirmation. The cleanup test checks the replacement remains held.
- Simulated failure, cancellation and timeout release seats. Concurrent confirmations return the same ticket. Wrong-user access, duplicate refunds, review ineligibility and payment throttling are exercised. Injecting a failed Payment.create rolls back seat and booking changes before a successful retry.
- React tests cover login and registration validation, card content, debounced filters, six-seat limit, deselection, price, countdown, checkout display and loading/error UI.
- Playwright covers guest routing and a 360px seat page, desktop registration through refund including checkout reload and QR ticket, 390px search and wishlist through logout, administrator film and show creation, and competing browser sessions. Selected captures are in screenshots/. Repeat runs write to test-results/screenshots/. The desktop journey checks uncaught page errors.
- The persistent local database reported 2 customers, 12 theatres, 18 movies, 848 shows, 8 confirmed historical bookings and ₹1,360 simulated revenue. The 848 includes 840 scheduled fixture shows and 8 historical shows.

## Clean checkout checks

A separate Windows checkout used npm ci and generated fresh development credentials. Local seeding ran twice with 18 films and 848 shows. Port 4310 was used for the API checks to avoid a running development instance. The bundled database uses port 27298. After restart, /movies returned 200, the health endpoint reported ready and the catalogue returned 18 movies and 12 theatres. The updated MongoDB driver requires VM modules in Jest. The server test command enables these explicitly. Both Jest suites exited normally after the change. The test runner now writes new browser captures to test-results/screenshots, leaving the published samples untouched.

## Defects found during development

The npm resolver initially failed while constructing the test dependency tree. Installing compatible versions and committing the lockfile resolved setup. Overbroad heading selectors and altered test encoding caused early browser failures. A logout returned undefined, leaving the protected route in its loading state. Explicit null now redirects the user. Admin select controls received explicit accessible names. Development origin validation now accepts the combined local service as well as the configured Vite origin.

## Coverage boundaries

The tests do not establish production security or capacity. No coverage percentage was measured. Cloud deployments, external MongoDB, Ubuntu, printing to a physical device, exhaustive timezone boundaries, every admin mutation, every rate limiter and full assistive technology support remain unverified.

## Hosted customer workflow on 16 December 2026

A Playwright run against [Render](https://cineora-qheb.onrender.com/) registered a fictional customer, logged out and signed in again. It reserved C4 in Mumbai, refreshed checkout with the hold active, confirmed a simulated payment and downloaded a one-page ticket. The PDF contained CONFIRMED, C4, INR and the matching booking ID. Cancellation succeeded and the page displayed Cancelled.

An earlier reservation attempt for A1 returned HTTP 502. The cause remains unconfirmed. The successful run used a fresh customer and a different seat. The hosted check covered the customer journey only.
