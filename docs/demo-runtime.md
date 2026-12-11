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
- The proxy forwards `X-Forwarded-For` only if it is a single clean IP (the front gateway must set it to
  the client address); lists or junk are replaced by the connection address. The backend trusts one hop.
- Limits: db 384 MiB / 0.5 CPU / 256 MiB tmpfs; backend 512 MiB / 1 CPU; proxy 64 MiB / 0.25 CPU; PID caps;
  `no-new-privileges`; backend and proxy run read-only with caps dropped.
- Per-workspace data quota is deferred to Task 2.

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

## Tests
Reproducible, disposable PostgreSQL (needs Docker and `psql` on PATH):
```
npm run test:demo --prefix backend
```
Starts a throwaway `postgres:16-alpine` on 127.0.0.1:55433 with a random password, drops/recreates its
`public` schema (the name must contain `demo_test`), runs `demo-session.spec.ts` against the real `AppModule`,
and removes the container. Without `DEMO_TEST_DATABASE_URL` the DB cases are skipped.

## Verifying a running stack has no outbound path
```
docker compose -f docker-compose.demo.yml exec -T demo-backend node -e "fetch('https://1.1.1.1',{signal:AbortSignal.timeout(5000)}).then(()=>console.log('REACHED'),e=>console.log('blocked',e.cause?.code))"
```
Expected: `blocked ENETUNREACH`.
