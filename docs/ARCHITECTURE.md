# Architecture

Cineora runs as one Express service with a React client. Browser requests use /api/v1 through a Vite proxy in development and Express in a combined build. The single service keeps transactions and role checks easy to trace.

| File | Responsibility |
|---|---|
|client/src/main.jsx|Browser routes, authentication bootstrap, city and role-aware navigation|
|client/src/core.jsx|Shared Axios instance, refresh serialization, loading, formatting and UI primitives|
|client/src/catalog.jsx|Discovery, pagination, detail pages, reviews and city schedules|
|client/src/booking.jsx|Inventory polling, checkout, history and printable tickets|
|client/src/account.jsx|Registration, login, password and session controls|
|client/src/admin.jsx|Lazy-loaded editor, verification and Recharts reports|
|server/index.js|Environment checks, startup, cleanup and shutdown|
|server/app.js|HTTP controllers, routing, response envelope and error handling|
|server/db.js|Schema factory, indexes, connection lifecycle and transaction context|
|server/auth.js|Credential validation, access middleware, session rotation and request quotas|
|server/catalog.js|Show snapshots, overlap detection, public projections and cache|
|server/orders.js|Seat ownership, confirmation, cancellation and expiry|
|server/community.js|Reviews, analytics and administration|
|server/seed.js|Fictional listings, demonstration users and historical orders|

## Consistency boundaries

Scheduling increments a revision on the selected screen in the same transaction as the overlap query and insert. Writers to that screen contend on the revision. After a retry the later writer sees the earlier show. Intervals overlap if each starts before the other ends, including cleaning time.

A hold request stores a separate Hold and conditionally updates all named seat paths in one Show write. Every seat must exist, lack a booking and either lack a hold or have an expired one. The confirmation transaction queries by customer and hold, checks expiry and matches every seat owner again. Mongoose propagates the transaction session through AsyncLocalStorage. An exception aborts all related writes. An old cleanup job can only clear seats that still match its hold ID and expiry.

Public listings are cached for 60 seconds and details and theatres for 120 seconds. The cache key includes the request URL and generation. Writes outside authentication flush the process cache and advance the generation. This coarse strategy also protects against a slow read repopulating the current generation after a change. Live seat projections bypass the cache.

## Trust boundaries

The API validates each protected request against session expiry, revocation and current account state. The UI offers navigation guards for convenience. The database determines money, show eligibility and ownership. The browser only chooses seat identifiers and a simulated outcome. The service intentionally accepts no banking details.