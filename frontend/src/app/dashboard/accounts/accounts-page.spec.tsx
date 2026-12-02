import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AccountsPage from './page';

const { api } = vi.hoisted(() => ({
  api: {
    getAccounts: vi.fn(),
    getConnections: vi.fn(),
    syncConnection: vi.fn(),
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
  });
});
