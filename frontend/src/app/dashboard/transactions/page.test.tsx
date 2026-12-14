import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TransactionsPage from './page';

const { api } = vi.hoisted(() => ({
  api: {
    getTransactions: vi.fn(), getCategories: vi.fn(), getAccounts: vi.fn(),
    updateTransactionCategory: vi.fn(), previewCsvImport: vi.fn(), confirmCsvImport: vi.fn(),
  },
}));
vi.mock('@/lib/api', () => ({ api }));

const account = (id: string, name: string, myRole: 'OWNER' | 'VIEWER') => ({
  id, name, myRole, currency: 'EUR', balance: 0, type: 'CURRENT',
});
const tx = (id: string, description: string, amount: number) => ({
  id, description, amount, merchantName: null, categoryId: null, date: '2026-01-31T00:00:00.000Z', tags: [],
});
const csv = new File(['Date,Description,Amount\n2026-01-31,Coffee,-4.50\n'], 'statement.csv', { type: 'text/csv' });
const preview = {
  detectedMapping: { dateColumn: 'Date', descriptionColumn: 'Description', amountColumn: 'Amount' },
  headers: ['Date', 'Description', 'Amount'],
  rows: [{
    rowNumber: 2, raw: {}, status: 'valid', errors: [], duplicate: false, occurrence: 0,
    normalized: { date: '2026-01-31', description: 'Coffee', amountCents: -450 },
  }],
  totalRows: 1,
};

function mockData(accounts: any[], transactions: any[] = []) {
  api.getAccounts.mockResolvedValue(accounts);
  api.getCategories.mockResolvedValue([]);
  api.getTransactions.mockResolvedValue({ transactions, total: transactions.length });
}

async function importCsv() {
  fireEvent.click(await screen.findByRole('button', { name: /importer un csv/i }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText(/fichier csv/i), { target: { files: [csv] } });
  fireEvent.click(within(dialog).getByRole('button', { name: /analyser/i }));
  await within(dialog).findByRole('table');
  return dialog;
}

describe('TransactionsPage CSV import', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.previewCsvImport.mockResolvedValue(preview);
  });

  it('shows the selected category immediately before the server responds', async () => {
    let resolve!: () => void;
    mockData([account('a1', 'Courant', 'OWNER')], [tx('t1', 'Coffee', -4.5)]);
    api.getCategories.mockResolvedValue([{ id: 'food', name: 'Alimentation', icon: '', type: 'EXPENSE' }]);
    api.updateTransactionCategory.mockImplementation(() => new Promise<void>((done) => { resolve = done; }));
    render(<TransactionsPage />);
    const selects = await screen.findAllByRole('combobox', { name: /catégorie/i });
    const rowSelect = selects.find((select) => select !== screen.getByLabelText('Catégorie'))!;
    fireEvent.change(rowSelect, { target: { value: 'food' } });
    expect(rowSelect).toHaveValue('food');
    resolve();
  });

  it('restores the original category and preserves focus on a failed save', async () => {
    mockData([account('a1', 'Courant', 'OWNER')], [{ ...tx('t1', 'Coffee', -4.5), categoryId: 'food' }]);
    api.getCategories.mockResolvedValue([{ id: 'food', name: 'Alimentation' }, { id: 'other', name: 'Autre' }]);
    api.updateTransactionCategory.mockRejectedValueOnce(new Error('Offline'));
    render(<TransactionsPage />);
    const [row] = await screen.findAllByLabelText('Catégorie de Coffee');
    row.focus();
    fireEvent.change(row, { target: { value: 'other' } });
    expect(row).toHaveValue('other');
    expect(await screen.findByRole('alert')).toHaveTextContent('Le classement n’a pas été enregistré.');
    expect(row).toHaveValue('food');
    expect(row).toHaveFocus();
  });

  it('moves focus to the filter when recategorizing removes the focused row', async () => {
    const coffee = { ...tx('t1', 'Coffee', -4.5), categoryId: 'food' };
    mockData([account('a1', 'Courant', 'OWNER')], [coffee]);
    api.getCategories.mockResolvedValue([{ id: 'food', name: 'Alimentation' }, { id: 'other', name: 'Autre' }]);
    api.updateTransactionCategory.mockResolvedValue(undefined);
    render(<TransactionsPage />);
    const filter = await screen.findByLabelText('Catégorie', { exact: true });
    fireEvent.change(filter, { target: { value: 'food' } });
    await waitFor(() => expect(api.getTransactions).toHaveBeenLastCalledWith(expect.objectContaining({ categoryId: 'food' })));
    const [row] = screen.getAllByLabelText('Catégorie de Coffee');
    row.focus();
    api.getTransactions.mockResolvedValue({ transactions: [], total: 0 });
    fireEvent.change(row, { target: { value: 'other' } });
    await waitFor(() => expect(filter).toHaveFocus());
    expect(screen.queryAllByLabelText('Catégorie de Coffee')).toHaveLength(0);
  });

  it('hides the import button when no account is writable', async () => {
    mockData([account('a1', 'Compte de Bob', 'VIEWER')]);
    render(<TransactionsPage />);
    await screen.findByRole('heading', { name: 'Opérations' });
    expect(screen.queryByRole('button', { name: /importer un csv/i })).not.toBeInTheDocument();
  });

  it('hides the import button when there is no account at all', async () => {
    mockData([]);
    render(<TransactionsPage />);
    await screen.findByRole('heading', { name: 'Opérations' });
    expect(screen.queryByRole('button', { name: /importer un csv/i })).not.toBeInTheDocument();
  });

  it('opens the dialog offering only the accounts the user may import into', async () => {
    mockData([account('a1', 'Courant', 'OWNER'), account('a2', 'Compte de Bob', 'VIEWER')]);
    render(<TransactionsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /importer un csv/i }));

    const dialog = await screen.findByRole('dialog');
    const options = within(within(dialog).getByLabelText(/compte/i)).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Courant']);
  });

  it('reloads the transaction list after a successful import and shows the imported rows', async () => {
    mockData([account('a1', 'Courant', 'OWNER')], [tx('t0', 'Old purchase', -1)]);
    api.confirmCsvImport.mockResolvedValue({ imported: 1, skippedDuplicates: 0, errors: [] });
    render(<TransactionsPage />);
    await screen.findAllByText('Old purchase');
    const dialog = await importCsv();

    api.getTransactions.mockResolvedValue({ transactions: [tx('t1', 'Coffee', -4.5), tx('t0', 'Old purchase', -1)], total: 2 });
    fireEvent.click(within(dialog).getByRole('button', { name: /importer 1 ligne/i }));

    expect(await within(dialog).findByText(/1 importée/i)).toBeInTheDocument();
    expect(api.confirmCsvImport).toHaveBeenCalledWith('a1', [
      { rowNumber: 2, date: '2026-01-31', description: 'Coffee', amountCents: -450, occurrence: 0 },
    ]);
    await waitFor(() => expect(api.getTransactions).toHaveBeenCalledTimes(2));
    expect((await screen.findAllByText('Coffee', { selector: 'p' })).length).toBeGreaterThan(0);
    expect(screen.getByText('2 opérations')).toBeInTheDocument();
  });

  it('keeps a denied import visible and does not reload the list', async () => {
    mockData([account('a1', 'Courant', 'OWNER')]);
    api.confirmCsvImport.mockRejectedValue(new Error('Compte introuvable.'));
    render(<TransactionsPage />);
    const dialog = await importCsv();

    fireEvent.click(within(dialog).getByRole('button', { name: /importer 1 ligne/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Compte introuvable.');
    expect(api.getTransactions).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes the dialog on cancel and keeps the list as it was', async () => {
    mockData([account('a1', 'Courant', 'OWNER')], [tx('t0', 'Old purchase', -1)]);
    render(<TransactionsPage />);
    await screen.findAllByText('Old purchase');
    fireEvent.click(screen.getByRole('button', { name: /importer un csv/i }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /annuler/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByText('Old purchase').length).toBeGreaterThan(0);
    expect(api.previewCsvImport).not.toHaveBeenCalled();
  });
});
