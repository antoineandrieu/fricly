import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import BudgetsPage from './page';

vi.mock('@/contexts/dashboard-context', () => ({ useApi: () => ({
  getBudgets: async () => [],
  getCategories: async () => [{ id: 'food', name: 'Alimentation', type: 'DEBIT' }],
  getBudgetSuggestion: async () => ({ amount: 0 }),
  createBudget: async () => { throw new Error('Unavailable'); },
}) }));

it('keeps the entered amount and explains a failed save', async () => {
  render(<BudgetsPage />);
  await screen.findByRole('heading', { name: 'Budgets' });
  fireEvent.click(screen.getAllByRole('button', { name: 'Ajouter un budget' })[0]);
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'food' } });
  const amount = screen.getByRole('spinbutton');
  fireEvent.change(amount, { target: { value: '120' } });
  fireEvent.click(screen.getByRole('button', { name: 'Créer le budget' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Le budget n’a pas été enregistré.');
  expect(amount).toHaveValue(120);
});
