# Interactive Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make all ten real dashboard screens usable without an account, with isolated fictional changes and a reset button.

**Architecture:** The same business code runs on a separate demo NestJS instance and PostgreSQL database. The Next.js `/demo` route tree shares dashboard screens but uses a distinct same-origin API adapter and an HttpOnly demo session, never the production login state.

**Tech Stack:** NestJS, Prisma, PostgreSQL, Next.js, Jest, Vitest, Chromium.

**Spec:** `docs/superpowers/specs/demo-dashboard-parity.md`.

## Global Constraints

- Default lifetime: 24 hours from creation; browsing and reset do not extend it.
- Demo backend has separate storage, secrets and network access. No real banking, email or file upload. Public registration remains closed.
- Reset is confirmed, scoped to one workspace and atomic. Authenticated dashboard behavior stays unchanged.

## Review Focus

- Two simultaneous initial loads in one browser must not leave the UI attached to the wrong workspace (task 3).
- A stale tab must reflect a reset after revalidation, not keep displaying cached data (task 4).
- A seed failure must not delete existing edits (task 2).
- A production token or caller-supplied household identifier must not grant access to demo data (task 1).
- A pasted production CSV payload must not be accepted by the demo backend (task 2).

### Task 1: Isolated backend and session lifecycle

**Files:** `docker-compose.demo.yml`, `backend/src/app.module.ts`, `backend/prisma/schema.prisma`, migration under `backend/prisma/migrations/`, `backend/src/infrastructure/demo/demo-session.service.ts`, `demo-session.controller.ts`, and `demo-session.spec.ts` in that directory.

**Contract:** `POST /demo/session` returns `{ expiresAt: string, replacedExpiredSession: boolean }`; `fricly_demo` is an opaque HttpOnly, SameSite=Lax cookie, Secure in production. `DemoSessionService.resolve(token: string)` returns `{ userId, householdId, expiresAt }` or null. Only the demo runtime mounts this controller. The gateway derives identity and household from the session; caller-supplied household or auth headers never choose a workspace.

- [ ] Add failing tests: disabled runtime does not expose demo routes; two cookies resolve to different households; expired cookie cannot resolve or renew; a production token and override header cannot select another household; creation is throttled and cleanup removes only expired workspaces.
- [ ] Run `npm test --prefix backend -- demo-session.spec.ts` and confirm failure for missing behavior.
- [ ] Implement session storage, server-derived auth, expiry/cleanup and separate Compose deployment. Use an internal database network and an explicit gateway allowlist; do not attach production volumes, secrets or bank/mail providers.
- [ ] Re-run the targeted test against a disposable PostgreSQL instance and validate resolved `docker compose -f docker-compose.demo.yml config` without production credentials. Commit `feat(demo): isolate public demo sessions`.

### Task 2: Workspaces, sample actions and reset

**Files:** `backend/src/infrastructure/demo/demo-workspace.service.ts`, `demo-session.controller.ts`, `demo-workspace.spec.ts`, and the existing demo runtime's provider wiring. Reuse models from `backend/prisma/schema.prisma` and fixtures shaped by `backend/prisma/seed.ts`; do not run the dev seed in demo deployment.

**Contract:** `DemoWorkspaceService.seed(tx, householdId, userId): Promise<void>` seeds all dashboard sections; `POST /demo/reset` returns `204`; `POST /demo/import-example` imports the bundled CSV through the existing transaction import service. Demo banking and invitations stay within the seeded workspace.

- [ ] Add failing PostgreSQL tests: initial data covers every feature; two sessions edit independently; confirmed reset restores only caller workspace; seed failure rolls back edits; outside CSV payload rejected; bank and invitation flows never invoke network providers.
- [ ] Run `npm test --prefix backend -- demo-workspace.spec.ts` and confirm red.
- [ ] Implement deterministic relative-date seed, batched reset in a single transaction serialized with workspace writes, fixed sample file only, explicit demo adapters, and runtime block on arbitrary CSV/real integration routes.
- [ ] Re-run targeted tests and audit reset leaves cookie lifetime unchanged. Commit `feat(demo): seed and reset fictional workspaces`.

### Task 3: Shared dashboard and dedicated transport

**Files:** `frontend/src/app/demo/layout.tsx`, `frontend/src/app/demo/page.tsx`, demo route entrypoints matching `frontend/src/app/dashboard/`, `frontend/src/components/dashboard-sidebar.tsx`, `frontend/src/lib/api.ts`, `frontend/src/app/demo/demo-routes.test.tsx`, and `frontend/src/app/api/demo/[...path]/route.ts`.

**Contract:** One dashboard route manifest drives `/dashboard` and `/demo`; demo uses relative `/api/demo/*` only, with no production token/household storage. A same-origin proxy forwards only an explicit method/path allowlist, strips production auth and caller household headers, and uses `Cache-Control: no-store`.

- [ ] Add failing tests: all ten routes render anonymously; URLs stay under `/demo`; reload preserves changes; stale production localStorage is ignored; concurrent startup shares one in-flight request per tab and validates the cookie before reads; authenticated dashboard still uses production URLs.
- [ ] Run `npm test --prefix frontend -- src/app/demo/demo-routes.test.tsx` and confirm red.
- [ ] Extract the shared dashboard shell and route registration; pass an explicit demo transport/context into shared screens. Initialize the session in the persistent layout, retry once after expiry and show the expiry notice. Keep the existing app route private.
- [ ] Re-run targeted and full frontend tests. Commit `feat(demo): reuse dashboard screens with isolated transport`.

### Task 4: Reset UX and deployment verification

**Files:** `frontend/src/app/demo/demo-banner.tsx`, `frontend/src/app/demo/demo-banner.test.tsx`, `README.md`, `landing/demo/index.html`.

- [ ] Add failing Vitest tests: cancel issues no request; confirmed reset clears shared caches after success; reset failure keeps prior data and offers retry; stale tab revalidates on activation; the expiry notice appears when a prior workspace has expired.
- [ ] Run `npm test --prefix frontend -- src/app/demo/demo-banner.test.tsx` and confirm red.
- [ ] Implement the persistent demo banner, confirmation and reset behavior; switch the standalone demo entry to the actual dashboard demo via the deployment's configured public URL. Document demo runtime, TTL, sample-only CSV and simulated services.
- [ ] Run both suites and a Chromium smoke against disposable services: two browser contexts, ten direct routes, update budget and scenario, sample import, reload, cancel, reset, verify other context untouched; fail on production, bank or email requests. Verify at mobile and desktop widths and document pre-existing test failures independently. Commit `feat(demo): add confirmed reset and rollout checks`.
