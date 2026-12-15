# Learn Cineora by following a ticket

Start the app, sign in and pick tomorrow's show. Open the browser Network panel and filter by api/v1. Keep this guide beside the source. For each step, predict which request will appear before clicking. Use only demo accounts. Keep cookies and Authorization headers out of screenshots.

## 1. From a click to a page

Read client/src/main.jsx and client/src/core.jsx. React components are functions that describe the interface. React Router matches paths like /seats/:id to a component and makes the ID available through useParams. A Link changes the URL without restarting the app. Refreshing the page requests HTML again, which is why Express has a fallback route.

useState stores values that change what the customer sees. Context shares city and user with distant components. Props carry local values such as movie into Like. See how changing a city triggers a different request URL. A global store would be another option for a larger app, but the shared state here is small.

useData is a custom hook. It uses useEffect to start an Axios request when the URL changes. It exposes data, a refresh callback and an error. The cleanup function stops polling and prevents an old response from winning after navigation. A failed request renders State with a readable message. A query library could handle retries and deduplication at the cost of another dependency.

## 2. Follow an HTTP request

Read server/app.js, server/catalog.js and server/db.js. REST uses paths for resources and verbs for actions. GET /movies returns a page. POST /holds creates a reservation. Express middleware parses JSON, reads cookies and checks the origin. The controller chooses a service and wraps its return value. A service applies business rules, then uses a Mongoose model to query MongoDB. Errors reach a shared handler so a database exception is not displayed as a stack trace.

Try a search with punctuation. The browser waits for a short pause before sending the query. Zod accepts known fields, validates types and limits page size indirectly through the fixed result limit. The service escapes search text. Invalid filters can produce 422. Filtering in memory would require downloading every title. An index helps exact matches and sorting, though a case-insensitive substring search can still scan many titles.

## 3. Learn identity by reloading

Read client/src/account.jsx and server/auth.js. React Hook Form gathers input. Zod checks the fields, and the server repeats important checks independently. Registration ignores requested roles. bcrypt hashes a password using a salt and work factor. The server compares the submitted password against that hash during login.

Login sends an access JWT and sets an HttpOnly cookie. The access token stays in memory. Reloading loses it, so restore calls refresh. The browser sends the cookie automatically. The server hashes its random secret and swaps the matching digest for a new one in a conditional update. Replaying an old secret gets a 401. An Axios request interceptor attaches the access token. A response interceptor can refresh once and retry. The shared refresh Promise prevents a burst of 401 responses from triggering competing rotations.

Authentication identifies the customer. Authorization answers whether this customer may read a particular ticket. Try opening another customer's ticket in a separate profile. The database lookup includes the current user so the other profile receives 404. Revoking a session works immediately because the API looks up session state even for an unexpired JWT. This adds one read but allows prompt revocation. A purely stateless token would usually remain valid until expiry.

CORS controls browser sharing across origins. CSRF is the risk of a browser sending cookies with an unwanted request. Strict same-site cookies, an origin check and a required custom header protect mutation routes. A same-origin deployment simplifies these checks.

## 4. Understand show inventory

Read snapshot and inventory in server/catalog.js. A Screen is a template. A Show stores the generated seat keys, category and price for one screening. The first quarter of rows is Silver. Editing tomorrow's screen template cannot change yesterday's ticket. A separate document per seat would spread writes across documents and make multi-seat operations more complicated.

Admin scheduling increments the selected Screen revision before reading other shows. Two writers thus share a write target. Think of intervals as [start, until). A show ending its cleaning period exactly when the next show starts is valid. An overlapping show returns 409. Invalid languages and formats return 422.

## 5. Reproduce the race

Open client/src/booking.jsx and server/orders.js. Seats holds a local list of chosen IDs. SeatMap renders one button per ID. Polling updates the public map every six seconds. Only Continue calls reserve. Try A1 and A2 in one profile and A2 and A3 in a second profile.

Both browsers may see A2 free. The database condition joins each seat check with AND. If A2 is taken the entire request fails, leaving A3 untouched. MongoDB applies the change to one Show atomically. The transaction also saves the Hold. Cleanup checks the old owner before removing fields. Unlike a timer running in a browser, this works after a tab closes.

Clock uses the difference between the API's expires and now values. A reload fetches a fresh difference. The acceptance decision stays on the server. Change the seat expiry in an isolated test to exercise this without waiting five minutes. Read the controlled expiry case in server/api.test.js.

## 6. Follow the money

A Silver seat costs 15000 paise. A fee of 2000 paise per seat produces a one-seat quote of ₹170. Inspect the request body. It contains IDs, no price. pay verifies ownership and active status, inserts the booking, updates sales, conditionally replaces temporary seat fields and records a payment. Mongoose passes the session through the transaction callback. An exception rolls the entire operation back. A standalone MongoDB instance cannot provide this guarantee across collections.

Idempotency means repeating a successful confirmation returns the same ticket. The Hold ID acts as the key. A unique index is the database backstop. A timeout simulation records an unsuccessful attempt and frees the seats. A real processor would need separate reconciliation, signed provider callbacks and a strategy for delayed success.

The QR contains a random verification reference. Printing uses CSS to hide navigation. Cancellation checks ownership and cutoff before releasing booked seats, updating the payment and logging the refund in one transaction.

## 7. Explore the community and admin pages

In client/src/catalog.jsx a wishlist update replaces the current user in Context. The server uses addToSet to avoid duplicate references. Reviews require an ended, confirmed booking. server/community.js writes the review and recomputes rating inside a transaction. A precomputed counter would reduce reads for popular films but would need careful handling on edits.

In client/src/admin.jsx the editor builds fields from templates. The API validates them again. The dashboard reads actual database results. In the aggregation pipeline, group combines dates, sum counts tickets or rupees, objectToArray exposes embedded seat values, and lookup joins theatre names. If a chart looks wrong, compare a known cancellation with the booking status and run the aggregation on the isolated fixtures.

## 8. Operate and test the service

The catalogue cache stores public results in one Node process. Mutations clear old entries. Authentication and live inventory bypass it. Rate limits cap failed logins, registrations, refreshes, holds and confirmations. A 429 means wait for the window to reset. Multiple servers would need coordinated limits and invalidation.

Unit tests isolate behavior, such as the countdown with a simulated clock. Component tests in client/src/ui.test.jsx use a memory router and mock Axios. Integration tests in server/api.test.js call real Express routes through Supertest and a disposable replica set. End-to-end tests in e2e/booking.spec.js use Edge or Chromium with a built frontend. A failure at one level gives a clue about where to investigate. If a component passes but a browser login fails, check the cookie, origin and network response.

## Interview practice

Answer out loud before revealing each explanation.

### 1. Explain Cineora in two minutes.

It is a React and Express cinema demo. Customers browse fictional shows, reserve up to six seats, simulate payment and print a ticket. Administrators manage listings and schedules. MongoDB checks seat ownership and commits bookings atomically.

### 2. Why use MERN?

JavaScript runs at both ends. MongoDB can keep each show's changing inventory together. Express makes the HTTP boundaries explicit and React renders changes from state.

### 3. What happens from selection to ticket?

The map reads a show. Continue creates a hold. Checkout loads its price and expiry. Confirmation creates a booking and payment, then the ticket page loads the owned booking.

### 4. How does authentication work?

Login checks a bcrypt hash and creates a session. The API signs a short JWT. The client attaches it to protected requests.

### 5. How is authorization implemented?

The protect middleware loads the user and live session. Admin routes check the current role. Booking queries also match the current user.

### 6. How are passwords protected?

Registration uses bcrypt with cost 12. Normal user queries omit the hash. The server rejects inputs longer than 72 bytes.

### 7. How are sessions managed?

Each login creates a separate Session with a seven-day absolute expiry. The account page lists devices and can revoke a particular session.

### 8. How do you prevent double booking?

A conditional write checks all requested seats on one Show. Confirmation rechecks the owner and expiry inside a transaction.

### 9. What is a race condition?

Two requests can both see A1 available before either writes. An unconditional second write would overwrite the first customer's claim.

### 10. What happens when two customers claim A1?

One transaction wins. The other must retry or see the conflict and returns HTTP 409. A frontend selection alone grants no ownership.

### 11. Why is frontend locking insufficient?

Different browsers have independent memory and a delayed map. The server must enforce the rule at the shared database.

### 12. What happens if a customer closes the browser?

The hold persists until expiry. Eligibility checks immediately permit reuse after expiry, even if cleanup has not run.

### 13. What happens if payment fails?

The transaction releases only seats belonging to that hold, records the unsuccessful outcome and creates no ticket.

### 14. How are repeat payments prevented?

A confirmed hold returns its existing booking. Both Booking and Payment also have a unique hold key.

### 15. Why use transactions?

A failure after inserting a ticket could leave a charge without a matching seat. The transaction rolls back all writes together.

### 16. Why exclude live seats from caching?

Inventory can change within seconds. A cached response would create unnecessary conflicts and confuse viewers.

### 17. How does cache invalidation work?

A successful non-authentication mutation clears the in-process catalogue cache and advances its generation.

### 18. How does rate limiting work?

Express counts failed logins and registrations per client. Authenticated holds and payments use the user ID so another tab shares the quota.

### 19. Which MongoDB indexes matter most?

Unique email, ticket and hold indexes enforce identity. Screen/start and movie/start support scheduling. The session expiry TTL handles housekeeping.

### 20. How would you scale Cineora?

Start by measuring show contention and query plans. Share rate counters and cache invalidation across replicas before adding API workers. Keep final ownership checks in MongoDB.

### 21. Why store money in paise?

Integer addition avoids rounding errors. Two Silver tickets cost 30000 paise, plus 4000 in fees.

### 22. Can a user change their total in developer tools?

The interface can display anything locally. The server rebuilds the quote from Show seats and uses the stored hold amount.

### 23. What does the access token contain?

The signed claims identify the user and session, plus issue and expiry times. Authorization reads the current account.

### 24. What does rotation mean?

Refresh replaces the stored digest and sets a new cookie. Replaying the previous secret fails.

### 25. Why use an opaque refresh secret?

A random value can be compared by digest and invalidated in the database. The server has no need to decode claims from it.

### 26. Why is a TTL index insufficient for authentication?

TTL deletion runs asynchronously. The authentication query checks expires and revoked on every protected request.

### 27. How does logout everywhere work?

The API updates all sessions for the current user with a revocation timestamp and clears the browser cookie.

### 28. What prevents duplicate refresh attempts?

A shared Promise coordinates concurrent calls in one tab. Web Locks serialize refresh calls across tabs when available. Axios retries a failed request once.

### 29. What does CORS do here?

The API advertises the configured client origin for credentialed browser requests. It does not decide who owns a booking.

### 30. What limits cross-site form requests?

Mutations require the custom X-Cineora header and validate the browser Origin. The cookie also uses SameSite Strict.

### 31. What is a React prop in this project?

SeatMap receives show, selected and toggle from Seats. The parent owns the state and the child renders controls.

### 32. Why use Context?

The city and current user are needed in unrelated pages. Context avoids threading them through every intermediate component.

### 33. What does useEffect clean up?

The useData hook stops polling on unmount and ignores results from an obsolete URL. Clock clears its timer.

### 34. How is search debounced?

The Movies effect schedules a URL update after 300 milliseconds. A later edit cancels the previous timer.

### 35. How does pagination work?

The server validates a one-based page, sorts, skips earlier rows and limits the response to twelve movies.

### 36. What prevents search text becoming a regular expression?

The server escapes metacharacters before building the case-insensitive title expression.

### 37. Why store a screen snapshot?

Changing the screen template should not change the prices, aisles or inventory of a show that has already been sold.

### 38. How is cleaning time enforced?

The scheduling service adds the configured buffer to the film end. The overlap query uses that extended deadline.

### 39. How do simultaneous schedules serialize?

Both transactions increment the same screen revision before checking overlap. A conflicting transaction retries with the newer state.

### 40. Why store UTC instants?

A single instant is unambiguous. The date picker uses Indian midnight and the UI formats shows in Asia/Kolkata.

### 41. How do stale cleanup jobs stay safe?

The cleanup query includes the old hold ID and requires expiry. A newly acquired seat has a different ID.

### 42. What is a booking reference?

The booking ObjectId identifies the order. The QR uses a separate random UUID for admin verification.

### 43. When can customers cancel?

The booking must be confirmed and the show must start more than two hours from server time.

### 44. How do refunds avoid duplicate credits?

The transaction matches a confirmed booking and successful payment. It marks them cancelled and refunded and releases seats matching the booking.

### 45. How is review eligibility checked?

A confirmed booking for that movie and user must have ended. A unique user/movie pair permits one review that can be edited.

### 46. What does the aggregation pipeline compute?

Daily grouping counts bookings and sums confirmed payments from booking totals. A second pipeline counts booked seats and joins theatres.

### 47. What happens to an archived movie?

Public listings and new holds exclude it. Stored ticket details remain readable from the booking.

### 48. What does the backend conflict test measure?

Promise.all sends competing requests. The test checks one success, one conflict, one active owner and no extra seat on the losing side.

### 49. How does rollback get tested?

A Jest spy makes Payment.create fail. The test checks that the hold and seat survive, no booking remains and a later retry succeeds.

### 50. What does the browser suite add?

It exercises actual navigation, cookies, refresh, responsive controls, booking, admin forms and competing sessions against an isolated service.

### 51. What would you improve next?

Add measured query plans, more flexible seat layouts, account recovery and stronger operational monitoring. Validate each change with a targeted regression test.