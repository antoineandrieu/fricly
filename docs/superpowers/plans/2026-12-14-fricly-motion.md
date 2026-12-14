# Fricly Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make daily financial actions readable and responsive, with an earned, once-per-installation savings celebration on web, Tauri and Expo.

**Architecture:** Web and Expo own their motion primitives; Tauri renders the web UI. The server records an authorization-scoped financial milestone, and clients consume its opaque ID through local receipts. Implement the independent UI and milestone workstreams separately, then exercise the three integrated journeys.

**Tech Stack:** Next.js, Vitest/Testing Library, CSS, Recharts, Expo/React Native, SecureStore, NestJS/Jest, Prisma/PostgreSQL, Tauri.

**Spec:** `docs/superpowers/specs/2026-12-14-fricly-motion-design.md`

## Global Constraints

- 120 ms `cubic-bezier(0.2, 0, 0, 1)` feedback; 220 ms transitions, same curve on enter and `cubic-bezier(0.4, 0, 1, 1)` on exit; celebration 440 ms. No new runtime motion dependency.
- Reduced motion must not change displayed data, control availability, text, announcements or logical focus. No optimistic balances; only optimistic transaction categories.
- Fixtures and disposable DB only. Preserve the existing untracked plan; stage exact paths and use Conventional Commits. Do not read real financial data or credentials for tests.
- Keep the existing account ACL predicate and authorization responsibilities; no provider-specific types in the milestone contract.

## Review Focus

- An older response or a different household cannot overwrite or remain visible in the selected household (Task 2).
- A mutation removes a focused transaction in a long, filtered list without losing keyboard position (Task 3).
- A duplicate sync, rollback, access change, or target edit must not record a false achievement (Task 4).
- Viewing an event, then reopening or restarting, does not replay animation, including with reduced motion (Task 5).
- A failed save or sync leaves input/data intact and remains legible without animation (Task 1).

### Task 1: Motion primitives and action state

**Files:** `frontend/src/app/globals.css`, `frontend/src/components/ui/chrome.tsx`, `frontend/src/components/ui/period-picker.tsx`, `frontend/src/components/dashboard-shell.tsx`, dashboard account/budget pages and their dialogs, `mobile/src/components/screen.tsx`; create `frontend/src/components/ui/action-status.tsx`, `mobile/src/lib/motion.ts`, focused tests adjacent to the UI.

**Produces:** CSS `--motion-feedback`, `--motion-transition`, `--motion-enter`, `--motion-exit`, `.motion-press`, `.motion-enter`, `.motion-anchor`; `ActionStatus({ phase, message }: { phase: 'idle' | 'pending' | 'success' | 'error'; message?: string })`; Expo `useReducedMotion(): boolean` (default to reduced until OS preference is known), `motion` duration/easing exports.

- [ ] Add failing tests: pending status is announced; a failed budget submit retains input, keeps form open and shows an alert; successful sync shows a text confirmation; Escape restores trigger focus in the mobile menu.
- [ ] Run `cd frontend && npm test -- src/components/ui src/app/dashboard/accounts src/app/dashboard/budgets src/app/dashboard/layout.test.tsx`; confirm new assertions fail on existing UI.
- [ ] Wire tokens and statuses into existing controls; preserve labels and disabled behavior, transform from anchor/edge, and subscribe to Expo OS preference. Use reduced-motion CSS for every new CSS effect. Do not introduce animation-dependent visibility.
- [ ] Rerun focused frontend tests; run `cd mobile && npx tsc --noEmit`; expect success. Commit `feat(ui): add accessible motion and action feedback`.

### Task 2: Period changes on web and Expo

**Files:** `frontend/src/components/dashboard-view.tsx`, `frontend/src/app/dashboard/page.test.tsx`, `mobile/src/app/(app)/overview.tsx`, `mobile/src/components/dashboard-view.tsx`; create `frontend/src/components/ui/chart-domain.ts`, `frontend/src/components/ui/chart-domain.test.ts`, and `mobile/src/lib/period-request.ts`.

**Consumes:** Task 1 tokens, `ActionStatus`, and `useReducedMotion`. **Produces:** `chartDomain(previous: readonly [number, number] | null, values: readonly number[], comparable: boolean): [number, number]`; native request guard `createPeriodRequestGuard(): { begin(contextKey: string): () => boolean; invalidate(): void }`.

- [ ] Add failing tests: initial load has no synthetic amount; request B then C and resolve C before B; C remains shown; switching household clears previous values before new results arrive; when all values fit the existing domain, `[0, 100]` remains `[0, 100]`; overflow extends it; noncomparable data starts a new domain.
- [ ] Run `cd frontend && npm test -- src/app/dashboard/page.test.tsx src/components/ui/chart-domain.test.ts`; confirm red.
- [ ] Implement a request-generation guard per mounted context; hold and label the committed snapshot separately from the requested period. Build the web chart domain from semantic values including zero; disable Recharts initial animation, keep axes mounted, and apply 220 ms to the updated series only. Apply equivalent snapshot and scale behavior in Expo; keep any existing chart alternatives available.
- [ ] Repeat web tests and Expo `npx tsc --noEmit`; exercise rapid Next/Previous with deferred requests. Commit `feat(dashboard): keep period changes readable and race-safe`.

### Task 3: Transaction categorization and filters

**Files:** `frontend/src/app/dashboard/transactions/page.tsx`, its test, `frontend/src/components/transactions-list.tsx`, its test, `mobile/src/app/(app)/transactions.tsx`, `mobile/src/app/(app)/transactions/[id].tsx`, `mobile/src/lib/api.ts`, `mobile/src/types.ts`. If an existing native surface consumes fixture data, keep the fixture path separate from signed-in API transport and make its test interaction update only the fixture workspace.

**Consumes:** Task 1 statuses and tokens. **Produces:** `type CategoryMutationState = 'pending' | 'success' | 'error'`; Expo `updateTransactionCategory(id: string, categoryId: string | null, householdId: string): Promise<void>` backed by the same household-scoped mutation as web, plus scoped list/category reads for the native editor where absent.

- [ ] Add failing tests: `category appears while request is pending`, `failed mutation restores category and announces error`, `a second mutation on the same row cannot overwrite the first out of order`, `filter keeps focus and retained row keys`, `removed focused row returns focus to filter without scroll`.
- [ ] Run `cd frontend && npm test -- src/app/dashboard/transactions/page.test.tsx src/components/transactions-list.test.tsx`; confirm red.
- [ ] Implement per-ID pending/rollback with a synchronous in-flight guard and retained focusable controls; animate only affected visible entries or the changed chip. Keep pagination/order unchanged. In Expo, expose category editing in the detail screen with the signed-in household transport, a pending indicator and rollback; refresh the list on return without resetting its position.
- [ ] Rerun web tests, Expo typecheck, and confirm the focus behavior in a real browser. Commit `feat(transactions): give immediate feedback on categorization`.

### Task 4: Confirm savings milestone server-side

**Files:** `backend/prisma/schema.prisma`, new corresponding migration, `backend/src/application/use-cases/savings.service.ts`, `savings-milestone.service.ts` and `.spec.ts`, `transactions.service.ts`, `csv-import.service.ts`, `connections.service.ts`, `backend/src/api/controllers/savings.controller.ts` and its test; register the provider in the same module as `SavingsService`. Add a disposable PostgreSQL integration test for simultaneous sync/import.

**Produces:** savings response adds `achievement: { id: string } | null`; `SavingsMilestoneService.capture<T>(tx: Prisma.TransactionClient, householdId: string, mutate: () => Promise<T>): Promise<T>` owns before/after comparison for financial writes. Tables record at most one claim per `(goalId, viewerId)`; event IDs are independent of financial values. Viewer eligibility uses the same ACL as `SavingsService` reads. Changes to goal and relevant membership/account access serialize with the comparison, or invalidate the captured eligibility and retry on serialization conflict. Publish only after successful commit.

- [ ] Write failing tests for `crosses once on confirmed financial mutation`, `ignores duplicates, rolled-back mutation, target changes, access-only changes and existing achieved goals`, `only viewers with a confirmed scoped crossing receive an ID`, `concurrent deposits produce one ID`, and `GET does not write`.
- [ ] Run `cd backend && npm test -- savings connections transactions csv-import`; confirm red. Check manual create/delete, CSV and bank sync writers before making production edits; put provider calls outside the comparison transaction.
- [ ] Implement the persisted event with unique constraint and serializable compare/write retry bounded to three attempts. Compute exact authorized before/after using the existing savings detector and the same scope on both sides; a changed scope alone cannot qualify. Touch no nonfinancial writers except as needed to serialize/guard eligibility and goal changes. Return only an ID to the qualifying current viewer; suppress it when the current snapshot doesn't support reached. Preserve sync idempotence, `lastSyncAt` behavior and original errors.
- [ ] Run `cd backend && npx prisma generate && npx prisma validate && npm test && npm run build`; exercise Prisma migrations and concurrent integration test on disposable PostgreSQL; commit `feat(savings): persist confirmed scoped milestones`.

### Task 5: Savings UI, receipts and cross-platform E2E

**Files:** `frontend/src/app/dashboard/savings/page.tsx` and new test, `frontend/src/components/ui/goal-celebration.tsx`, `frontend/src/lib/api.ts`, `frontend/src/lib/demo-api.ts` and its test, `mobile/src/app/(app)/savings.tsx` and `_layout.tsx`, `mobile/src/lib/api.ts`, `mobile/src/types.ts`, `mobile/src/components/wallet-mascot.tsx`, `mobile/src/lib/savings-receipt.ts`, new `docs/superpowers/verification/2026-12-14-fricly-motion.md`.

**Consumes:** tasks 1–4, `achievement: { id: string } | null`. **Produces:** web and Expo `GoalCelebration` components showing established mascot and citron accent; scoped storage key `fricly:savings:celebration:<userId>:<householdId>:<eventId>` with separate demo namespace. Native `getSavings(householdId: string): Promise<SavingsSnapshot>` and `saveSavingsGoal(input: { name: string; targetAmount: number }, householdId: string): Promise<void>`.

- [ ] Write web tests for first eligible event, reload/reopen, motion reduction, and unchanged achieved state. Test that demo import can cross using confirmed demo data and goal edit does not manufacture an event. In real browser tests, use a unique test workspace per journey; verify both animation and receipt after reload.
- [ ] Run `cd frontend && npm test -- savings demo-api`; confirm new assertions fail.
- [ ] Implement the native route and web/native receipt. Store before starting the effect; deduplicate in-memory in the same session and default to static if durable storage fails. Keep accessible progress and reached text independent from celebratory graphics; use 440 ms without focus change. Expo reads/writes local keys via the platform existing storage abstraction; secure storage keys are encoded to its accepted character set.
- [ ] Run `cd frontend && npm test && npm run build`, `cd mobile && npx tsc --noEmit`, and `cd desktop && npm run build` in their respective directories. Verify production code scenarios from the spec on web at 320 px and desktop, Tauri, and Expo iOS/Android with reduced motion, an at-least-500-transaction fixture, rapid actions, and a confirmed financial input. Record the platform, input method and observed result for each journey; label unavailable platforms as unverified. Review diff against spec and commit `feat(savings): celebrate milestones on web and Expo`.
