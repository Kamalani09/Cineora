# Deployment runbook

## Free demo with Render Blueprint

Use a dedicated Atlas database named **cineora_demo**. Grant a separate application user readWrite on that database alone. In Render, create a Blueprint from this repository's main branch and enter the SRV connection string ending in /cineora_demo before any query string as MONGODB_URI. Keep credentials in the dashboard. Allow the service's outbound IP ranges in Atlas and redeploy if the first connection timed out.

The Blueprint sets CINEORA_DEMO=1. Each startup adds missing movies and seven days of scheduled shows, preserving existing reservations. Restart to extend the schedule before the week ends. No development users or sample purchases are created. Register with fictional details and a unique test password. Payments are simulated. Render supplies the browser origin through RENDER_EXTERNAL_URL. Override CLIENT_URL for a custom domain. Verify the health endpoint, registration, seat selection and a simulated checkout after deployment.

## Combined service

Use a Node 22 web service on Render. Install dev dependencies for the build using `npm ci --include=dev && npm run build`. Start with `npm start`. Express serves client/dist and sends index.html on client routes. Set the health path to /api/v1/health. Inspect data.ready as well as the status. Use HTTPS and the exact browser origin without a trailing slash.

|Setting|Value|
|---|---|
|NODE_ENV|production|
|PORT|Use host-provided port|
|MONGODB_URI|Atlas application database connection string with a database name, TLS and replica-set support|
|CLIENT_URL|Public browser origin including scheme|
|JWT_ACCESS_SECRET|Independent random secret of at least 32 characters. Keep it in the service secret manager.|
|TRUST_PROXY|1 only behind a trusted single proxy hop. Otherwise leave unset.|
|SEAT_HOLD_DURATION_SECONDS|300|
|CLEANING_MINUTES|15|
|VITE_API_BASE_URL|/api/v1 in the client build|

Use an Atlas database user scoped to the intended database. Allow the backend's egress addresses and test connectivity. The URI must support sessions and transactions. Development seeding and reset intentionally reject external URIs. For a new external database register a designated user and have a database administrator verify the account and change its role to admin. Use the admin UI to populate theatres, movies, screens and shows. Never ship development credentials.

## Separate frontend

For Vercel use the repository root and copy vercel.example.json to vercel.json. Replace YOUR-RENDER-SERVICE with the actual backend service hostname. Keep /api requests proxied through the public frontend origin, including Set-Cookie. The second rewrite handles SPA navigation. Set CLIENT_URL on the backend to the Vercel origin. Check forwarding of Origin and cookies and verify the actual proxy topology before enabling trust proxy. The refresh cookie uses SameSite Strict and Secure in production. Direct browser calls between unrelated domains can lose this cookie. Prefer the combined service when feasible.

## Checks and troubleshooting

1. Visit /api/v1/health, register and refresh the page. A missing cookie suggests an HTTPS, path or proxy issue. A 403 on writes suggests an origin mismatch or missing X-Cineora header.
2. A startup transaction error calls for a replica-set URI. Timeouts often point to network access, credentials or DNS.
3. A blank route after reloading /movies usually means missing SPA fallback. Inspect the HTML and asset paths.
4. Configure backups and monitoring, review admin permissions, test recovery and load-test contention before relying on a hosted instance. The in-process cache and quota counters assume one service instance.
