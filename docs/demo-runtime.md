# Demo runtime (isolated backend)

## Topology
```
internet -> trusted front gateway (same host, TLS) -> 127.0.0.1:${DEMO_PROXY_PORT:-3101}
         -> demo-proxy (nginx-unprivileged, fixed config)
         -> demo_internal (internal: true, no route out) -> demo-backend -> demo-db
```
- Only `demo-proxy` publishes a port, bound to loopback. It is also the only container on a routable
  network (`demo_edge`), because Docker cannot publish ports from an internal-only network.
- `demo-backend` and `demo-db` sit solely on `demo_internal`: no outbound IP or DNS (verified, below).
- Client identity is the TCP connection. The proxy never copies a caller's `X-Forwarded-For`; it rebuilds the
  header from `$remote_addr`. Consequence: behind a front gateway every visitor shares the gateway's bucket
  (a global limit) until you list that gateway in `deploy/demo/trusted-front.conf` (`set_real_ip_from <addr>;`,
  empty by default). Only add an address you operate that overwrites `X-Forwarded-For` itself; behind Docker's
  published port it usually shows up as the bridge gateway address, so check it first. The backend trusts one hop.
- Limits: db 384 MiB / 0.5 CPU / 256 MiB tmpfs; backend 512 MiB / 1 CPU; proxy 64 MiB / 0.25 CPU; PID caps;
  `no-new-privileges`; backend and proxy run read-only with caps dropped.
- Request bodies are capped at 256 KiB at the proxy.

## Workspaces (Task 2)
- Creating a session seeds a fictional household in the same transaction (4 accounts, ~120 transactions with
  relative dates, budgets, savings goal, assets, a second member, a pending invitation, tags). A failed seed
  leaves no session, user or household.
- `POST /demo/reset` with body `{"confirm":true}` -> 204. One transaction wipes and reseeds the caller's workspace
  only; the session row, cookie and 24 h expiry are untouched. Anything else is 400.
- `POST /demo/import-example` imports the fixed bundled CSV (8 rows, relative dates) through the normal confirmed
  import; it takes no file or body content. Repeating it imports 0 (duplicates). `/transactions/import/*` is 404.
- Writes in one workspace are serialized by an in-process lock (so a reset never interleaves with a write).
  Single process only; replicas are unsupported.
- Banking uses the in-process mock adapter, forced whenever `DEMO_RUNTIME=true`, whatever `BANKING_PROVIDER`
  says. Invitations only create database rows (no mail is ever sent). `/auth`, `/invites/:token`, member
  addition and household creation are not routable; categories are read-only because they are shared.
- Storage bounds: each workspace may hold at most `DEMO_MAX_ROWS_PER_WORKSPACE` (default 1500) rows across
  transactions, accounts, connections, budgets, assets, tags, invitations and members; further writes return 413
  until a reset. Global bounds: `DEMO_MAX_ACTIVE_SESSIONS` (1000), 256 MiB tmpfs, 256 KiB request bodies.
  Remaining gaps: the cap is checked before a request, so one request can overshoot by its own size; text field
  lengths rely on the existing DTO validation; there is no per-session request-rate limit beyond creation.

## Run (disposable values only)
```
export DEMO_DB_PASSWORD=<demo-only> DEMO_JWT_SECRET=<demo-only, not the production one>
docker compose -f docker-compose.demo.yml up -d --build
```
The backend runs `prisma migrate deploy` on every start.

## Session lifecycle
`POST /demo/session` -> `{ expiresAt, replacedExpiredSession, replacedLostSession }`.
- 24 h from creation, never renewed. `replacedExpiredSession`: the cookie was ours and past its expiry
  (reported even if cleanup already deleted the row; the expiry is HMAC-signed inside the opaque token).
- `replacedLostSession`: the cookie was ours and still in date, but its workspace is gone, typically because
  the database restarted (data lives on tmpfs by design). After restarting `demo-db`, restart `demo-backend`
  too so migrations rerun.
- Forged or foreign cookies report neither flag and get a fresh workspace.
- Replicas are not supported: the rate limiter is in memory per process.

## Frontend (Task 3)
- `/demo` and `/demo/*` render the real dashboard screens (shared route manifest `src/lib/dashboard-routes.ts`, shared
  shell). `/dashboard` and `/demo` differ only by the explicit client given through `ApiProvider`: the demo's
  `DemoApiClient` talks to `/api/demo/*` only, stores nothing, and sends no token or household header. The signed-in
  app keeps the `api` singleton. `AuthProvider` does not read the stored token under `/demo`.
- The same-origin proxy `src/app/api/demo/[...path]/route.ts` forwards to the server-only `DEMO_BACKEND_URL`
  (e.g. `http://127.0.0.1:3101`, the loopback demo proxy; unset = demo closed, 503). It enforces the same method/path
  allowlist as the backend gateway, forwards only the `fricly_demo` cookie, strips auth/household/client-address
  headers, caps bodies at 256 KiB, answers `Cache-Control: no-store` and never reveals upstream errors.
- Demo equivalents of features that cannot run for real: "Importer l’exemple Fricly" replaces CSV upload
  (`POST /demo/import-example`), bank connection is labelled simulated, invitations show "simulée, aucun e-mail".
- Rate limiting sees the Next server's address (one shared bucket) unless that address is listed in `trusted-front.conf`
  and the proxy route forwards a client address; it does not today. This is a global limit, not a per-visitor one.
- A persistent banner labels all data as fictional and links to the real sign-in screen. Reset opens an
  accessible confirmation; cancel sends no request, failure keeps the visible data and offers retry, and a
  successful `POST /demo/reset` remounts the active screen so its fetched state is discarded.
- When a background tab becomes visible, it validates the cookie and remounts its active screen. This makes a
  reset from another tab visible without keeping stale client state; an expired or lost workspace also gets the
  corresponding notice.

## Public routing
- The public Next.js origin serves the real `/demo` route and its same-origin `/api/demo/*` handler. Configure
  the Next.js server with server-only `DEMO_BACKEND_URL=http://127.0.0.1:${DEMO_PROXY_PORT:-3101}` (or the
  equivalent private address); do not expose this setting as `NEXT_PUBLIC_*`.
- The old standalone page is only a handoff: `landing/demo/index.html` redirects to the configured public route
  `https://fricly.com/demo`. The front gateway must route `/demo` to Next.js, not back to that static file.

## Tests
Reproducible, disposable PostgreSQL (needs Docker and `psql` on PATH):
```
npm run test:demo --prefix backend
```
Starts a throwaway `postgres:16-alpine` on 127.0.0.1:55433 with a random password, drops/recreates its
`public` schema (the name must contain `demo_test`), runs the `demo-*.spec.ts` suites against the real `AppModule`,
and removes the container. Without `DEMO_TEST_DATABASE_URL` the DB cases are skipped.

## Verifying a running stack has no outbound path
```
docker compose -f docker-compose.demo.yml exec -T demo-backend node -e "fetch('https://1.1.1.1',{signal:AbortSignal.timeout(5000)}).then(()=>console.log('REACHED'),e=>console.log('blocked',e.cause?.code))"
```
Expected: `blocked ENETUNREACH`.
