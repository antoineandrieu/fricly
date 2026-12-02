# Fricly Dashboard Refresh Design

**Goal:** Rebuild the complete `/dashboard/*` experience into a warm, accessible family-finance workspace with a reliable month-aware overview.

**Status:** Design approved 2026-12-02. Implementation has not started.

**Source of truth:**
- Obsidian: `2 Areas/Dev/Fricly - Vue d’ensemble.md`
- Obsidian: `2 Areas/Dev/Fricly - Design system.md`
- Visual reference: `/Users/antoine/Downloads/Vue d’ensemble Fricly, finance ludique.png`

## Scope

The refactor includes the dashboard shell and all existing routes below `/dashboard`:

- `/dashboard`: overview with period picker.
- `/dashboard/transactions`: existing filters and CSV import, rebuilt visual hierarchy.
- `/dashboard/budgets`: existing budget behavior, rebuilt hierarchy.
- `/dashboard/accounts`: existing sync and sharing behavior, rebuilt hierarchy.
- `/dashboard/family`: reachable from the household selector, rebuilt with shared components.

It preserves route URLs, account ACLs, household selection behavior, Open Banking.io's provider-neutral backend boundary, CSV import behavior, and the current family-sharing rules.

## UX and visual contract

- Desktop has a top navigation: wordmark, Overview, Transactions, Budgets, Accounts, household selector.
- The household selector exposes the existing Family route through `Gérer la famille`.
- Mobile provides an explicit accessible menu. It closes with Escape and has no squeezed desktop nav.
- Palette: warm canvas `#FFFEFA`, prune ink `#231B2C`, lime `#D8F781` for the balance focal point and primary action, lilac `#EEE7FC` for budgets, apricot for expenses and attention.
- The balance card contains the only decorative illustration, an original lightweight wallet SVG marked `aria-hidden`.
- Dials: ENERGY 2 / RHYTHM 2 / MOTION 1. Motion is limited to focus, hover, and opening transitions.
- French financial formatting is consistent throughout. Monetary values use real currency, tabular numerals, an explicit sign, and a distinguishable unavailable state.

## Dashboard data contract

Add a household-scoped month-aware dashboard endpoint:

```http
GET /insights/dashboard?month=YYYY-MM
X-Household-Id: <active-household>
```

The backend authorizes it with the same account visibility predicate as existing insights. It returns only data from accounts visible to the caller in the active household:

```ts
interface DashboardSnapshot {
  period: 'YYYY-MM';
  balance: { amount: number; currency: string; asOf: string | null } | null;
  flows: { income: number; expenses: number; currency: string; unavailable: boolean };
  trends: Array<{ month: 'YYYY-MM'; income: number; expenses: number; currency: string }>;
  budgets: Array<{
    id: string;
    category: { id: string; name: string; icon: string; color: string };
    spent: number;
    limit: number;
    currency: string;
    status: 'ON_TRACK' | 'NEAR_LIMIT' | 'OVER_LIMIT' | 'UNAVAILABLE';
  }>;
  recentTransactions: Array<{
    id: string;
    accountId: string;
    description: string | null;
    amount: number;
    currency: string;
    date: string;
    category: { id: string; name: string; icon: string; color: string } | null;
  }>;
  availability: { balance: 'available' | 'unavailable'; flows: 'available' | 'unavailable'; budgets: 'available' | 'unavailable' };
}
```

A numeric zero is always a valid value. `null` or an availability state represents unavailable data. Dates and periods are ISO values at the API edge and format in French at the frontend edge.

## Overview composition

Desktop uses a two-column asymmetric grid:

1. Left: lime Balance card, then six-month income/expense chart with accessible data table.
2. Right: current-period income and expense cards, lilac budgets card, recent transactions card.

At 320 to 639 px, the order is balance, income and expenses, chart, budgets, recent transactions. At 640 to 1023 px, flow cards become a two-column row while the rest uses full width. At 1024 px and above, use the asymmetric grid.

## Data states and example mode

Each data area handles loading, empty, error, and unavailable explicitly. Empty states explain why no data is present and link to an existing sync or CSV-import action. Error states offer retry. Old synchronization dates remain visible if known.

A `Voir un exemple` UI action switches the dashboard client state to clearly labelled fictional data, without network writes or changes to the selected household. The persistent banner has a `Revenir à mes données` control. Example values are limited to the visual-reference values agreed by the user: 8 420 €, 4 850 €, 3 275 €, courses 485 / 600 €, transport 120 / 250 €.

## Accessibility

- Calculate WCAG AA contrast for real token pairs.
- Preserve keyboard navigation and visible focus indicators.
- Use text labels in addition to color for budgets and status.
- Render a semantic table alternative for the trend chart.
- Keep touch controls at least 44 px.
- Test 320 px width and 200% zoom without horizontal overflow.

## Documentation handoff

Update four linked Obsidian notes: the Fricly index, Design system, Vue d’ensemble, and Journal et prochaines étapes. Do not include secrets, real banking data, or unredacted captures.

## Out of scope

- Adding a new bank provider or changing Open Banking.io credentials.
- Altering account ACL or household-sharing policy.
- Persisting demo data.
- Changing the manual CSV import contract.
