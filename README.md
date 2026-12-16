# CINEORA
[Open Cineora](https://cineora-qheb.onrender.com/)
**Your next big-screen experience starts here.**

A full-stack cinema booking and theatre management demonstration for the Frigga Cloud Labs internship assessment. All titles, venues, schedules and payments are illustrative. No payment credentials are collected.

![Cineora home](docs/screenshots/home.png)

## Try the live demo

[Service health](https://cineora-qheb.onrender.com/api/v1/health)

Register with fictional details and a unique test password. Choose Mumbai, open a movie, select a future show and pick an available seat. Continue to checkout, simulate a successful payment and download the PDF ticket. Cancel the booking from your ticket page to release the seat.

The hosted demo has customer registration only. Use the local setup below to explore the administrator dashboard.

## The problem

Two customers may see the same seat as available. A refresh, lost response or repeated click can leave inventory and order history inconsistent. Cineora keeps a show-specific seat map, acquires every requested seat together and confirms the order in a MongoDB transaction. A unique hold key makes a successful payment safe to retry.

## Start locally

Use Node 22.20 or a compatible 22.x release, npm 10, Git and a modern browser. The first local run downloads a MongoDB binary, so allow network access and free disk space. A local MongoDB installation is unnecessary. Ports 4100, 5173 and 27298 should be free. Stop an existing combined server before starting development or running the seed again.

Download the source ZIP and extract it, or clone the repository. Open a terminal in the project root.

### Windows PowerShell

```powershell
# From the repository root
npm.cmd ci
npm.cmd run setup
npm.cmd run seed
npm.cmd run dev
```

### Ubuntu

```bash
# From the repository root
npm ci
npm run setup
npm run seed
npm run dev
```

Visit http://localhost:5173. The Vite proxy forwards /api to Express on 4100. For the built app, stop development with Ctrl+C and run `npm run build` followed by `npm start`. Open http://localhost:4100. On Windows, npm.cmd works even where PowerShell restricts npm.ps1.

The root lockfile pins client and server dependencies. The package overrides update transitive file matching dependencies used by the development tools.

## Environment and demo accounts

- `npm run setup` creates server/.env from server/.env.example with a random signing key and random seed passwords. An existing file is preserved. Keep this file private. The client defaults to /api/v1. Copy client/.env.example to client/.env only to change that URL.
- Leave MONGODB_URI empty for local development. The service launches a one-member MongoDB replica set using WiredTiger and stores files in .data. The process stops with the server. Tests use separate disposable instances.
- The administrator email is SEED_ADMIN_EMAIL, initially admin@cineora.test. Use SEED_ADMIN_PASSWORD. Customers anika@cineora.test and dev@cineora.test share SEED_CUSTOMER_PASSWORD. Read these values locally in server/.env. You can also register a new customer. Changing seed variables will not change existing passwords.
- `npm run seed` creates or extends sample listings around the current Indian date. The first start also seeds an empty embedded database. To discard **all local demo data** intentionally, stop the app and run `npm run reset`. This is restricted to embedded development mode. Do not run reset to troubleshoot a login.
- Access lasts 15 minutes. Refresh sessions expire after seven days. Default hold duration is 300 seconds. The cleaning buffer is 15 minutes. See [deployment configuration](docs/DEPLOYMENT.md) for environment details.

## Demo walkthrough

1. Select Mumbai, browse Movies or open Afterlight from the home page. Search by title and filter by language, genre, format, certificate or release status.
2. Choose tomorrow to ensure an eligible cancellation. Select a time, sign in and choose up to six seats. Press Continue. Refresh checkout to see the existing reservation.
3. Choose success for a ticket or try failed, cancelled or timeout to release seats. A fee of ₹20 applies per seat. Use Download PDF for a ticket copy or Print ticket for paper.
4. Open your profile and My bookings. Cancellation is available more than two hours before showtime. Completed confirmed bookings unlock reviews. The seeded customers have viewing history.
5. As administrator, visit /admin. Inspect sales, users and audit records. Add a film, create a theatre and screen, then schedule a compatible screening. Use the ticket verification page to check the UUID under a ticket's QR.

![Seat selection](docs/screenshots/seats.png)

[Mobile home](docs/screenshots/mobile.png) · [Mobile seats](docs/screenshots/mobile-seats.png) · [Ticket](docs/screenshots/ticket.png) · [Admin](docs/screenshots/admin.png)

## Features and technology

Guests can discover titles and inspect availability. Customers manage reservations, tickets, wishlists, reviews and sessions. Administrators manage the catalogue, theatre and screen templates, pricing, schedules, customers and verification. The backend checks role and resource ownership. Sales, refunds and occupancy come from stored records.

React 19, Vite, Tailwind CSS, React Router, Context, Axios, React Hook Form, Zod, Lucide, Recharts, react-hot-toast, date-fns, qrcode.react and pdf-lib power the interface. Node, Express 5, Mongoose, MongoDB, bcryptjs, JWT, Helmet, Morgan, node-cache and express-rate-limit power the API.

```text
client/src/             React pages, reusable controls, hooks and component tests
client/public/images/   Local SVG posters and backdrops generated by art.js
server/                 HTTP app, models, services, seed, setup and integration tests
e2e/                    Playwright browser journeys
docs/                   Guides, QA evidence and screenshots
.github/workflows/      Continuous integration
package.json            Shared dependencies and root commands
```

## Architecture

```mermaid
flowchart LR
  Browser --> React
  React -->|Axios /api/v1| Express
  Express --> Auth
  Express --> Catalog
  Express --> Orders
  Express --> Reports
  Catalog --> Cache
  Auth --> MongoDB
  Catalog --> MongoDB
  Orders --> MongoDB
  Reports --> MongoDB
```

The API caches public catalogue reads for 60–120 seconds with at most 400 entries. Successful non-authentication mutations clear cached listings. Live inventory, sessions and payments bypass this cache. Request limits include five failed logins per 15 minutes per IP and 10 holds and five confirmations per minute per authenticated user.

## Database relationships

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ REVIEW : writes
  USER ||--o{ AUDITLOG : performs
  USER }o--o{ MOVIE : saves
  MOVIE ||--o{ REVIEW : receives
  THEATRE ||--o{ SCREEN : contains
  SCREEN ||--o{ SHOW : hosts
  MOVIE ||--o{ SHOW : scheduled
  SHOW ||--o{ HOLD : reserves
  USER ||--o{ HOLD : requests
  HOLD ||--o| PAYMENT : attempts
  HOLD ||--o| BOOKING : confirms
```

## Authentication

```mermaid
sequenceDiagram
  participant UI
  participant API
  participant DB
  UI->>API: Login
  API->>DB: Check bcrypt hash and save session digest
  API-->>UI: Access JWT and HttpOnly refresh cookie
  UI->>API: Protected request with JWT
  API->>DB: Verify live session and current role
  API-->>UI: Owned resource
  UI->>API: Refresh on reload or token expiry
  API->>DB: Match old digest and rotate
  API-->>UI: New token and cookie
```

## Booking workflow

```mermaid
flowchart TD
  Browse --> Show --> Seats
  Seats -->|POST /holds| Check{All seats free?}
  Check -->|No, HTTP 409| Seats
  Check -->|Yes| Checkout
  Checkout -->|Failed or cancelled| Release --> Seats
  Checkout -->|Success| Transaction
  Transaction --> Ticket
  Ticket -->|Eligible cancellation| Refund
```

## Seat lifecycle

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Held: conditional update
  Held --> Available: expiry or payment failure
  Held --> Booked: owner confirms before expiry
  Booked --> Available: eligible refund
```

One Show write checks all requested keys. Cleanup matches each previous hold ID so a delayed job cannot clear a replacement. Booking confirmation and cancellation update related records in a transaction. See [API examples](docs/API_DOCUMENTATION.md), [architecture](docs/ARCHITECTURE.md) and [database design](docs/DATABASE.md).

## Verification

The Windows verification run passed 19 backend tests, 9 frontend tests and 5 browser tests. Jest uses Node VM modules for the MongoDB driver’s dynamic imports, so Node may print an experimental feature warning.

```bash
npm run lint
npm test
npm run test:server
npm run test:client
npm run build
npm run test:e2e
```

npm test includes both server and client tests. Playwright requires a built client and a free port 4210. Windows uses Microsoft Edge. On Ubuntu first run `npx playwright install --with-deps chromium`. The CI workflow repeats these checks with disposable databases. See [test results](docs/TEST_REPORT.md).

## AI development experience

I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with OpenRouter for the initial schema review. I asked for a narrower proposal after the extension suggested fields that were already present. Codex helped build the application, operated the extension for the next four reviews at my request, applied the selected changes and ran the automated checks.

| Code0 activity | Decision and verification |
|---|---|
| Show query indexing | Kept existing indexes and added theatre/start. An integration test checks field order. |
| Seat locking | Rejected a stale-lock diagnosis. Tests check that failed payment clears inventory and stale cleanup preserves a newer hold. |
| Account validation | Added accessible feedback and tested both character and UTF-8 byte limits. |
| Multi-seat failure tests | Adapted the suggestion to verify a conflict leaves a free seat untouched and a failed payment releases both seats. |
| Dashboard reporting | Extracted the daily aggregation and tested refunds and sales across Indian midnight. |

See the [activity record](docs/CODE0_USAGE.md) for rejected recommendations and test outcomes.

## Further reading

[Learning and interview guide](docs/LEARNING_GUIDE.md) · [CodeZero activity records](docs/CODE0_USAGE.md) · [Limitations](docs/KNOWN_LIMITATIONS.md) · [Deployment](docs/DEPLOYMENT.md)

Future improvements include a more flexible seat designer, shared cache invalidation, admission tracking and accessibility testing with screen readers.

## Author

Raja Kamalani

B.Tech Computer Science and Engineering, RGUKT R.K. Valley

[GitHub](https://github.com/Kamalani09) · [LinkedIn](https://www.linkedin.com/in/raja-kamalani-2735572a6/)
