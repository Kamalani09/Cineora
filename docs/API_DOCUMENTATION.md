# HTTP API

Prefix every path below with /api/v1. Send JSON, the header X-Cineora: 1 on mutations and the configured Origin when calling from a browser. Protected requests need Authorization: Bearer <access JWT>. Refresh uses the scoped HttpOnly cookie. Include credentials when using Axios. Timestamps are ISO strings. IDs are MongoDB ObjectId strings unless indicated otherwise.

Success returns {"success":true,"data":...}. Validation failures return HTTP 422 and a message. Other common responses include 400 malformed input, 401 expired credentials, 403 denied, 404 missing or unowned record, 409 state conflict, 410 inactive reservation, 429 quota exceeded and 500 internal error.

## Identity

|Method and path|Access|Body or result|
|---|---|---|
|POST /auth/register|Guest|name, email, password, confirm. Creates a customer and returns user and token (201).|
|POST /auth/login|Guest|email, password. Returns user and token and sets refresh cookie.|
|POST /auth/refresh|Cookie|Rotates the secret and issues another access token.|
|GET /auth/me|Member|Current user|
|PATCH /auth/me|Member|name|
|POST /auth/password|Member|current, password. Revokes all sessions.|
|POST /auth/logout or /auth/logout-all|Member|Revokes current or all sessions|
|GET /auth/sessions|Member|current and items|
|DELETE /auth/sessions/:id|Member|Revokes an owned session|

## Discovery and reviews

|Method and path|Access|Parameters|
|---|---|---|
|GET /health|Public|ready indicates connection state|
|GET /movies|Public|Optional search, genres, languages, formats, certificate, status, sort (sold, release or rating), page from 1. Returns items and total. Twelve per page.|
|GET /movies/:id|Public|Non-archived movie|
|GET /theatres|Public|Optional city|
|GET /shows|Public|Required city and date YYYY-MM-DD in IST. Optional theatre and movie IDs.|
|GET /shows/:id/seats|Public|Show and seats keyed by A1 etc. No ownership tokens.|
|GET /movies/:id/reviews|Public|Optional page, five per page|
|PUT /movies/:id/reviews|Member|stars 1–5, text 2–900 characters. Requires completed viewing.|
|DELETE /movies/:id/reviews|Member|Removes own review|
|GET /wishlist|Member|Saved movies|
|PUT /wishlist/:id|Member|add boolean|

## Orders

All routes require an active member. Example path through the API with illustrative IDs and amounts follows.

1. POST /holds with `{"show":"0123456789abcdef01234567","seats":["A1","A2"]}`. Returns 201 with a hold ID, expires, selected seats, details and totals in paise. Duplicate seats and more than six seats are rejected.
2. GET /holds/:id returns the same active hold and server now. Reload this URL to recover a checkout.
3. POST /bookings/confirm with `{"hold":"0123456789abcdef01234568","outcome":"success"}`. Other values are failed, timeout and cancelled. Each negative outcome releases seats and records the attempt. A confirmed hold returns its existing booking on retry.
4. GET /bookings/me lists your history. GET /bookings/:id returns your ticket. PATCH /bookings/:id/cancel issues one simulated full refund before the two-hour cutoff.

An example conflict is `{"success":false,"message":"Selected seats are no longer available","code":"HTTP_409"}`. Refresh inventory before a new selection.

## Administration

Every endpoint here requires an active administrator. GET /admin/:kind lists up to 50 records per page. Kinds are movies, theatres, screens, shows, bookings, payments, users and logs. Users accept search. Bookings accept user. GET /admin/stats returns metrics, daily, popular, status and occupancy. POST /admin/verify takes ticket (UUID) and returns booking status, date and seat details. PATCH /admin/users/:id takes suspended (boolean).

POST /admin/:kind creates one of the following resources. PATCH /admin/:kind/:id uses the complete editable fields for movies, theatres and screens. Set movie status to Archived to hide a film. PATCH /admin/shows/:id cancels an eligible show. Use {"cancelled":true}. Active holds and paid seats prevent cancellation.

|Kind|Fields|
|---|---|
|movies|title, poster, backdrop, genres[], languages[], formats[], certificate, cast[], director, release, minutes, synopsis, status|
|theatres|name, city, address, amenities[], active|
|screens|name, theatre, rows 4–26, columns 2–20, aisle, prices[4], active|
|shows|movie, screen, start, language, format and optional prices[4]|

Example screen request — `{"name":"Audi 3","theatre":"0123456789abcdef01234567","rows":8,"columns":10,"aisle":5,"prices":[15000,20000,25000,35000],"active":true}`. A successful create returns 201 with the new ID in data.