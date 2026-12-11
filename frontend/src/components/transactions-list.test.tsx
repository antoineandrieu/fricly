/** Visual smoke test: render TransactionsList with synthetic data and assert the responsive shell. */
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { TransactionsList } from '@/components/transactions-list';

const categories = [
  { id: 'c-courses', name: 'Courses', icon: '🛒', type: 'DEBIT' as const, color: '#000', isDefault: false },
  { id: 'c-transport', name: 'Transport', icon: '🚌', type: 'DEBIT' as const, color: '#000', isDefault: false },
  { id: 'c-logement', name: 'Logement', icon: '🏠', type: 'DEBIT' as const, color: '#000', isDefault: false },
  { id: 'c-sorties', name: 'Sorties', icon: '🎬', type: 'DEBIT' as const, color: '#000', isDefault: false },
];

const transactions: Array<any> = [
  {
    id: 'tx-1',
    accountId: 'demo-joint',
    householdId: 'demo',
    externalId: null,
    description: 'Marché du samedi',
    merchantName: 'Marché du samedi',
    amount: -48.2,
    currency: 'EUR',
    date: new Date('2026-12-09T12:00:00Z').toISOString(),
    categoryId: 'c-courses',
    category: { name: 'Courses' },
    suggestedCategory: null,
    isManual: true,
    tags: [] as Array<{ id: string; name: string; householdId: string; color: string | null }>,
  },
  {
    id: 'tx-2',
    accountId: 'demo-joint',
    householdId: 'demo',
    externalId: null,
    description: 'Salaire',
    merchantName: null,
    amount: 2400,
    currency: 'EUR',
    date: new Date('2026-12-01T08:00:00Z').toISOString(),
    categoryId: null,
    category: null,
    suggestedCategory: { id: 'c-courses', name: 'Courses', icon: '🛒' },
    isManual: false,
    tags: [],
  },
  {
    id: 'tx-3',
    accountId: 'demo-visa',
    householdId: 'demo',
    externalId: null,
    description: 'Loyer',
    merchantName: 'Loyer',
    amount: -1100,
    currency: 'EUR',
    date: new Date('2026-12-02T09:00:00Z').toISOString(),
    categoryId: 'c-logement',
    category: { name: 'Logement' },
    suggestedCategory: null,
    isManual: true,
    tags: [],
  },
];

const fmt = (amount: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(amount);

describe('TransactionsList', () => {
  it('renders both responsive variants and exposes a filter affordance', () => {
    const { container } = render(
      <TransactionsList
        transactions={transactions}
        categories={categories}
        onCategoryChange={vi.fn()}
        formatCurrency={fmt}
      />,
    );
    // Mobile card list (visible below md, hidden md:block on the table wrapper)
    const mobileList = container.querySelector('ul[aria-label="Opérations"]');
    expect(mobileList).not.toBeNull();
    expect(mobileList?.querySelectorAll('li')).toHaveLength(3);
    // Desktop table wrapper exists but is hidden under md
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.closest('.hidden')).not.toBeNull();
    // Mobile shows the suggested-category button when a tx has no category
    const suggested = container.querySelector('button');
    expect(suggested?.textContent).toContain('Courses');
    expect(container.querySelector('img[src="/brand/categories/groceries.svg"]')).not.toBeNull();
    expect(container.querySelector('img[src="/brand/categories/home.svg"]')).not.toBeNull();
  });

  it('keeps native selects and uses a safe icon for an unknown selected category', () => {
    const unknownCategories = [{ ...categories[0], id: 'custom-id', name: 'Personnalisée' }];
    const unknownTransactions = [{ ...transactions[0], categoryId: 'custom-id' }];
    const { container } = render(
      <TransactionsList transactions={unknownTransactions} categories={unknownCategories} onCategoryChange={vi.fn()} formatCurrency={fmt} />,
    );

    expect(container.querySelectorAll('select')).toHaveLength(2);
    expect(container.querySelector('img[src="/brand/categories/uncategorized.svg"]')).not.toBeNull();
  });

  it('renders nothing when there are no transactions', () => {
    const { container } = render(
      <TransactionsList transactions={[]} categories={categories} onCategoryChange={vi.fn()} formatCurrency={fmt} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
