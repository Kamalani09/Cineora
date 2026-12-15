# Data model

Mongoose creates pluralized collections and ObjectId primary keys. All models include creation and update timestamps. Dates represent UTC instants. Money is integer paise. See server/db.js for the exact schema and server/catalog.js for write validation.

|Collection|References and invariants|
|---|---|
|users|Unique normalized email, bcrypt hash excluded from normal reads, role, suspension and Movie references in wishlist|
|sessions|User reference, device, last refresh, SHA-256 digest, expiry and revocation. The primary key identifies the device session. TTL on expires removes old records asynchronously.|
|movies|Indexed title and status, multilingual metadata, artwork paths, sold counter and review summary|
|theatres|Indexed city, address, amenities and active flag|
|screens|Theatre reference, row and column counts, aisle position, four prices, activity and scheduling revision|
|shows|Movie, Theatre and Screen references, start, film end and cleaning deadline. Compound indexes on movie/start, screen/start and theatre/start. Embedded layout and seats preserve prices after screen edits.|
|holds|User, Show and Movie references, selected keys, quoted amounts, expiry and status. The Show stores temporary owner IDs and expiry separately.|
|bookings|Unique hold ID prevents duplicate tickets, unique opaque ticket UUID enables verification. User/createdAt supports history. The copied display fields survive catalogue edits.|
|payments|Unique hold ID, user, amount and outcome. A cancellation changes success to refunded and records refundAt.|
|reviews|Unique user/movie pair, text and stars. Editing updates the existing row.|
|auditlogs|Actor, action, resource ID and relevant changes for administrative writes and refunds|

A typical seat starts as {tier: 0, price: 15000}. Reservation adds hold and expires. Payment replaces these fields with booking. Refund removes that booking field only when the stored booking ID matches. No TTL index touches Show. Embedded inventory bounds work to one document per show, at the cost of contention on busy shows.

The local development process starts a real one-member WiredTiger replica set under .data. The Jest and Playwright launchers each create a disposable replica set. An external URI must target a replica set or compatible sharded deployment. A standalone mongod cannot commit the multi-document operations.