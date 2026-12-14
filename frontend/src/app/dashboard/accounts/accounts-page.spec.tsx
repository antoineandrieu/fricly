import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AccountsPage from './page';

const { api } = vi.hoisted(() => ({
  api: {
    getAccounts: vi.fn(),
    getConnections: vi.fn(),
    syncConnection: vi.fn(),
    startConnection: vi.fn(),
    completeConnection: vi.fn(),
    getHouseholdMembers: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/lib/api', () => ({ api }));
vi.mock('@/contexts/household-context', () => ({ useHousehold: () => ({ activeHouseholdId: 'h1', loading: false }) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Alice' } }) }));

describe('AccountsPage', () => {
  it('syncs an active connection then reloads accounts', async () => {
    api.getAccounts.mockResolvedValue([{ id: 'account-1', name: 'Current account', type: 'CURRENT', currency: 'EUR', balance: 42 }]);
    api.getConnections.mockResolvedValue([{ id: 'connection-1', status: 'active', accounts: [{ id: 'account-1' }] }]);
    api.syncConnection.mockResolvedValue({ status: 'synced' });

    render(<AccountsPage />);
    await screen.findByText('Current account');
    fireEvent.click(screen.getByRole('button', { name: /synchroniser/i }));

    await waitFor(() => expect(api.syncConnection).toHaveBeenCalledWith('connection-1'));
    expect(api.getAccounts).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Synchronisation terminée.')).toHaveAttribute('role', 'status');
  });

  it('starts a bank connection and reloads when no redirect is needed', async () => {
    api.getAccounts.mockResolvedValue([{ id: 'account-1', name: 'Current account', type: 'CURRENT', currency: 'EUR', balance: 42 }]);
    api.getConnections.mockResolvedValue([]);
    api.startConnection.mockResolvedValue({ id: 'connection-2', status: 'active', authorizationUrl: null });

    render(<AccountsPage />);
    await screen.findByText('Current account');
    fireEvent.click(screen.getByRole('button', { name: /ajouter un compte/i }));

    await waitFor(() => expect(api.startConnection).toHaveBeenCalledOnce());
    await waitFor(() => expect(api.getAccounts.mock.calls.length).toBeGreaterThan(1));
  });

  it('finishes the bank redirect and drops the code from the address', async () => {
    window.history.pushState({}, '', '/dashboard/accounts?code=abc&state=connection-1');
    sessionStorage.clear();
    api.getAccounts.mockResolvedValue([]);
    api.getConnections.mockResolvedValue([]);
    api.completeConnection.mockResolvedValue({ connectionId: 'connection-1', status: 'synced' });

    render(<AccountsPage />);

    await waitFor(() => expect(api.completeConnection).toHaveBeenCalledWith('abc', 'connection-1'));
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard/accounts'));
    expect(window.location.search).toBe('');
    window.history.pushState({}, '', '/');
  });

  it('says the account is already connected when the bank returns only duplicates', async () => {
    window.history.pushState({}, '', '/dashboard/accounts?code=dup&state=connection-2');
    sessionStorage.clear();
    api.getAccounts.mockResolvedValue([{ id: 'account-1', name: 'Current account', type: 'CURRENT', currency: 'EUR', balance: 42 }]);
    api.getConnections.mockResolvedValue([]);
    api.completeConnection.mockResolvedValue({ connectionId: 'connection-2', status: 'synced', accountsCreated: 0, accountsSkipped: 1 });

    render(<AccountsPage />);

    expect(await screen.findByText('Ce compte est déjà connecté.')).toBeInTheDocument();
    window.history.pushState({}, '', '/');
  });
});
