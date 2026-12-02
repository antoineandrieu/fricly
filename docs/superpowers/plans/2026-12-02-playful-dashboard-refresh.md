# Playful Fricly Dashboard Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a warm, accessible and month-aware family-finance experience across all `/dashboard/*` routes without changing existing routes, access policy, CSV import, or bank-provider boundaries.

**Architecture:** Add one household-scoped backend dashboard snapshot endpoint that enforces the existing account visibility predicate and returns ISO-period data. Replace the dashboard shell with a shared top-nav and mobile menu, create focused visual primitives, then rebuild the overview and restyle each existing dashboard route using real data and unchanged actions. Demo data lives only in client state and is clearly labelled.

**Tech Stack:** NestJS 10, Prisma, Jest, Next.js 14 App Router, React 18, TypeScript, Tailwind 3, Recharts, Lucide, Vitest and Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-fricly-dashboard-refresh-design.md`

## Global Constraints

- Preserve `/dashboard`, `/dashboard/transactions`, `/dashboard/budgets`, `/dashboard/accounts` and `/dashboard/family`, plus all existing access-control rules.
- The dashboard endpoint takes only `month=YYYY-MM` and `X-Household-Id`; its account scope comes exclusively from `resolveAccountWhere`.
- Open Banking.io remains behind existing normalized backend contracts. Never expose credentials, provider connection data or bank-specific identifiers.
- All displayed monetary values use French formatting, the value's actual currency and tabular numerals. Numeric zero is not unavailable.
- Dashboard UI copy is French. Use warm canvas `#FFFEFA`, ink `#231B2C`, lime `#D8F781`, lilac `#EEE7FC` and a contrast-checked apricot token.
- The wallet illustration is an original, lightweight, `aria-hidden` SVG used only by the overview balance card.
- Do not persist or silently mix demo data with household data. The demo banner must offer `Revenir à mes données`.
- Preserve existing local `.gitignore` and untracked `docs/superpowers/plans/` work. Never stage either except this plan and files created by this plan.
- Use Conventional Commits. Run targeted RED and GREEN tests before each commit.

## Review Focus

1. A forged, missing or foreign household header must still get the existing 404 behavior, even when `month` is malformed; Task 1 owns controller-order and scope tests.
2. Month boundaries must be timezone-independent: February, a future month, and `YYYY-MM` validation must not leak adjacent transactions; Task 1 owns unit tests.
3. An account with non-EUR currency must return and render that currency rather than a global EUR default; Tasks 1 and 4 own API and UI tests.
4. A zero balance or zero monthly flow must render `0 €`; only missing data renders `Indisponible`; Tasks 1 and 4 own these tests.
5. Mobile at 320 px, keyboard menu use, chart table equivalence and error/empty/demo transitions must remain operable; Tasks 2 and 4 own tests.

---

## File map

| Area | Files | Responsibility |
|---|---|---|
| Dashboard API | `backend/src/application/use-cases/insights.service.ts`, `backend/src/api/controllers/insights.controller.ts` and their specs | month parsing, account-scoped aggregates, ISO trend periods and HTTP contract |
| Shared visual system | `frontend/tailwind.config.ts`, `frontend/src/app/globals.css`, `frontend/src/lib/format.ts`, `frontend/src/components/dashboard/*` | tokens, French formatting, surfaces, states, period control, chart table, mascot |
| Shell | `frontend/src/app/dashboard/layout.tsx`, `frontend/src/components/household-selector.tsx` and layout tests | top nav, mobile menu, household control and family link |
| Overview | `frontend/src/app/dashboard/page.tsx`, `frontend/src/hooks/use-dashboard.ts`, `frontend/src/lib/demo-dashboard.ts`, `frontend/src/types/index.ts`, `frontend/src/lib/api.ts` and dashboard tests | real snapshot, selected month, demo state and layout |
| Existing pages | dashboard `transactions`, `budgets`, `accounts`, `family` pages and their tests | shared visual language without changing their product actions |
| Documentation | root `README.md` and four listed Obsidian notes | architecture handoff, verification results and known gaps |

### Task 1: Month-aware Dashboard Snapshot API

**Files:**
- Modify: `backend/src/application/use-cases/insights.service.ts`
- Modify: `backend/src/application/use-cases/insights.service.spec.ts`
- Modify: `backend/src/api/controllers/insights.controller.ts`
- Create: `backend/src/api/controllers/insights.controller.spec.ts`
- Modify: `backend/src/test-utils/fake-prisma.ts` only if the snapshot queries need a currently missing fake operation.

**Interfaces:**
- Consumes: `resolveAccountWhere(accessService, userId, householdId)` and `BudgetCalculatorService.calculateBudgetStatus(householdId, month, accountWhere)`.
- Produces: `InsightsService.getDashboard(accountWhere: Prisma.AccountWhereInput, month: Date): Promise<DashboardSnapshot>` and `GET /insights/dashboard?month=YYYY-MM`.
- `DashboardSnapshot` has `period`, `balance`, `flows`, six ISO-keyed `trends`, category-level `budgets`, five descending `recentTransactions`, and explicit `availability` as specified in the design doc.

- [ ] **Step 1: Write failing service tests for period and account scope**

In `insights.service.spec.ts`, add cases that seed visible and non-visible accounts plus January, February and future-month transactions. Assert a `2026-02` snapshot includes only February visible-account values, returns `period: '2026-02'`, six ISO periods ending at `2026-02`, budgets calculated for February, and five most-recent visible transactions. Add a zero-value fixture that asserts numeric zero rather than unavailable.

- [ ] **Step 2: Run the focused service test to verify it fails**

Run: `cd backend && npm test -- --runInBand insights.service.spec.ts`

Expected: FAIL because `getDashboard` does not exist.

- [ ] **Step 3: Implement `getDashboard(accountWhere, month)` in `insights.service.ts`**

Validate month logic in a pure internal helper: generate UTC month start and exclusive next-month start; generate six `YYYY-MM` keys ending in the selected month. Obtain balances and currency from visible accounts, calculate flows from selected-month visible transactions, map `BudgetCalculatorService.calculateBudgetStatus`, and fetch five visible transactions ordered by `date: 'desc'` with category. Return unavailable states only where there are no eligible accounts or the source is truly absent, never for numeric zero.

- [ ] **Step 4: Run the focused service test to verify it passes**

Run: `cd backend && npm test -- --runInBand insights.service.spec.ts`

Expected: PASS.

- [ ] **Step 5: Write failing controller tests for validation and ACL**

In `insights.controller.spec.ts`, mock `AccessService` and `InsightsService`. Assert `month=2026-02` calls `resolveAccountWhere` before `getDashboard`; malformed `2026-2`, `2026-13`, no header and a foreign household get the same 404 or 400 contract chosen by the existing `where()` resolver and never call the aggregate service when unauthorized. Assert the route never accepts an account id from the query.

- [ ] **Step 6: Run controller tests to verify they fail**

Run: `cd backend && npm test -- --runInBand insights.controller.spec.ts`

Expected: FAIL because `/insights/dashboard` and strict month validation do not exist.

- [ ] **Step 7: Implement `GET /insights/dashboard` in `insights.controller.ts`**

Add a DTO or query parser that accepts only `/^\d{4}-(0[1-9]|1[0-2])$/`. Resolve account scope first, then pass a safe UTC month date to `getDashboard`. Keep all existing insights routes unchanged.

- [ ] **Step 8: Run backend verification and commit**

Run: `cd backend && npm test -- --runInBand && npm run build`

Expected: all non-DB-gated suites pass.

```bash
git add backend/src/application/use-cases/insights.service.ts backend/src/application/use-cases/insights.service.spec.ts backend/src/api/controllers/insights.controller.ts backend/src/api/controllers/insights.controller.spec.ts backend/src/test-utils/fake-prisma.ts
git commit -m "feat: add month-aware dashboard snapshot"
```

### Task 2: Shared Dashboard Tokens, Formatters and Navigation Shell

**Files:**
- Modify: `frontend/tailwind.config.ts`
- Modify: `frontend/src/app/globals.css`
- Create: `frontend/src/lib/format.ts`
- Create: `frontend/src/lib/format.test.ts`
- Create: `frontend/src/components/dashboard/surface.tsx`
- Create: `frontend/src/components/dashboard/data-state.tsx`
- Create: `frontend/src/components/dashboard/period-picker.tsx`
- Create: `frontend/src/components/dashboard/wallet-mascot.tsx`
- Modify: `frontend/src/app/dashboard/layout.tsx`
- Create: `frontend/src/app/dashboard/layout.test.tsx`
- Modify: `frontend/src/components/household-selector.tsx`

**Interfaces:**
- Consumes: existing `HouseholdProvider`, `HouseholdGate`, `HouseholdSelector`, `useAuth` and all existing routes.
- Produces: `formatMoney(amount: number, currency: string): string`, `formatMonth(period: string): string`, `Surface`, `DataState`, `PeriodPicker`, `WalletMascot`, and a desktop top nav plus mobile accessible menu.

- [ ] **Step 1: Write failing formatter and shell tests**

In `format.test.ts`, assert EUR and USD format in `fr-FR`, tabular output class where it is rendered, negative signs, `0 €`, and a null/unavailable presentation helper. In `layout.test.tsx`, mock auth and household context; assert desktop links are French and point to existing routes, Family is absent from the primary nav, household UI exposes `Gérer la famille`, and the mobile menu opens from a named control, closes with Escape, and has all four primary links.

- [ ] **Step 2: Run focused frontend tests to verify they fail**

Run: `cd frontend && npm test -- src/lib/format.test.ts src/app/dashboard/layout.test.tsx`

Expected: FAIL because the components and formatters do not exist and the sidebar remains.

- [ ] **Step 3: Define the Fricly tokens and primitives**

Replace the blue `primary` tokens with named Fricly color groups in `tailwind.config.ts`; set the canvas and ink defaults in `globals.css`; include a visible `:focus-visible` style. Implement `formatMoney`, `formatMonth`, lightweight `Surface`, `DataState`, `PeriodPicker`, and original SVG `WalletMascot`. Ensure `WalletMascot` is `aria-hidden` and no component embeds private data or mock banking data.

- [ ] **Step 4: Replace the dashboard sidebar with the validated hybrid navigation**

In `layout.tsx`, retain auth redirect, `HouseholdProvider` and `HouseholdGate`. Replace the fixed sidebar with a top desktop nav and an accessible mobile menu. Use links, not buttons, for route navigation. Add a close button with an accessible name, Escape listener cleanup, and 44 px controls. Add the Family route as a named item/action inside the household selector without changing selector semantics.

- [ ] **Step 5: Run focused frontend tests to verify they pass**

Run: `cd frontend && npm test -- src/lib/format.test.ts src/app/dashboard/layout.test.tsx`

Expected: PASS.

- [ ] **Step 6: Run build and commit**

Run: `cd frontend && npm test && npm run build`

Expected: all frontend tests pass and Next type checking succeeds.

```bash
git add frontend/tailwind.config.ts frontend/src/app/globals.css frontend/src/lib/format.ts frontend/src/lib/format.test.ts frontend/src/components/dashboard frontend/src/app/dashboard/layout.tsx frontend/src/app/dashboard/layout.test.tsx frontend/src/components/household-selector.tsx
git commit -m "feat: add playful dashboard shell and design tokens"
```

### Task 3: Typed Dashboard Client, Demo State and Accessible Overview Components

**Files:**
- Modify: `frontend/src/types/index.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/lib/api.test.ts`
- Create: `frontend/src/hooks/use-dashboard.ts`
- Create: `frontend/src/hooks/use-dashboard.test.tsx`
- Create: `frontend/src/lib/demo-dashboard.ts`
- Create: `frontend/src/components/dashboard/balance-hero.tsx`
- Create: `frontend/src/components/dashboard/flow-stat.tsx`
- Create: `frontend/src/components/dashboard/trend-chart.tsx`
- Create: `frontend/src/components/dashboard/budget-progress.tsx`
- Create: `frontend/src/components/dashboard/recent-transactions.tsx`
- Create: corresponding `*.test.tsx` files under `frontend/src/components/dashboard/`.

**Interfaces:**
- Consumes: `GET /insights/dashboard?month=YYYY-MM`, `formatMoney`, `formatMonth`, `Surface`, `DataState`, `PeriodPicker`.
- Produces: frontend `DashboardSnapshot` type, `api.getDashboard(month: string)`, `useDashboard()` `{ month, snapshot, loading, error, isExample, previousMonth, nextMonth, retry, showExample, hideExample }`, and overview component props typed exclusively from `DashboardSnapshot`.

- [ ] **Step 1: Write failing API and hook tests**

In `api.test.ts`, assert `getDashboard('2026-02')` requests `/insights/dashboard?month=2026-02` with auth and `X-Household-Id`. In `use-dashboard.test.tsx`, assert the hook loads an initial current ISO month, changes month without preserving stale data, exposes retry after an error, and `showExample` replaces only local display state while `hideExample` returns to the last successful real snapshot without issuing a write.

- [ ] **Step 2: Run hook and API tests to verify they fail**

Run: `cd frontend && npm test -- src/lib/api.test.ts src/hooks/use-dashboard.test.tsx`

Expected: FAIL because no typed dashboard client or hook exists.

- [ ] **Step 3: Implement typed API client and dashboard state**

Add exact frontend interfaces mirroring the snapshot endpoint. Add `api.getDashboard(month)`. Implement `useDashboard` with request cancellation or request ids so an older response cannot overwrite a newer selected month. Put the agreed fictional values in `demo-dashboard.ts`; no demo data is sent to the backend or stored in localStorage.

- [ ] **Step 4: Write failing component tests for accessible data states**

For overview components, assert: balance card contains `WalletMascot` but no decorative image role; a zero flow renders `0 €`; unavailable blocks render `Indisponible`; a trend chart renders a Recharts region plus a six-row semantic table whose month, income and expenses match the data; budget progress exposes category, spent, limit and text status; recent transactions show date, sign, currency and category fallback.

- [ ] **Step 5: Implement focused overview components**

Use existing `recharts`, semantic headings and named regions. `TrendChart` has a visually integrated table alternative rather than relying on chart tooltips. Do not hard-code EUR: format with each returned currency. Implement budget states `ON_TRACK`, `NEAR_LIMIT`, `OVER_LIMIT` and `UNAVAILABLE` with text labels plus contrast-checked color.

- [ ] **Step 6: Run component and frontend verification**

Run: `cd frontend && npm test -- src/lib/api.test.ts src/hooks/use-dashboard.test.tsx src/components/dashboard && npm run build`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/types/index.ts frontend/src/lib/api.ts frontend/src/lib/api.test.ts frontend/src/hooks frontend/src/lib/demo-dashboard.ts frontend/src/components/dashboard
git commit -m "feat: add typed dashboard data and overview components"
```

### Task 4: Implement the Overview Route and Its User-Facing States

**Files:**
- Modify: `frontend/src/app/dashboard/page.tsx`
- Create: `frontend/src/app/dashboard/page.test.tsx`

**Interfaces:**
- Consumes: `useDashboard`, `BalanceHero`, `FlowStat`, `TrendChart`, `BudgetProgress`, `RecentTransactions`, `PeriodPicker`, `DataState`, `DashboardSnapshot`.
- Produces: the normal `/dashboard` page with desktop asymmetric grid and single-column mobile ordering.

- [ ] **Step 1: Write failing page tests from the approved composition**

Mock `useDashboard`. Assert that a real snapshot renders the French title, selected month, lime balance, six-month chart table, income and expense cards, budgets and five recent transactions. Assert previous and next month controls call hook actions. Assert loading, empty, error with retry, unavailable, and an old-sync date. Assert `Voir un exemple` shows a persistent example banner and values 8 420 €, 4 850 €, 3 275 €, courses 485 / 600 €, transport 120 / 250 €, and `Revenir à mes données` restores real data.

- [ ] **Step 2: Run page tests to verify they fail**

Run: `cd frontend && npm test -- src/app/dashboard/page.test.tsx`

Expected: FAIL because the old English dashboard fetches overview and insights directly.

- [ ] **Step 3: Replace the monolithic dashboard page**

Remove direct `getOverview()` and `getInsights()` calls. Compose the hook and focused components in the approved order. Use a 1-column mobile layout and an approximately 2/3 to 1/3 desktop grid. Set responsive styles that hide the decorative mascot before it affects balance readability. Keep no unused pie breakdown or hard-coded colors.

- [ ] **Step 4: Add explicit viewport regression assertions**

In the page test, use a 320 px viewport setup and assert no desktop-only navigation control is required to access period, balance, income or expenses. Check visible text and semantic order rather than asserting Tailwind class strings.

- [ ] **Step 5: Run focused page tests and build**

Run: `cd frontend && npm test -- src/app/dashboard/page.test.tsx && npm run build`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/app/dashboard/page.tsx frontend/src/app/dashboard/page.test.tsx
git commit -m "feat: rebuild overview with real household data"
```

### Task 5: Restyle Transactions and Budgets Without Changing Their Behavior

**Files:**
- Modify: `frontend/src/app/dashboard/transactions/page.tsx`
- Modify: `frontend/src/app/dashboard/transactions/page.test.tsx`
- Modify: `frontend/src/app/dashboard/transactions/import-dialog.tsx`
- Modify: `frontend/src/app/dashboard/transactions/import-dialog.test.tsx`
- Modify: `frontend/src/app/dashboard/budgets/page.tsx`
- Create: `frontend/src/app/dashboard/budgets/page.test.tsx`

**Interfaces:**
- Consumes: `Surface`, `DataState`, `formatMoney`, shared tokens and the existing CSV import and budget API methods.
- Produces: visually consistent Transactions and Budgets pages while retaining all existing mutation, filtering and import contracts.

- [ ] **Step 1: Write failing visual-behavior tests for Transactions and Budgets**

Extend transaction tests to assert French page headings, compact filter surfaces, actual signed amounts and an unchanged `Importer un CSV` interaction for owners only. Create budget-page tests that assert active budget status text, category icon/name, spent/limit using real currency, zero versus unavailable, and existing create/update/delete action controls where present.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd frontend && npm test -- src/app/dashboard/transactions/page.test.tsx src/app/dashboard/transactions/import-dialog.test.tsx src/app/dashboard/budgets/page.test.tsx`

Expected: FAIL because the shared Fricly surfaces and status presentation are absent.

- [ ] **Step 3: Migrate Transactions and import dialog to shared visual primitives**

Preserve pagination, filters, transaction mutations, CSV preview selection, error handling, and the owner-only import affordance. Replace page-specific gray/blue surfaces with shared primitives and French copy. Do not alter CSV endpoint payloads, file retention behavior or duplicate rules.

- [ ] **Step 4: Migrate Budgets to shared visual primitives**

Use `BudgetProgress` semantics for active budgets. Keep the current API and mutation flow. For a missing budget computation, show an explicit unavailable or empty state rather than fabricated status.

- [ ] **Step 5: Run tests and commit**

Run: `cd frontend && npm test -- src/app/dashboard/transactions/page.test.tsx src/app/dashboard/transactions/import-dialog.test.tsx src/app/dashboard/budgets/page.test.tsx && npm run build`

Expected: PASS.

```bash
git add frontend/src/app/dashboard/transactions frontend/src/app/dashboard/budgets
git commit -m "feat: restyle transactions and budgets for Fricly"
```

### Task 6: Restyle Accounts and Family Without Breaking Sharing or Sync

**Files:**
- Modify: `frontend/src/app/dashboard/accounts/page.tsx`
- Modify: `frontend/src/app/dashboard/accounts/page.test.tsx`
- Modify: `frontend/src/app/dashboard/accounts/accounts-page.spec.tsx`
- Modify: `frontend/src/app/dashboard/accounts/share-dialog.tsx`
- Modify: `frontend/src/app/dashboard/family/page.tsx`
- Modify: `frontend/src/app/dashboard/family/page.test.tsx`

**Interfaces:**
- Consumes: shared tokens, `Surface`, `DataState`, `formatMoney`, `HouseholdSelector` family link, existing account-sharing and household APIs.
- Produces: Fricly-styled Accounts and Family pages with the same permissions and actions.

- [ ] **Step 1: Extend existing page tests with non-regression cases**

For Accounts, assert owner versus viewer controls remain distinct, sharing dialog still grants/revokes only allowed viewers, sync action remains callable, and account balances render their own currency. For Family, assert invites, guardians and member role controls remain reachable from the new visual hierarchy.

- [ ] **Step 2: Run focused tests to verify the visual contract is absent**

Run: `cd frontend && npm test -- src/app/dashboard/accounts/page.test.tsx src/app/dashboard/accounts/accounts-page.spec.tsx src/app/dashboard/family/page.test.tsx`

Expected: FAIL on new French hierarchy, shared surface or currency assertions while existing behavioral assertions remain baseline evidence.

- [ ] **Step 3: Migrate Accounts and sharing dialog**

Use shared cards and data states. Preserve all role-derived controls, invite/share behavior and connection sync calls. Do not display `connectionData`, provider identifiers or any secret fields.

- [ ] **Step 4: Migrate Family page**

Use shared cards and grouped member states. Keep invite creation, revocation, guardian assignment and membership constraints. Family remains reachable through household control, not a top-level primary nav item.

- [ ] **Step 5: Run focused tests and commit**

Run: `cd frontend && npm test -- src/app/dashboard/accounts/page.test.tsx src/app/dashboard/accounts/accounts-page.spec.tsx src/app/dashboard/family/page.test.tsx && npm run build`

Expected: PASS.

```bash
git add frontend/src/app/dashboard/accounts frontend/src/app/dashboard/family
git commit -m "feat: restyle accounts and family workspace"
```

### Task 7: Documentation, Full Verification and Visual Handoff

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-12-02-fricly-dashboard-refresh-design.md` only if implementation forces a documented, approved departure.
- Modify: `/Users/antoine/Documents/Obsidian Vault/2 Areas/Dev/Fricly.md`
- Modify: `/Users/antoine/Documents/Obsidian Vault/2 Areas/Dev/Fricly - Design system.md`
- Modify: `/Users/antoine/Documents/Obsidian Vault/2 Areas/Dev/Fricly - Vue d’ensemble.md`
- Modify: `/Users/antoine/Documents/Obsidian Vault/2 Areas/Dev/Fricly - Journal et prochaines étapes.md`

**Interfaces:**
- Consumes: all tasks' validated routes, commands, design tokens and behavior.
- Produces: accurate implementation handoff, explicit verification results, anonymized screenshot if a local demo environment is available.

- [ ] **Step 1: Write failing documentation checklist assertions**

Create `docs/superpowers/checks/dashboard-refresh.md` listing each approved requirement with an owning test or manual verification step: route, active household, month, states, example mode, mobile 320 px, keyboard, chart table, existing CSV/sharing/sync actions, and no provider secrets. Use it as the final acceptance checklist.

- [ ] **Step 2: Verify final behavior in a local environment**

Start the stack with the documented non-destructive command. Use demo mode only or anonymized seeded data. Check desktop and 320 px overview, navigation, month changes, example exit, transaction import access, sync action and family link. Capture only anonymized/example output if possible and store it next to the Obsidian notes. Do not run `docker compose down -v`.

- [ ] **Step 3: Update handoff documentation**

Document the actual endpoint, UI routes, tokens, responsive breakpoints, data states, commands and test results. Record any visual or data deviation from the reference and each untested condition. Never copy secrets, credentials, provider data or real banking data.

- [ ] **Step 4: Run complete automated verification**

Run:

```bash
cd backend && npm test -- --runInBand && npm run build
cd ../frontend && npm test && npm run build
```

Expected: all non-DB-gated suites and both builds pass.

- [ ] **Step 5: Commit documentation only**

```bash
git add README.md docs/superpowers/checks/dashboard-refresh.md
git commit -m "docs: hand off dashboard refresh"
```

Keep Obsidian files outside the repository commit. Do not stage pre-existing local files.

## Self-Review

- **Spec coverage:** Tasks 1 to 4 cover the dashboard endpoint, month picker, visibility, all states, demo mode, responsive overview, accessibility and original mascot. Tasks 2, 5 and 6 cover the required full `/dashboard/*` refactor. Task 7 covers the four Obsidian notes, README, visual verification and handoff.
- **Step scan:** Each task begins with a targeted failing test, requires a RED command, defines the implementation interface, requires GREEN verification, and ends in a scoped Conventional Commit.
- **Type consistency:** Task 1 produces `DashboardSnapshot`; Task 3 mirrors it in frontend types and exposes `api.getDashboard`; Task 4 consumes it. Tasks 2, 5 and 6 consume common format and surface primitives only.
- **Review Focus:** Header ACL and malformed month are tested in Task 1. Time boundary and zero/unavailable are tested in Tasks 1 and 4. Actual currency is tested in Tasks 1 and 3. Mobile, keyboard and chart table are tested in Tasks 2 and 4.
- **Proportion:** Seven reviewer-sized deliverables isolate the backend contract, shared shell, overview state, overview composition, two existing-page migration groups, and documentation. No task contains an implementation transcript.

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-12-02-playful-dashboard-refresh.md`. Please review the plan. I recommend **Subagent-driven** execution because this is a large cross-stack refactor with seven independent review gates, including access-controlled financial aggregates and existing family-sharing behavior. Does the plan capture what you want, and which approach should we use?

- **Subagent-driven**: fresh implementer and reviewer per task, then a whole-branch review.
- **Native**: I implement every task in this session and use one final whole-branch review.
